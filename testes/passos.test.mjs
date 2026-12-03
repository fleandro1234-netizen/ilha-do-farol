// Tarefa 28: Passo a Passo (Feito, Recomeçar, pular e voltar, estado mínimo, sequência curta).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FERRAMENTA as passos, sequenciasDeFabrica, sequenciasNaLista } from '../ilha/js/ferramentas/passos.js';
import { ferramenta } from '../ilha/js/ferramentas/indice.js';
import { sanearPerfil } from '../ilha/js/nucleo/esquema.js';
import { validarParaPublicar } from '../ilha/js/nucleo/perfis.js';
import { TIPOS_DE_MODELO } from '../ilha/js/nucleo/modelos.js';

const seq = (id, n) => ({ id, nome: id, etapas: Array.from({ length: n }, (_, i) => ({ id: id + '-' + i, texto: 'Etapa ' + (i + 1), figura: null })) });
const cfgCom = (extra, ...ss) => passos.sanear({ sequencias: ss, ...extra });

test('registrado; padrão com os 3 modelos de fábrica e a arte da Oficina dos Passos', () => {
  assert.equal(ferramenta('passos'), passos);
  const cfg = passos.padrao();
  assert.deepEqual(cfg.sequencias.map(s => [s.nome, s.etapas.length]), [['Escovar os dentes', 4], ['Lavar as mãos', 5], ['Vestir', 4]]);
  assert.deepEqual(cfg.sequencias[1].etapas.map(t => t.figura), ['arte:passo-maos-1', 'arte:passo-maos-2', 'arte:passo-maos-3', 'arte:passo-maos-4', 'arte:passo-maos-5']);
  assert.deepEqual([cfg.permitirPular, cfg.permitirVoltar, cfg.mostrar], [true, true, 'fileira']);
  assert.equal(sequenciasNaLista(cfg).length, 3);
  assert.ok('sequencia' in TIPOS_DE_MODELO);
});

test('"Feito" avança de 1 para 2; na última, volta à 1', () => {
  const cfg = cfgCom({}, seq('teste-a', 3));
  let e = passos.estadoInicial();
  e = passos.acoes.feito(e, cfg, { id: 'teste-a' });
  assert.equal(e['teste-a'], 1);
  e = passos.acoes.feito(e, cfg, { id: 'teste-a' });
  assert.equal(e['teste-a'], 2);
  e = passos.acoes.feito(e, cfg, { id: 'teste-a' });
  assert.equal(e['teste-a'], 0, 'depois da última, a próxima vez começa da primeira');
});

test('"Recomeçar" volta à etapa 1', () => {
  const cfg = cfgCom({}, seq('teste-a', 4));
  assert.equal(passos.acoes.recomecar({ 'teste-a': 3 }, cfg, { id: 'teste-a' })['teste-a'], 0);
});

test('o estado só tem a etapa atual de cada sequência: nenhuma outra chave, nenhuma hora, nenhuma contagem', () => {
  const cfg = cfgCom({}, seq('teste-a', 4), seq('teste-b', 2));
  let e = passos.estadoInicial();
  for (let i = 0; i < 6; i++) e = passos.acoes.feito(e, cfg, { id: 'teste-a' });
  e = passos.acoes.feito(e, cfg, { id: 'teste-b' });
  e = passos.acoes.recomecar(e, cfg, { id: 'teste-b' });
  assert.deepEqual(e, { 'teste-a': 2, 'teste-b': 0 });
  assert.ok(Object.values(e).every(v => Number.isInteger(v) && v < 12), 'só índices');
});

test('sem pular, não vai para a frente pelas setas; sem voltar, não volta', () => {
  const sem = cfgCom({ permitirPular: false, permitirVoltar: false }, seq('teste-a', 4));
  assert.deepEqual(passos.acoes.ir({ 'teste-a': 1 }, sem, { id: 'teste-a', etapa: 2 }), { 'teste-a': 1 });
  assert.deepEqual(passos.acoes.ir({ 'teste-a': 1 }, sem, { id: 'teste-a', etapa: 0 }), { 'teste-a': 1 });
  const com = cfgCom({}, seq('teste-a', 4));
  assert.deepEqual(passos.acoes.ir({ 'teste-a': 1 }, com, { id: 'teste-a', etapa: 3 }), { 'teste-a': 3 });
  assert.deepEqual(passos.acoes.ir({ 'teste-a': 1 }, com, { id: 'teste-a', etapa: 9 }), { 'teste-a': 1 }, 'fora da sequência não muda');
});

test('reconciliar: índice fora da sequência encurtada volta a 0; sequência apagada some', () => {
  const cfg = cfgCom({}, seq('teste-a', 3), seq('teste-b', 5));
  assert.deepEqual(passos.reconciliar({ 'teste-a': 4, 'teste-b': 2, apagada: 1 }, cfg), { 'teste-a': 0, 'teste-b': 2 });
});

test('sequência com menos de 2 etapas não publica e diz por quê', () => {
  const p = sanearPerfil({ apelido: 'Teste A', personagem: 'lume', ferramentas: { ligadas: ['passos'] }, comunicar: { ligado: false },
    cfg: { passos: { sequencias: [seq('teste-a', 3), seq('teste-b', 1)] } } });
  assert.deepEqual(validarParaPublicar(p), ['sequencia-curta']);
  assert.equal(passos.mensagens['sequencia-curta'], 'Há sequência do Passo a Passo com menos de 2 etapas.');
  assert.deepEqual(sequenciasNaLista(p.cfg.passos).map(s => s.id), ['teste-a']);
});

test('toque duplo no "Feito": o segundo chega com a etapa velha e não faz nada (nem pula, nem dá a volta)', () => {
  const cfg = cfgCom({ permitirPular: false }, seq('teste-a', 4));
  let e = passos.acoes.feito(passos.estadoInicial(), cfg, { id: 'teste-a', de: 0 });
  e = passos.acoes.feito(e, cfg, { id: 'teste-a', de: 0 });
  assert.equal(e['teste-a'], 1, 'dois toques na etapa 1 levam só à 2');
  e = { 'teste-a': 2 };
  e = passos.acoes.feito(e, cfg, { id: 'teste-a', de: 2 });
  e = passos.acoes.feito(e, cfg, { id: 'teste-a', de: 2 });
  assert.equal(e['teste-a'], 3, 'dois toques na penúltima param na última, sem voltar à primeira');
});
