// Tarefa 18: Meu Tesouro (regra). Troca, desfazer pela faixa, retirar só com permissão (trava 2), reconciliação, trava 5.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FERRAMENTA as TESOURO } from '../ilha/js/ferramentas/tesouro.js';
import { ferramenta } from '../ilha/js/ferramentas/indice.js';

const A = TESOURO.acoes;
const cfgCom = mudar => {
  const c = TESOURO.padrao();
  c.catalogo = [{ id: 'blocos', texto: 'Blocos', figura: null, custo: 5, disponivel: true, duracaoMin: 0 },
    { id: 'bola', texto: 'Bola', figura: null, custo: 3, disponivel: true, duracaoMin: 5 }];
  if (mudar) mudar(c);
  return TESOURO.sanear(c);
};
const comSaldo = (saldo, escolhido = 'blocos') => ({ ...TESOURO.estadoInicial(), saldo, escolhido });

test('o índice usa o Tesouro de verdade; padrão do desenho', () => {
  assert.equal(ferramenta('tesouro'), TESOURO);
  const c = TESOURO.padrao();
  assert.deepEqual([c.meta, c.fichasPorResposta, c.simbolo, c.depoisDaTroca, c.viradaDoDia, c.permitirRetirar],
    [5, 1, 'arte:concha-azul', 'descontar', 'manter', false]);
});

test('meta 5, custo 5, saldo 4: ficha → 5; pedir → pendente; entreguei com descontar → 0', () => {
  const cfg = cfgCom();
  let e = A.darFicha(comSaldo(4), cfg, { faixaId: 'f1' });
  assert.equal(e.saldo, 5);
  e = A.pedirTroca(e, cfg);
  assert.equal(e.pendente, true);
  e = A.confirmarTroca(e, cfg, { agora: 10 });
  assert.deepEqual([e.saldo, e.pendente], [0, false]);
  assert.deepEqual(e.ultimaTroca, { item: 'blocos', quando: 10, tempoComecado: false });
});

test('saldo 7 e custo 5 com descontar sobra 2; com zerar fica 0', () => {
  const desc = cfgCom();
  assert.equal(A.confirmarTroca(A.pedirTroca(comSaldo(7), desc), desc).saldo, 2);
  const zerar = cfgCom(c => { c.depoisDaTroca = 'zerar'; });
  assert.equal(A.confirmarTroca(A.pedirTroca(comSaldo(7), zerar), zerar).saldo, 0);
});

test('pedir troca com saldo menor que o custo não muda nada; sem pedido, entreguei não muda', () => {
  const cfg = cfgCom();
  const e = comSaldo(4);
  assert.deepEqual(A.pedirTroca(e, cfg), e);
  assert.deepEqual(A.confirmarTroca(e, cfg), e);
});

test('retirar ficha com permitirRetirar desligado não muda o saldo (trava 2)', () => {
  assert.equal(A.retirarFicha(comSaldo(3), cfgCom()).saldo, 3);
  assert.equal(A.retirarFicha(comSaldo(3), cfgCom(c => { c.permitirRetirar = true; })).saldo, 2);
  assert.equal(A.retirarFicha(comSaldo(0), cfgCom(c => { c.permitirRetirar = true; })).saldo, 0);
});

test('desfazer só a ficha dada na mesma faixa', () => {
  const cfg = cfgCom();
  const dada = A.darFicha(comSaldo(2), cfg, { faixaId: 'f1' });
  assert.equal(A.desfazerFicha(dada, cfg, { faixaId: 'f1' }).saldo, 2);
  assert.equal(A.desfazerFicha(dada, cfg, { faixaId: 'f2' }).saldo, 3);
  const duas = A.darFicha(dada, cfg, { faixaId: 'f1' });
  assert.equal(duas.saldo, 4, 'dois "+ Ficha" seguidos sobem 2');
  assert.equal(A.desfazerFicha(A.desfazerFicha(duas, cfg, { faixaId: 'f1' }), cfg, { faixaId: 'f1' }).saldo, 3, 'desfaz só a última');
  const tres = cfgCom(c => { c.fichasPorResposta = 3; });
  assert.equal(A.desfazerFicha(A.darFicha(comSaldo(0), tres, { faixaId: 'f9' }), tres, { faixaId: 'f9' }).saldo, 0);
});

test('reconciliar: item escolhido apagado vira null e o saldo fica; item indisponível continua escolhido', () => {
  const sem = cfgCom(c => { c.catalogo = c.catalogo.filter(i => i.id !== 'blocos'); });
  const r = TESOURO.reconciliar({ ...comSaldo(3), pendente: true }, sem);
  assert.deepEqual([r.escolhido, r.saldo, r.pendente], [null, 3, false]);
  const indisp = cfgCom(c => { c.catalogo[0].disponivel = false; });
  assert.equal(TESOURO.reconciliar(comSaldo(3), indisp).escolhido, 'blocos');
  assert.equal(TESOURO.consultas.podeTrocar(comSaldo(9), indisp), false, 'indisponível não troca');
});

test('escolher: só item disponível do catálogo', () => {
  const cfg = cfgCom(c => { c.catalogo[1].disponivel = false; });
  assert.equal(A.escolher(comSaldo(0, null), cfg, { item: 'blocos' }).escolhido, 'blocos');
  assert.equal(A.escolher(comSaldo(0, null), cfg, { item: 'bola' }).escolhido, null);
  assert.equal(A.escolher(comSaldo(0, null), cfg, { item: 'nada' }).escolhido, null);
});

test('custo vai de 1 até a meta; virada do dia manter ou zerar', () => {
  const cfg = TESOURO.sanear({ ...TESOURO.padrao(), meta: 3, catalogo: [{ id: 'x', texto: 'X', custo: 9 }] });
  assert.equal(cfg.catalogo[0].custo, 3);
  assert.equal(TESOURO.viraDia(comSaldo(4), cfgCom()).saldo, 4);
  assert.equal(TESOURO.viraDia(comSaldo(4), cfgCom(c => { c.viradaDoDia = 'zerar'; })).saldo, 0);
});

test('cfgParaCrianca tira alvo, critério e momento de entrega (trava 5)', () => {
  const cfg = cfgCom(c => { c.alvo = 'TESTE-ALVO-123'; c.criterio = 'TESTE-CRITERIO'; c.momentoEntrega = 'TESTE-MOMENTO'; });
  const crianca = TESOURO.cfgParaCrianca(cfg);
  assert.ok(!JSON.stringify(crianca).includes('TESTE-'));
  assert.deepEqual(Object.keys(crianca).sort(), ['catalogo', 'meta', 'simbolo']);
});

test('faixa: "+ Ficha" sempre; "Desfazer" só para a última da mesma faixa; "Entreguei" só com pedido; "Retirar" só com permissão', () => {
  const cfg = cfgCom();
  const ctx = (estado, faixaId, c = cfg) => ({ estado, faixaId, cfgAdulto: c, mudar: () => {}, consultarEm: () => null, confirmar: async () => true, mudarEm: async () => {} });
  const ids = cs => cs.map(c => c.id);
  assert.deepEqual(ids(TESOURO.controlesAdulto(ctx(comSaldo(1), 'f1'))), ['ficha']);
  const dada = A.darFicha(comSaldo(1), cfg, { faixaId: 'f1' });
  assert.deepEqual(ids(TESOURO.controlesAdulto(ctx(dada, 'f1'))), ['ficha', 'desfazer']);
  assert.deepEqual(ids(TESOURO.controlesAdulto(ctx(dada, 'f2'))), ['ficha']);
  assert.deepEqual(ids(TESOURO.controlesAdulto(ctx({ ...comSaldo(5), pendente: true }, 'f1'))), ['ficha', 'entreguei']);
  const comBola = A.confirmarTroca(A.pedirTroca(comSaldo(3, 'bola'), cfg), cfg);
  assert.ok(ids(TESOURO.controlesAdulto(ctx(comBola, 'f1'))).includes('comecar-tempo'), 'item com duração oferece começar o Meu Tempo');
  const ret = cfgCom(c => { c.permitirRetirar = true; });
  assert.ok(ids(TESOURO.controlesAdulto(ctx(comSaldo(1), 'f1', ret))).includes('retirar'));
});

test('ficha no limite de 99: guarda só o que entrou, e Desfazer volta ao saldo de antes', () => {
  const cfg = cfgCom(c => { c.fichasPorResposta = 3; });
  const A = TESOURO.acoes;
  const dado = A.darFicha({ ...TESOURO.estadoInicial(), saldo: 98 }, cfg, { faixaId: 'f' });
  assert.equal(dado.saldo, 99);
  assert.equal(dado.ultimaFicha.quantidade, 1, 'entrou 1, não 3');
  assert.equal(A.desfazerFicha(dado, cfg, { faixaId: 'f' }).saldo, 98);
});

test('escolher vindo das Minhas Escolhas não cancela a troca que espera o adulto; o do próprio Tesouro troca como antes', () => {
  const cfg = cfgCom();
  const esperando = { ...comSaldo(9, 'blocos'), pendente: true };
  assert.equal(A.escolher(esperando, cfg, { item: 'bola', semCancelarTroca: true }), esperando);
  const doTesouro = A.escolher(esperando, cfg, { item: 'bola' });
  assert.deepEqual([doTesouro.escolhido, doTesouro.pendente], ['bola', false]);
  assert.equal(A.escolher(comSaldo(9, null), cfg, { item: 'bola', semCancelarTroca: true }).escolhido, 'bola', 'sem troca esperando, escolhe');
});
