// Etapa 6, S1: o som de toque. O WAV é montado em memória com o mesmo envelope do toque do jogo 0.4.4 (que ela já
// ouviu): 520 Hz, 0,18 s, sobe em 0,06 s até o pico e cai até o fim. A regra de quando soar é uma função pura.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { montarWav, deveSoarToque, PICO_TOQUE } from '../ilha/js/nucleo/efeitos.js';

const txt = (v, o, n) => String.fromCharCode(...Array.from({ length: n }, (_, i) => v.getUint8(o + i)));

test('o toque vira um WAV mono de 22.050 Hz e 16 bits com 5.733 amostras (11.510 bytes)', () => {
  const buf = montarWav([520], 0, 0.18);
  const v = new DataView(buf);
  assert.equal(buf.byteLength, 11510);
  assert.equal(txt(v, 0, 4), 'RIFF');
  assert.equal(txt(v, 8, 4), 'WAVE');
  assert.equal(v.getUint16(22, true), 1);
  assert.equal(v.getUint32(24, true), 22050);
  assert.equal(v.getUint16(34, true), 16);
  assert.equal(v.getUint32(40, true), 11466);
  const amostras = Array.from({ length: 5733 }, (_, k) => v.getInt16(44 + k * 2, true));
  assert.equal(amostras[0], 0);
  assert.equal(amostras.at(-1), 0);
  const maior = Math.max(...amostras.map(Math.abs));
  assert.ok(maior >= 4800 && maior <= 5243, 'pico ' + maior);
  assert.equal(PICO_TOQUE, 0.16);
});

test('o pico pode ser outro (som suave do Meu Tempo: 0,12 e 0,6 s)', () => {
  const buf = montarWav([523.25], 0, 0.6, 0.12);
  const v = new DataView(buf);
  const n = v.getUint32(40, true) / 2;
  assert.equal(n, Math.ceil((0.6 + 0.08) * 22050));
  const maior = Math.max(...Array.from({ length: n }, (_, k) => Math.abs(v.getInt16(44 + k * 2, true))));
  assert.ok(maior >= 3600 && maior <= 3933, 'pico ' + maior);
});

test('o toque só soa ligado, com volume, sem fala começando, fora do adulto e a 150 ms do anterior', () => {
  const base = { ligado: true, volume: 0.9, falando: false, doAdulto: false, msDesdeUltimo: 1000 };
  assert.equal(deveSoarToque(base), true);
  assert.equal(deveSoarToque({ ...base, ligado: false }), false);
  assert.equal(deveSoarToque({ ...base, volume: 0 }), false);
  assert.equal(deveSoarToque({ ...base, falando: true }), false);
  assert.equal(deveSoarToque({ ...base, doAdulto: true }), false);
  assert.equal(deveSoarToque({ ...base, msDesdeUltimo: 100 }), false);
  assert.equal(deveSoarToque({ ...base, msDesdeUltimo: 150 }), true);
  assert.equal(deveSoarToque({ ...base, msDesdeUltimo: 200 }), true);
});
