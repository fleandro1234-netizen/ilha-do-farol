// Tarefa 31: a arte nova da V2 entra no arte.json; toda figura que o app pede tem imagem ou desenho de reserva.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { chavesUsadas, DA_V2 } from '../ferramentas/copiar_arte.mjs';
import { svgDeReserva } from '../ilha/js/nucleo/arte.js';
import { sequenciasDeFabrica } from '../ilha/js/ferramentas/passos.js';

const IMG = new URL('../ilha/img/', import.meta.url);
const MAPA = JSON.parse(readFileSync(new URL('arte.json', IMG), 'utf8'));

test('as 11 figuras da V2 estão no arte.json e em ilha/img, como WebP', () => {
  // Etapa 6, E6 (17/12/2026): os 3 cartões de necessidade do Eu Preciso ganharam figura (água, banheiro, dor)
  assert.deepEqual(DA_V2, ['cartao-agua', 'cartao-banheiro', 'cartao-dor', 'comunicar', 'ferr-escolhas',
    'ferr-historias', 'ferr-tempo', 'ferr-voz', 'lume-agitado', 'lume-cansado', 'lume-naosei']);
  for (const k of DA_V2) {
    assert.equal(MAPA[k], k + '.webp', k);
    const b = readFileSync(new URL(k + '.webp', IMG));
    assert.equal(b.subarray(0, 4).toString('latin1'), 'RIFF', k);
    assert.equal(b.subarray(8, 12).toString('latin1'), 'WEBP', k);
    assert.ok(b.length > 10000 && b.length < 120000, k + ': ' + b.length + ' bytes');
  }
});

test('toda arte:<chave> usada pelo app tem imagem no arte.json ou desenho de reserva', () => {
  // até a 2.6.0 os 3 cartões de necessidade caíam no desenho de reserva genérico (forma e letra); agora nenhum cai
  const semNada = chavesUsadas().filter(k => !MAPA[k] && !svgDeReserva(k));
  assert.deepEqual(semNada, []);
  for (const f of Object.values(MAPA)) assert.ok(existsSync(new URL(f, IMG)), 'falta ' + f);
});

test('as 13 etapas de fábrica do Passo a Passo têm figura de verdade, não a letra de reserva (Etapa 6)', () => {
  // a 2.4.0 só copiou passo-maos-1: as outras 12 apareciam como uma letra numa caixa
  const chaves = sequenciasDeFabrica().flatMap(s => s.etapas.map(t => t.figura.replace(/^arte:/, '')));
  assert.equal(chaves.length, 13);
  for (const k of chaves) {
    assert.equal(MAPA[k], k + '.webp', k);
    assert.ok(chavesUsadas().includes(k), k + ' não é vista pelo copiar_arte.mjs');
  }
});
