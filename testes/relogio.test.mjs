// Tarefa 7: timer por carimbo de hora (o restante é calculado, não contado) e relógio central único.
import { test, mock } from 'node:test';
import assert from 'node:assert/strict';
import {
  novoTimer, pausar, continuar, estender, parar, restanteMs, fase, ligarRelogio, agora, adiantar, reiniciarRelogio,
} from '../ilha/js/nucleo/relogio.js';

const S = 1000;

test('novoTimer tem a forma do plano', () => {
  assert.deepEqual(novoTimer(120 * S, 5, 'rotina'), {
    duracaoMs: 120000, inicio: 5, pausadoEm: null, pausadoTotalMs: 0, extensoesMs: 0, extensoes: 0, parado: false, origem: 'rotina',
  });
});

test('2 min; pausa em 30 s; continua em 90 s; em 120 s faltam 60 s', () => {
  let t = novoTimer(120 * S, 0);
  t = pausar(t, 30 * S);
  assert.equal(restanteMs(t, 60 * S), 90 * S, 'pausado não anda');
  t = continuar(t, 90 * S);
  assert.equal(restanteMs(t, 120 * S), 60 * S);
});

test('as funções não mudam o timer original', () => {
  const t = novoTimer(60 * S, 0);
  const copia = structuredClone(t);
  pausar(t, 1); continuar(pausar(t, 1), 2); estender(t, 5); parar(t);
  assert.deepEqual(t, copia);
});

test('estender 60 s com 10 s restantes dá 70 s', () => {
  const t = novoTimer(60 * S, 0);
  const e = estender(t, 60 * S);
  assert.equal(restanteMs(e, 50 * S), 70 * S);
  assert.equal(e.extensoes, 1);
  assert.equal(estender(e, 1000).extensoes, 2);
});

test('aviso de 60 s: 61 s correndo, 59 s aviso, 0 acabou; pausado e parado', () => {
  const t = novoTimer(120 * S, 0);
  assert.equal(fase(t, 59 * S, 60 * S), 'correndo');
  assert.equal(fase(t, 61 * S, 60 * S), 'aviso');
  assert.equal(fase(t, 120 * S, 60 * S), 'acabou');
  assert.equal(fase(t, 500 * S, 60 * S), 'acabou');
  assert.equal(fase(t, 61 * S, 0), 'correndo', 'sem aviso');
  assert.equal(fase(pausar(t, 10 * S), 20 * S, 60 * S), 'pausado');
  assert.equal(fase(parar(t), 20 * S, 60 * S), 'parado');
});

test('restante nunca menor que 0 nem maior que a duração com as extensões', () => {
  const t = novoTimer(60 * S, 100 * S);
  assert.equal(restanteMs(t, 90 * S), 60 * S, 'relógio do aparelho voltou 10 s antes do início');
  assert.equal(restanteMs(t, 10000 * S), 0);
  const p = continuar(pausar(t, 120 * S), 110 * S); // continuou antes de pausar (relógio voltou)
  assert.equal(restanteMs(p, 130 * S), 30 * S, 'continua do ponto da pausa (120 s, 40 s restantes): aos 130 s faltam 30 s');
});

test('relógio central: 4 tiques em 1 s; ligar duas vezes devolve o mesmo relógio', () => {
  reiniciarRelogio();
  mock.timers.enable({ apis: ['setInterval', 'Date'], now: 1000 });
  try {
    const tiques = [];
    const ouvir = t => tiques.push(t);
    const d1 = ligarRelogio(ouvir);
    const d2 = ligarRelogio(ouvir);
    assert.equal(d1, d2);
    // em passos de 250 ms: com tick(1000) de uma vez, o relógio falso do Node põe o Date no fim antes de rodar
    for (let i = 0; i < 4; i++) mock.timers.tick(250);
    assert.equal(tiques.length, 4);
    assert.deepEqual(tiques[0], { agora: 1250, anterior: 1000 });
    assert.deepEqual(tiques[3], { agora: 2000, anterior: 1750 });
    d1();
    mock.timers.tick(1000);
    assert.equal(tiques.length, 4, 'desligado não tica');
  } finally { mock.timers.reset(); reiniciarRelogio(); }
});

test('adiantar (modo de teste) move o agora e dispara um tique', () => {
  reiniciarRelogio();
  mock.timers.enable({ apis: ['setInterval', 'Date'], now: 0 });
  try {
    const tiques = [];
    const desligar = ligarRelogio(t => tiques.push(t));
    adiantar(10 * 60 * S);
    assert.equal(agora(), 600000);
    assert.deepEqual(tiques.at(-1), { agora: 600000, anterior: 0 });
    desligar();
  } finally { mock.timers.reset(); reiniciarRelogio(); }
});
