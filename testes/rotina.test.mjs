import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { FERRAMENTA as ROTINA, modeloDoDia, itensDoDia, agoraEDepois, falasDoToque } from '../ilha/js/ferramentas/rotina.js';
import { ferramenta } from '../ilha/js/ferramentas/indice.js';

const agora = new Date(2026, 10, 30).getTime();
const cfgCom = () => {
  const c = ROTINA.padrao();
  c.modelos[0].id = 'm1';
  c.modelos[0].itens = ['A', 'B', 'C'].map((texto, n) => ({ id: 'r' + n, texto, figura: null, horario: '', duracaoMin: 0 }));
  return ROTINA.sanear(c);
};

test('índice usa Minha Rotina e marcar o primeiro avança agora e depois', () => {
  const c = cfgCom();
  const e = ROTINA.acoes.marcarFeito(ROTINA.estadoInicial(), c, { id: 'r0', agora });
  const par = agoraEDepois(itensDoDia(e, c, new Date(agora)));
  assert.equal(ferramenta('rotina'), ROTINA);
  assert.deepEqual([par.agora.texto, par.depois.texto], ['B', 'C']);
});

test('substituir guarda o item antigo e identifica a mudança', () => {
  const c = cfgCom();
  const e = ROTINA.acoes.substituir(ROTINA.estadoInicial(), c, { id: 'r1', item: { texto: 'Teste A', figura: 'arte:estrela' }, agora });
  const item = itensDoDia(e, c, new Date(agora))[1];
  assert.equal(item.mudou, true);
  assert.deepEqual(item.antigo, { texto: 'B', figura: null });
  assert.equal(item.texto, 'Teste A');
});

test('viraDia zera feitos e mudanças e modeloDoDia encontra segunda', () => {
  const c = cfgCom();
  const e = ROTINA.acoes.substituir(ROTINA.acoes.marcarFeito(ROTINA.estadoInicial(), c, { id: 'r0', agora }), c, { id: 'r1', item: { texto: 'Teste A', figura: null }, agora });
  assert.deepEqual(ROTINA.viraDia(e, c), { dia: null, modelo: null, ordem: null, feitos: [], mudancas: {} });
  const segunda = { id: 'm-seg', dias: [1] }, domingo = { id: 'm-dom', dias: [0] };
  assert.equal(modeloDoDia({ modelos: [domingo, segunda] }, new Date(2026, 10, 30)), segunda);
});

test('item não feito no fim do dia não gera estado de erro ou pendência', () => {
  const e = ROTINA.viraDia(ROTINA.estadoInicial(), cfgCom());
  assert.deepEqual(Object.keys(e), ['dia', 'modelo', 'ordem', 'feitos', 'mudancas']);
  assert.equal(JSON.stringify(e).includes('erro'), false);
  assert.equal(JSON.stringify(e).includes('pendencia'), false);
});

test('adiar vai ao fim, mudarOrdem troca e trocarModelo zera uso', () => {
  const c = cfgCom();
  c.modelos.push({ id: 'm2', nome: 'Teste A', ambiente: 'casa', dias: [1], aviso: '', itens: [{ id: 'r9', texto: 'Z', figura: null, horario: '', duracaoMin: 0 }] });
  let e = ROTINA.acoes.adiar(ROTINA.estadoInicial(), c, { id: 'r0', agora });
  assert.deepEqual(e.ordem, ['r1', 'r2', 'r0']);
  e = ROTINA.acoes.mudarOrdem(e, c, { id: 'r2', antesDe: 'r1', agora });
  assert.deepEqual(e.ordem, ['r2', 'r1', 'r0']);
  e = ROTINA.acoes.trocarModelo({ ...e, feitos: ['r2'], mudancas: { r2: {} } }, c, { id: 'm2', agora });
  assert.deepEqual([e.modelo, e.ordem, e.feitos, e.mudancas], ['m2', null, [], {}]);
});

test('reconciliar remove item apagado e modelo apagado volta a null', () => {
  const c = cfgCom();
  const e = { dia: '2026-11-30', modelo: 'm1', ordem: ['r0', 'r1'], feitos: ['r1'], mudancas: { r1: { antigo: {}, novo: {} } } };
  c.modelos[0].itens = c.modelos[0].itens.filter(i => i.id !== 'r1');
  const semItem = ROTINA.reconciliar(e, c);
  assert.deepEqual([semItem.feitos, semItem.ordem, semItem.mudancas], [[], ['r0'], {}]);
  assert.equal(ROTINA.reconciliar(e, { modelos: [] }).modelo, null);
});

test('cfgParaCrianca preserva quem marca e problemas cobrem modelo vazio e sem modelo', () => {
  const c = cfgCom();
  assert.deepEqual(ROTINA.cfgParaCrianca(c).quemMarca, ['adulto']);
  assert.deepEqual(ROTINA.problemas({ ...c, modelos: [{ ...c.modelos[0], itens: [] }] }), ['rotina-modelo-vazio']);
  assert.deepEqual(ROTINA.problemas({ ...c, modelos: [] }), ['rotina-sem-modelo']);
});

test('Meu Tempo só é chamado no controle de começar o tempo', () => {
  const fonte = readFileSync(fileURLToPath(new URL('../ilha/js/ferramentas/rotina.js', import.meta.url)), 'utf8');
  assert.equal((fonte.match(/mudarEm\('tempo'/g) || []).length, 1);
});

test('as ações apontam o item pelo id: se a lista mudou antes do fim do segurar, muda o item certo', () => {
  const c = cfgCom();
  let e = ROTINA.acoes.adiar(ROTINA.estadoInicial(), c, { id: 'r0', agora }); // ordem r1, r2, r0
  e = ROTINA.acoes.marcarFeito(e, c, { id: 'r0', agora });
  assert.deepEqual(e.feitos, ['r0'], 'marca o r0 mesmo ele estando agora no fim');
  e = ROTINA.acoes.substituir(e, c, { id: 'r2', item: { texto: 'Teste B', figura: null }, agora });
  assert.deepEqual(Object.keys(e.mudancas), ['r2']);
  assert.equal(ROTINA.acoes.marcarFeito(e, c, { id: 'nao-existe', agora }), e, 'id que não existe não muda nada');
  assert.deepEqual(ROTINA.acoes.mudarOrdem(e, c, { id: 'r0', antesDe: 'r1', agora }).ordem, ['r0', 'r1', 'r2']);
});

test('falasDoToque: item que mudou diz "Mudou." antes de "Primeiro: X."; sem mudança, só a frase (Etapa 6, S3)', async () => {
  const { MOLDES } = await import('../ilha/js/nucleo/falas.js');
  assert.deepEqual(falasDoToque(MOLDES.primeiro, { texto: 'Tomar café', mudou: true }).map(f => f.texto), ['Mudou.', 'Primeiro: tomar café.']);
  assert.deepEqual(falasDoToque(MOLDES.primeiro, { texto: 'Tomar café', mudou: false }).map(f => f.texto), ['Primeiro: tomar café.']);
  assert.deepEqual(falasDoToque(MOLDES.depois, { texto: 'Brincar', mudou: true }).map(f => f.texto), ['Mudou.', 'Depois: brincar.']);
  assert.deepEqual(falasDoToque(MOLDES.depois, null), []);
});

// Tela sem navegador: o `el` de mentira ignora filho nulo, como o de verdade (ui.js); o `append` da raiz não ignora,
// como o do navegador, que escreve "null" na tela.
function telaDeMentira(vista, feitos) {
  const c = cfgCom(); c.vista = vista; c.quemMarca = ['crianca'];
  const no = (tag, props = {}, ...filhos) => ({ tag, props: props || {}, filhos: filhos.flat(Infinity).filter(f => f !== null && f !== undefined && f !== false), append(...novos) { this.filhos.push(...novos); } });
  const estado = feitos.reduce((e, id) => ROTINA.acoes.marcarFeito(e, c, { id, agora }), ROTINA.estadoInicial());
  const antes = globalThis.document;
  globalThis.document = { addEventListener() {}, removeEventListener() {} };
  try {
    const ctx = { estado, cfg: c, agora: () => agora, pode: () => true, adultoPode: () => false, falar() {}, falarSequencia() {}, mudar() {},
      ui: { el: no, figura: () => no('img'), botao: (rotulo, aoTocar, o = {}) => no('button', { 'data-teste': o.dataTeste }, rotulo), limpar: raiz => { raiz.filhos.length = 0; }, segurarParaValer: b => b } };
    const { raiz, desmontar } = ROTINA.tela(ctx);
    desmontar();
    return raiz.filhos;
  } finally { globalThis.document = antes; }
}
const testes = filhos => filhos.map(f => f && f.props && f.props['data-teste']);

for (const vista of ['umPorVez', 'agoraDepois', 'completa']) {
  test(`rotina toda feita na vista ${vista}: nada de "null" na tela e aparece o recado de fim`, () => {
    const filhos = telaDeMentira(vista, ['r0', 'r1', 'r2']);
    assert.ok(filhos.every(f => f !== null && f !== undefined), 'a raiz não recebe filho nulo: o navegador escreveria "null"');
    assert.ok(testes(filhos).includes('rotina-fim'), 'o recado de fim aparece');
    assert.ok(!testes(filhos).includes('rotina-feito'), 'sem item, não há botão Feito');
  });
}

test('rotina no meio do dia: o cartão Agora aparece e não há recado de fim', () => {
  const filhos = telaDeMentira('umPorVez', ['r0']);
  assert.ok(testes(filhos).includes('rotina-agora'));
  assert.ok(!testes(filhos).includes('rotina-fim'));
});

test('rotina toda feita: o adulto ainda tem Trocar modelo, que é o jeito de recomeçar', () => {
  const c = cfgCom();
  const estado = ['r0', 'r1', 'r2'].reduce((e, id) => ROTINA.acoes.marcarFeito(e, c, { id, agora }), ROTINA.estadoInicial());
  const ids = ROTINA.controlesAdulto({ estado, cfgAdulto: c, agora: () => agora, mudar() {} }).map(x => x.id);
  assert.deepEqual(ids, ['trocar-modelo']);
});
