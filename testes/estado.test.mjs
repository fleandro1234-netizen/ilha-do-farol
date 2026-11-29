// Tarefa 4: estado de uso com fila por chave, ligações entre ferramentas, reconciliação e virada do dia.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { adaptadorMemoria, criarLoja } from '../ilha/js/nucleo/loja.js';
import { hojeLocal } from '../ilha/js/nucleo/dia.js';
import { lerEstado, mudarEstado, mudarEm, reconciliarTudo, virarDiaSePreciso } from '../ilha/js/nucleo/estado.js';
import { criarPerfil, publicar, editarRascunho } from '../ilha/js/nucleo/perfis.js';
import { registrarFerramenta } from '../ilha/js/ferramentas/indice.js';
import { definirFerramenta } from '../ilha/js/ferramentas/base.js';
import { FERRAMENTA as FALSA } from './ajuda/ferramenta-falsa.mjs';

// dublês do Tesouro e do Tempo só para as ligações (as de verdade chegam na Etapa 2)
let viradas = 0;
registrarFerramenta({ ...FALSA, viraDia: e => { viradas++; return { n: 0, antes: e.n }; } });
registrarFerramenta(definirFerramenta({
  id: 'tesouro', nome: 'Meu Tesouro', arte: 'arte:bau', guardaEstado: true,
  esquema: { t: 'obj', campos: { catalogo: { t: 'lista', item: { t: 'texto', max: 40 }, p: ['blocos', 'bola'] } } },
  estadoInicial: () => ({ saldo: 0, escolhido: null }),
  acoes: { escolher: (e, cfg, { item }) => ({ ...e, escolhido: item }) },
  reconciliar: (e, cfg) => (e.escolhido && !cfg.catalogo.includes(e.escolhido) ? { ...e, escolhido: null } : e),
}));
registrarFerramenta(definirFerramenta({
  id: 'tempo', nome: 'Meu Tempo', arte: 'arte:ferr-tempo', guardaEstado: true,
  estadoInicial: () => ({ timer: null }), acoes: { comecar: (e, cfg, { ms }) => ({ timer: { ms } }) },
}));

async function perfilPublicado(loja, apelido) {
  const id = await criarPerfil(loja, { apelido, personagem: 'lume', partida: 'rotinaFichas' });
  await publicar(loja, id, { papel: 'profissional' });
  return id;
}

test('hojeLocal pela hora do aparelho', () => {
  assert.equal(hojeLocal(new Date(2026, 10, 28, 23, 59)), '2026-11-28');
  assert.equal(hojeLocal(new Date(2026, 10, 29, 0, 1)), '2026-11-29');
  assert.equal(hojeLocal(new Date(2026, 0, 5, 12, 0)), '2026-01-05');
});

test('lerEstado sem nada gravado devolve o estadoInicial', async () => {
  const loja = criarLoja(adaptadorMemoria());
  const a = await perfilPublicado(loja, 'Teste A');
  assert.deepEqual(await lerEstado(loja, a, 'teste-contador'), { n: 0 });
});

test('duas mudanças disparadas juntas sobre disco lento: contador 2, não 1', async () => {
  const loja = criarLoja(adaptadorMemoria({ atrasoMs: 50 }));
  const a = await perfilPublicado(loja, 'Teste A');
  const [x, y] = await Promise.all([
    mudarEstado(loja, a, 'teste-contador', 'somar'),
    mudarEstado(loja, a, 'teste-contador', 'somar'),
  ]);
  assert.deepEqual([x.n, y.n], [1, 2]);
  assert.deepEqual(await lerEstado(loja, a, 'teste-contador'), { n: 2 });
});

test('mudarEstado resolve só depois do put terminar', async () => {
  const ad = adaptadorMemoria({ atrasoMs: 30 });
  const putOriginal = ad.put;
  let terminou = false;
  ad.put = async (...a) => { await putOriginal(...a); if (a[0] === 'estado') terminou = true; };
  const loja = criarLoja(ad);
  const a = await perfilPublicado(loja, 'Teste A');
  const p = mudarEstado(loja, a, 'teste-contador', 'somar');
  assert.equal(terminou, false);
  await p;
  assert.equal(terminou, true);
});

test('o cfg publicado entra na ação', async () => {
  const loja = criarLoja(adaptadorMemoria());
  const a = await perfilPublicado(loja, 'Teste A');
  await editarRascunho(loja, a, r => { r.cfg['teste-contador'].passo = 3; });
  await loja.descarregar();
  assert.equal((await mudarEstado(loja, a, 'teste-contador', 'somar')).n, 1, 'rascunho não vale');
  await publicar(loja, a, { papel: 'profissional' });
  assert.equal((await mudarEstado(loja, a, 'teste-contador', 'somar')).n, 4, 'publicado vale');
});

test('lerEstado do perfil B não enxerga o que foi gravado para A', async () => {
  const loja = criarLoja(adaptadorMemoria());
  const a = await perfilPublicado(loja, 'Teste A');
  const b = await perfilPublicado(loja, 'Teste B');
  await mudarEstado(loja, a, 'teste-contador', 'somar');
  await mudarEstado(loja, a, 'teste-contador', 'somar');
  assert.deepEqual(await lerEstado(loja, b, 'teste-contador'), { n: 0 });
  assert.deepEqual(await lerEstado(loja, a, 'teste-contador'), { n: 2 });
});

test('mudarEm: escolhas para tesouro passa; comoestou para tempo lança ligacao-proibida', async () => {
  const loja = criarLoja(adaptadorMemoria());
  const a = await perfilPublicado(loja, 'Teste A');
  const e = await mudarEm(loja, a, 'escolhas', 'tesouro', 'escolher', { item: 'blocos' });
  assert.equal(e.escolhido, 'blocos');
  await assert.rejects(mudarEm(loja, a, 'comoestou', 'tempo', 'comecar', { ms: 60000 }), /ligacao-proibida/);
  await assert.rejects(mudarEm(loja, a, 'tempo', 'tesouro', 'escolher', { item: 'bola' }), /ligacao-proibida/);
  assert.deepEqual(await lerEstado(loja, a, 'tempo'), { timer: null });
  assert.equal((await mudarEm(loja, a, 'rotina', 'tempo', 'comecar', { ms: 1000 })).timer.ms, 1000);
});

test('reconciliarTudo: item escolhido que saiu do catálogo vira null', async () => {
  const loja = criarLoja(adaptadorMemoria());
  const a = await perfilPublicado(loja, 'Teste A');
  await mudarEm(loja, a, 'escolhas', 'tesouro', 'escolher', { item: 'bola' });
  await editarRascunho(loja, a, r => { r.cfg.tesouro.catalogo = ['blocos']; });
  await publicar(loja, a, { papel: 'profissional' });
  await reconciliarTudo(loja, a);
  assert.equal((await lerEstado(loja, a, 'tesouro')).escolhido, null);
});

test('virarDiaSePreciso: duas vezes no mesmo dia chama viraDia uma vez só', async () => {
  const loja = criarLoja(adaptadorMemoria());
  const a = await perfilPublicado(loja, 'Teste A');
  assert.equal(await virarDiaSePreciso(loja, a, '2026-11-27'), false, 'primeira abertura só marca o dia');
  await mudarEstado(loja, a, 'teste-contador', 'somar');
  viradas = 0;
  assert.equal(await virarDiaSePreciso(loja, a, '2026-11-28'), true);
  assert.equal(await virarDiaSePreciso(loja, a, '2026-11-28'), false);
  assert.equal(viradas, 1);
  assert.deepEqual(await lerEstado(loja, a, 'teste-contador'), { n: 0, antes: 1 });
});

test('mudarEstado em ferramenta sem estado lança e não grava (trava 6)', async () => {
  const loja = criarLoja(adaptadorMemoria());
  const a = await perfilPublicado(loja, 'Teste A');
  await assert.rejects(mudarEstado(loja, a, 'comoestou', 'qualquer'), /ferramenta-sem-estado/);
  await assert.rejects(mudarEstado(loja, a, 'preciso', 'qualquer'), /ferramenta-sem-estado/);
  assert.deepEqual(await loja.listar('estado', a + ':comoestou'), []);
  await assert.rejects(mudarEstado(loja, a, 'teste-contador', 'naoExiste'), /acao-desconhecida/);
});

test('virarDiaSePreciso: relógio que volta 1 dia (fuso, ajuste) não vira o dia nem zera nada', async () => {
  const loja = criarLoja(adaptadorMemoria());
  const a = await perfilPublicado(loja, 'Teste A');
  await virarDiaSePreciso(loja, a, '2026-11-28');
  await mudarEstado(loja, a, 'teste-contador', 'somar');
  viradas = 0;
  assert.equal(await virarDiaSePreciso(loja, a, '2026-11-27'), false, 'voltou 1 dia: não vira');
  assert.equal(await virarDiaSePreciso(loja, a, '2026-11-28'), false, 'e voltar ao dia certo também não');
  assert.equal(viradas, 0);
  assert.equal((await lerEstado(loja, a, 'teste-contador')).n, 1, 'o uso do dia continua');
  assert.equal(await virarDiaSePreciso(loja, a, '2026-11-29'), true, 'o dia seguinte de verdade vira');
});

test('virarDiaSePreciso: relógio que estava adiantado e foi corrigido (2 dias ou mais para trás) adota a data sem zerar', async () => {
  const loja = criarLoja(adaptadorMemoria());
  const a = await perfilPublicado(loja, 'Teste A');
  await virarDiaSePreciso(loja, a, '2027-01-10');
  await mudarEstado(loja, a, 'teste-contador', 'somar');
  viradas = 0;
  assert.equal(await virarDiaSePreciso(loja, a, '2026-11-28'), false);
  assert.equal(viradas, 0);
  assert.equal(await virarDiaSePreciso(loja, a, '2026-11-29'), true, 'o dia seguinte à correção vira (não espera até 2027)');
});
