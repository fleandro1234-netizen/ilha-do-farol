// Tarefa 27: Minhas Histórias (página guardada por história, cortes, histórias de fábrica, publicar, modelo).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FERRAMENTA as historias, historiasDeFabrica, historiasNaEstante, ESQ_MODELO_HISTORIA } from '../ilha/js/ferramentas/historias.js';
import { ferramenta } from '../ilha/js/ferramentas/indice.js';
import { sanearPerfil } from '../ilha/js/nucleo/esquema.js';
import { validarParaPublicar } from '../ilha/js/nucleo/perfis.js';
import { adaptadorMemoria, criarLoja } from '../ilha/js/nucleo/loja.js';
import { guardarModelo, listarModelos, copiaDoModelo, TIPOS_DE_MODELO } from '../ilha/js/nucleo/modelos.js';

const historia = (id, n, extra = {}) => ({ id, titulo: id, capa: null, ativa: true,
  paginas: Array.from({ length: n }, (_, i) => ({ id: id + '-' + i, figura: null, texto: 'Página ' + (i + 1) })), ...extra });
const cfgCom = (...hs) => historias.sanear({ historias: hs });

test('registrada no índice; padrão com as 3 histórias de fábrica, todas na estante', () => {
  assert.equal(ferramenta('historias'), historias);
  assert.equal(historias.guardaEstado, true);
  const cfg = historias.padrao();
  assert.deepEqual(cfg.historias.map(h => h.titulo), ['Ir ao médico', 'Perder um jogo', 'Mudança de planos']);
  assert.deepEqual(cfg.historias[0].paginas.map(p => p.figura), ['arte:medico-1', 'arte:medico-2', 'arte:medico-3', 'arte:medico-4', 'arte:medico-5', 'arte:medico-6']);
  assert.equal(historiasNaEstante(cfg).length, 3);
});

test('a página em que cada história parou é guardada por história ("Teste A" na 3, "Teste B" na 1)', () => {
  const cfg = cfgCom(historia('teste-a', 5), historia('teste-b', 4));
  let e = historias.estadoInicial();
  e = historias.acoes.irPara(e, cfg, { id: 'teste-a', pagina: 2 });
  e = historias.acoes.irPara(e, cfg, { id: 'teste-b', pagina: 0 });
  // "recarregar": o estado volta da loja e passa pela reconciliação
  const lido = historias.reconciliar(structuredClone(e), cfg);
  assert.deepEqual(lido, { 'teste-a': 2, 'teste-b': 0 });
  assert.deepEqual(Object.keys(lido).sort(), ['teste-a', 'teste-b'], 'só a página de cada história, mais nada');
  assert.deepEqual(historias.acoes.irPara(lido, cfg, { id: 'teste-a', pagina: 99 })['teste-a'], 4, 'não passa da última');
  assert.deepEqual(historias.acoes.irPara(lido, cfg, { id: 'teste-a', pagina: -3 })['teste-a'], 0, 'nem volta antes da primeira');
  assert.deepEqual(historias.acoes.terminar(lido, cfg, { id: 'teste-a' }), { 'teste-b': 0 }, 'o fim tira a marca: a próxima vez começa do começo');
});

test('texto de 201 caracteres vira 200; título de 61 vira 60; até 10 páginas e 12 histórias', () => {
  const longa = historia('teste-a', 12);
  longa.titulo = 'T'.repeat(61);
  longa.paginas[0].texto = 'x'.repeat(201);
  const cfg = historias.sanear({ historias: [longa, ...Array.from({ length: 13 }, (_, i) => historia('h' + i, 1))] });
  assert.equal(cfg.historias[0].titulo.length, 60);
  assert.equal(cfg.historias[0].paginas[0].texto.length, 200);
  assert.equal(cfg.historias[0].paginas.length, 10);
  assert.equal(cfg.historias.length, 12);
});

test('histórias de fábrica: sem pergunta, sem "não posso chorar"; toda história tem um caminho com "posso"', () => {
  for (const h of historiasDeFabrica()) {
    const textos = h.paginas.map(p => p.texto);
    for (const t of textos) {
      assert.doesNotMatch(t, /\?/, h.titulo + ': ' + t);
      assert.doesNotMatch(t, /não (posso|pode|deve) chorar|tem que|precisa ficar calmo|muito bem|parabéns|!/i, h.titulo + ': ' + t);
      assert.ok(t.length <= 200, 'cabe nos 200');
    }
    assert.ok(textos.some(t => /\bposso\b/i.test(t)), h.titulo + ' tem um caminho com "posso"');
  }
});

test('história sem página não publica e diz por quê; página sem texto nem figura não conta', () => {
  const p = sanearPerfil({ apelido: 'Teste A', personagem: 'lume', ferramentas: { ligadas: ['historias'] }, comunicar: { ligado: false },
    cfg: { historias: { historias: [historia('teste-a', 2), { id: 'teste-b', titulo: 'Teste B', paginas: [{ texto: ' ', figura: null }] }] } } });
  assert.deepEqual(validarParaPublicar(p), ['historia-sem-pagina']);
  assert.match(historias.mensagens['historia-sem-pagina'], /sem página/);
  assert.deepEqual(historiasNaEstante(p.cfg.historias).map(h => h.id), ['teste-a'], 'a estante só mostra a que tem página');
});

test('reconciliar: a história que ficou com 3 páginas volta à 1; a apagada some', () => {
  const antes = { 'teste-a': 4, 'teste-b': 2, 'apagada': 1 };
  const cfg = cfgCom(historia('teste-a', 3), historia('teste-b', 4));
  assert.deepEqual(historias.reconciliar(antes, cfg), { 'teste-a': 0, 'teste-b': 2 });
  assert.deepEqual(historias.reconciliar({ 'teste-a': 'x' }, cfg), { 'teste-a': 0 }, 'valor estranho volta à primeira');
});

test('modelo do tipo historia: a foto vira null e os ids são novos', async () => {
  assert.ok('historia' in TIPOS_DE_MODELO);
  const loja = criarLoja(adaptadorMemoria());
  const h = historia('teste-a', 2);
  h.capa = 'midia:m1';
  h.paginas[1].figura = 'midia:m2';
  await guardarModelo(loja, 'historia', h);
  const [m] = await listarModelos(loja, 'historia');
  assert.equal(m.nome, 'teste-a');
  assert.equal(m.valor.capa, null);
  assert.equal(m.valor.paginas[1].figura, null);
  const c = copiaDoModelo('historia', m);
  assert.notEqual(c.id, 'teste-a');
  assert.notEqual(c.paginas[0].id, 'teste-a-0');
  assert.deepEqual(ESQ_MODELO_HISTORIA.campos.paginas.max, 10);
});
