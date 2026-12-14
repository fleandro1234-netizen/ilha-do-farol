// Tarefa 17: Meu Tempo. Pedido de mais tempo, consulta "correndo", som pela regra dos dois tiques, trava 7, aoSair.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { FERRAMENTA as TEMPO, deveSoar, formatarRestante } from '../ilha/js/ferramentas/tempo.js';
import { ferramenta } from '../ilha/js/ferramentas/indice.js';
import { novoTimer } from '../ilha/js/nucleo/relogio.js';

const S = 1000;
const cfgCom = mudar => { const c = TEMPO.padrao(); mudar && mudar(c); return TEMPO.sanear(c); };
const correndo = (cfg, agora = 0) => TEMPO.acoes.comecar(TEMPO.estadoInicial(cfg), cfg, { ms: 120 * S, agora });

test('o índice usa o Meu Tempo de verdade; padrões do desenho', () => {
  assert.equal(ferramenta('tempo'), TEMPO);
  const c = TEMPO.padrao();
  assert.equal(c.criancaControla, false);
  assert.equal(c.aoSair, 'continua');
  assert.deepEqual(c.atalhosMin, [1, 2, 5, 10]);
});

test('pedirMaisTempo sem extensão da criança marca pedido e não muda o tempo', () => {
  const cfg = cfgCom(c => { c.extensao.crianca = false; });
  const e = correndo(cfg);
  const depois = TEMPO.acoes.pedirMaisTempo(e, cfg, { agora: 10 * S });
  assert.equal(depois.pedido, true);
  assert.deepEqual(depois.timer, e.timer);
});

test('com extensão da criança e limite 2: estende 2 vezes e a 3ª vira pedido', () => {
  const cfg = cfgCom(c => { c.extensao.crianca = true; c.extensao.vezes = 2; c.extensao.minutos = 1; });
  let e = correndo(cfg);
  e = TEMPO.acoes.pedirMaisTempo(e, cfg, {});
  e = TEMPO.acoes.pedirMaisTempo(e, cfg, {});
  assert.equal(e.timer.extensoes, 2);
  assert.equal(e.timer.extensoesMs, 120 * S);
  assert.equal(e.pedido, false);
  e = TEMPO.acoes.pedirMaisTempo(e, cfg, {});
  assert.equal(e.timer.extensoes, 2);
  assert.equal(e.pedido, true);
  e = TEMPO.acoes.estender(e, cfg, {});
  assert.equal(e.pedido, false, 'o adulto liberou');
  assert.equal(e.timer.extensoes, 3);
});

test('consultas.correndo: 80 s restantes → 80000; parado → null; acabado → null', () => {
  const cfg = cfgCom();
  const e = correndo(cfg);
  assert.equal(TEMPO.consultas.correndo(e, cfg, { agora: 40 * S }), 80000);
  assert.equal(TEMPO.consultas.correndo(TEMPO.acoes.parar(e, cfg, {}), cfg, { agora: 40 * S }), null);
  assert.equal(TEMPO.consultas.correndo(e, cfg, { agora: 500 * S }), null);
  assert.equal(TEMPO.consultas.correndo(TEMPO.estadoInicial(cfg), cfg, { agora: 0 }), null);
});

test('som: tiques em 119,75 s e 120,0 s tocam 1 vez; 60 s e depois 130 s (app suspenso) tocam 0', () => {
  const t = novoTimer(120 * S, 0);
  const aviso = 60 * S;
  const toques = pares => pares.filter(([a, b]) => deveSoar(t, a, b, aviso)).length;
  assert.equal(toques([[119750, 120000]]), 1);
  assert.equal(deveSoar(t, 119750, 120000, aviso), 'acabou');
  assert.equal(toques([[60000, 130000]]), 0);
  assert.equal(deveSoar(t, 59900, 60100, aviso), 'aviso');
  assert.equal(toques([[30000, 30250], [30250, 30500]]), 0, 'sem mudança de fase não toca');
});

test('aoTiqueSempre: o aviso toca e fala "Falta pouco." uma vez (Etapa 6, S3)', () => {
  const cfg = cfgCom();
  const e = correndo(cfg);
  const registro = { sons: 0, falas: [], mudas: [] };
  const amb = { estado: e, cfg, falar: f => registro.falas.push(f.texto), falarMudo: f => registro.mudas.push(f.texto), somSuave: () => { registro.sons++; } };
  TEMPO.aoTiqueSempre({ ...amb, anterior: 59900, agora: 60100 });
  TEMPO.aoTiqueSempre({ ...amb, anterior: 60100, agora: 60300 });
  assert.deepEqual(registro, { sons: 1, falas: ['Falta pouco.'], mudas: [] });
});

test('aoTiqueSempre: "Sem som" cala o som e as duas falas, e só deixa a legenda (falarMudo)', () => {
  const cfg = cfgCom(c => { c.som = 'desligado'; });
  const e = correndo(cfg);
  const r = { sons: 0, falas: [], mudas: [] };
  const amb = { estado: e, cfg, falar: f => r.falas.push(f.texto), falarMudo: f => r.mudas.push(f.texto), somSuave: () => { r.sons++; } };
  TEMPO.aoTiqueSempre({ ...amb, anterior: 59900, agora: 60100 });
  TEMPO.aoTiqueSempre({ ...amb, anterior: 119750, agora: 120000 });
  assert.deepEqual(r, { sons: 0, falas: [], mudas: ['Falta pouco.', 'Acabou o tempo.'] });
});

test('aoTiqueSempre: toca e fala "Acabou o tempo." uma vez no fim; nada no app suspenso', () => {
  const cfg = cfgCom();
  const e = correndo(cfg);
  const registro = { sons: 0, falas: [] };
  const amb = { estado: e, cfg, falar: f => registro.falas.push(f.texto), somSuave: () => { registro.sons++; } };
  TEMPO.aoTiqueSempre({ ...amb, anterior: 119750, agora: 120000 });
  TEMPO.aoTiqueSempre({ ...amb, anterior: 120000, agora: 120250 });
  assert.deepEqual(registro, { sons: 1, falas: ['Acabou o tempo.'] });
  const suspenso = { sons: 0, falas: [] };
  TEMPO.aoTiqueSempre({ estado: e, cfg, anterior: 60000, agora: 130000, falar: f => suspenso.falas.push(f), somSuave: () => { suspenso.sons++; } });
  assert.deepEqual(suspenso, { sons: 0, falas: [] });
  const calado = { sons: 0 };
  TEMPO.aoTiqueSempre({ ...amb, cfg: cfgCom(c => { c.som = 'desligado'; }), falar: () => {}, somSuave: () => { calado.sons++; }, anterior: 119750, agora: 120000 });
  assert.equal(calado.sons, 0, 'som desligado no perfil');
});

test('trava 7: o fim do tempo não mexe em outra ferramenta nem no Comunicar', () => {
  const fonte = readFileSync(fileURLToPath(new URL('../ilha/js/ferramentas/tempo.js', import.meta.url)), 'utf8')
    .replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1');
  for (const proibido of ['mudarEm', 'Comunicar', 'comunicar', 'abrir(', 'irPara']) assert.ok(!fonte.includes(proibido), proibido);
  const cfg = cfgCom();
  const fim = TEMPO.acoes.comecar(TEMPO.estadoInicial(cfg), cfg, { ms: 1000, agora: 0 });
  assert.deepEqual(Object.keys(fim).sort(), ['pedido', 'timer'], 'o estado do Meu Tempo só tem o timer e o pedido');
});

test("aoSair = 'pausa': sair da tela pausa; 'continua' não pausa (abrir o Comunicar não chama aoSairDaTela)", () => {
  const chamadas = [];
  const ctx = (aoSair, fase) => ({ cfg: { aoSair }, consultar: () => fase, mudar: a => { chamadas.push(a); } });
  TEMPO.aoSairDaTela(ctx('pausa', 'correndo'));
  TEMPO.aoSairDaTela(ctx('continua', 'correndo'));
  TEMPO.aoSairDaTela(ctx('pausa', 'parado'));
  assert.deepEqual(chamadas, ['pausar']);
});

test('formatarRestante', () => {
  assert.equal(formatarRestante(80000), '1:20');
  assert.equal(formatarRestante(59001), '1:00');
  assert.equal(formatarRestante(0), '0:00');
});
