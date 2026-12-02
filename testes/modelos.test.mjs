// Modelos do aparelho (pedido da psicóloga: "salva e reutiliza modelos sem alterar outros perfis"): cartões, itens do
// catálogo do Meu Tesouro e modelos da Minha Rotina guardados uma vez e usados em outro perfil como cópia.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { adaptadorMemoria, criarLoja } from '../ilha/js/nucleo/loja.js';
import { guardarModelo, listarModelos, apagarModelo, copiaDoModelo, TIPOS_DE_MODELO } from '../ilha/js/nucleo/modelos.js';

const cartaoA = { id: 'cabc123', texto: 'Teste A', figura: 'simbolo:agua', tipo: 'necessidade', voz: 'padrao' };

test('tipos de modelo: os três da Etapa 2, a prancha da Minha Voz (tarefa 23) e a estratégia do Como Estou (tarefa 24)', () => {
  assert.deepEqual(Object.keys(TIPOS_DE_MODELO), ['cartao', 'itemCatalogo', 'rotina', 'prancha', 'estrategia', 'historia', 'sequencia', 'quadro']);
});

test('guardar e listar um cartão; o nome vem do texto quando não é dado', async () => {
  const loja = criarLoja(adaptadorMemoria());
  await guardarModelo(loja, 'cartao', cartaoA);
  const lista = await listarModelos(loja, 'cartao');
  assert.equal(lista.length, 1);
  assert.equal(lista[0].nome, 'Teste A');
  assert.deepEqual({ ...lista[0].valor, id: 'x' }, { ...cartaoA, id: 'x' });
});

test('foto não vai para o modelo (como no duplicar): a figura midia: vira null, o símbolo fica', async () => {
  const loja = criarLoja(adaptadorMemoria());
  await guardarModelo(loja, 'rotina', { id: 'm1', nome: 'Teste B', ambiente: 'casa', dias: [1, 2], aviso: '', itens: [
    { id: 'r1', texto: 'Teste A', figura: 'midia:foto123', horario: '07:00', duracaoMin: 0 },
    { id: 'r2', texto: 'Teste B', figura: 'simbolo:agua', horario: '', duracaoMin: 5 },
  ] });
  const [m] = await listarModelos(loja, 'rotina');
  assert.deepEqual(m.valor.itens.map(i => i.figura), [null, 'simbolo:agua']);
  // o que ficou GRAVADO (não só o que a leitura devolve) não tem foto
  assert.equal(JSON.stringify(await loja.ler('aparelho', 'modelos')).includes('midia:'), false);
});

test('o modelo passa pelo esquema: campo a mais sai e texto longo é cortado', async () => {
  const loja = criarLoja(adaptadorMemoria());
  await guardarModelo(loja, 'itemCatalogo', { id: 'i1', texto: 'x'.repeat(80), figura: null, custo: 3, disponivel: true, duracaoMin: 0, extra: 'TESTE-EXTRA' });
  const [m] = await listarModelos(loja, 'itemCatalogo');
  assert.equal(m.valor.texto.length, 40);
  assert.equal('extra' in m.valor, false);
});

test('copiaDoModelo dá ids novos (o modelo e o perfil de origem não mudam)', async () => {
  const loja = criarLoja(adaptadorMemoria());
  await guardarModelo(loja, 'rotina', { id: 'm1', nome: 'Teste B', ambiente: 'casa', dias: [1], aviso: '', itens: [{ id: 'r1', texto: 'Teste A', figura: null, horario: '', duracaoMin: 0 }] });
  const [m] = await listarModelos(loja, 'rotina');
  const c1 = copiaDoModelo('rotina', m), c2 = copiaDoModelo('rotina', m);
  assert.notEqual(c1.id, m.valor.id);
  assert.notEqual(c1.id, c2.id);
  assert.notEqual(c1.itens[0].id, m.valor.itens[0].id);
  assert.equal(c1.itens[0].texto, 'Teste A');
  c1.itens[0].texto = 'mudado';
  c1.nome = 'mudado';
  assert.equal(m.valor.itens[0].texto, 'Teste A', 'mexer na cópia não mexe no modelo que está na mão');
  assert.equal(m.valor.nome, 'Teste B');
});

test('apagar um modelo; tipo desconhecido é recusado; até 50 por tipo', async () => {
  const loja = criarLoja(adaptadorMemoria());
  const id = await guardarModelo(loja, 'cartao', cartaoA);
  await apagarModelo(loja, 'cartao', id);
  assert.deepEqual(await listarModelos(loja, 'cartao'), []);
  await assert.rejects(guardarModelo(loja, 'qualquer', cartaoA), /tipo-de-modelo/);
  for (let i = 0; i < 50; i++) await guardarModelo(loja, 'cartao', { ...cartaoA, texto: 'Teste ' + i });
  await assert.rejects(guardarModelo(loja, 'cartao', cartaoA), /modelos-cheio/);
});

test('nome do modelo cortado em 60 caracteres sem partir caractere (emoji no limite)', async () => {
  const loja = criarLoja(adaptadorMemoria());
  await guardarModelo(loja, 'cartao', cartaoA, { nome: 'a'.repeat(59) + '\u{1F600}' + 'b' });
  const [m] = await listarModelos(loja, 'cartao');
  assert.equal(Array.from(m.nome).length, 60);
  assert.equal(m.nome.endsWith('\u{1F600}'), true);
});

test('dois modelos guardados ao mesmo tempo ficam os dois', async () => {
  const ad = adaptadorMemoria();
  const lerDeVerdade = ad.get;
  ad.get = async (...a) => { await new Promise(r => setTimeout(r, 5)); return lerDeVerdade(...a); };
  const loja = criarLoja(ad);
  await Promise.all([guardarModelo(loja, 'cartao', cartaoA), guardarModelo(loja, 'cartao', { ...cartaoA, texto: 'Teste B' })]);
  assert.deepEqual((await listarModelos(loja, 'cartao')).map(m => m.nome).sort(), ['Teste A', 'Teste B']);
});
