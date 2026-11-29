import test from 'node:test';
import assert from 'node:assert/strict';
import { dimensoesPelosBytes, prepararFoto } from '../ilha/js/nucleo/midia-aparelho.js';

const u16 = valor => [(valor >> 8) & 0xFF, valor & 0xFF];
const u24le = valor => [valor & 0xFF, (valor >> 8) & 0xFF, (valor >> 16) & 0xFF];

function jpegComSof(marcador) {
  const app1 = new Uint8Array((20 * 1024) + 2);
  app1.set([0xFF, 0xE1, 0x50, 0x00]);
  const sof = [0xFF, marcador, 0x00, 0x08, 0x08, ...u16(8000), ...u16(6000), 0x03];
  const bytes = new Uint8Array(2 + app1.length + sof.length);
  bytes.set([0xFF, 0xD8]);
  bytes.set(app1, 2);
  bytes.set(sof, 2 + app1.length);
  return bytes;
}

function webp(tipo, dados) {
  const bytes = new Uint8Array(20 + dados.length);
  bytes.set([0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x45, 0x42, 0x50]);
  bytes.set([...tipo].map(letra => letra.charCodeAt(0)), 12);
  bytes.set(dados, 20);
  return bytes;
}

test('lê dimensões de PNG pelo IHDR', () => {
  const png = new Uint8Array(24);
  png.set([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52]);
  png.set([0, 0, 0x1F, 0x40, 0, 0, 0x17, 0x70], 16);
  assert.deepEqual(dimensoesPelosBytes(png), { largura: 8000, altura: 6000 });
});

test('pula APP1 grande e lê SOF0 e SOF2', () => {
  assert.deepEqual(dimensoesPelosBytes(jpegComSof(0xC0)), { largura: 6000, altura: 8000 });
  assert.deepEqual(dimensoesPelosBytes(jpegComSof(0xC2)), { largura: 6000, altura: 8000 });
  const cortado = jpegComSof(0xC0).slice(0, 2 + ((20 * 1024) + 2));
  assert.equal(dimensoesPelosBytes(cortado), null);
});

test('lê dimensões das três variantes WebP', () => {
  const vp8x = webp('VP8X', [0, 0, 0, 0, ...u24le(4031), ...u24le(3023)]);
  const vp8l = webp('VP8L', [0x2F, 0x2B, 0xC1, 0x31, 0x00]);
  const vp8 = webp('VP8 ', [0, 0, 0, 0x9D, 0x01, 0x2A, 0x80, 0x02, 0xE0, 0x01]);
  assert.deepEqual(dimensoesPelosBytes(vp8x), { largura: 4032, altura: 3024 });
  assert.deepEqual(dimensoesPelosBytes(vp8l), { largura: 300, altura: 200 });
  assert.deepEqual(dimensoesPelosBytes(vp8), { largura: 640, altura: 480 });
});

test('rejeita cabeçalhos sem imagem', () => {
  assert.equal(dimensoesPelosBytes(new Uint8Array([0x3C, 0x68, 0x74, 0x6D, 0x6C])), null);
  assert.equal(dimensoesPelosBytes(new Uint8Array(0)), null);
});

test('rejeita tamanho excessivo e bytes de HTML antes de decodificar', async () => {
  await assert.rejects(prepararFoto(new Blob([new Uint8Array(16 * 1024 * 1024)])), { message: 'foto-grande' });
  await assert.rejects(prepararFoto(new Blob([new Uint8Array([0x3C, 0x68, 0x74, 0x6D, 0x6C])])), { message: 'tipo-invalido' });
});

test('auditoria: PNG pequeno que declara 30.000 x 30.000 px é recusado antes de decodificar', async () => {
  const png = new Uint8Array(24);
  png.set([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52]);
  png.set([0, 0, 0x75, 0x30, 0, 0, 0x75, 0x30], 16);
  await assert.rejects(prepararFoto(new Blob([png])), { message: 'foto-grande' });
});

// JPEG com mais de 256 KB de metadados (segmentos APP2) antes do SOF, que declara largura x altura
function jpegComMetadadosLongos(largura, altura, { semSof = false } = {}) {
  const partes = [new Uint8Array([0xFF, 0xD8])];
  for (let i = 0; i < 5; i++) { const app = new Uint8Array(2 + 0xFFFF); app.set([0xFF, 0xE2, 0xFF, 0xFF]); partes.push(app); }
  if (!semSof) partes.push(new Uint8Array([0xFF, 0xC0, 0x00, 0x08, 0x08, ...u16(altura), ...u16(largura), 0x03]));
  return new Blob(partes);
}

test('auditoria: metadados longos não escondem o tamanho; 100 MP depois de 320 KB de metadados é recusado', async () => {
  const foto = jpegComMetadadosLongos(10000, 10000);
  assert.ok(foto.size > 262144);
  await assert.rejects(prepararFoto(foto), { message: 'foto-grande' });
});

test('auditoria: foto cujo tamanho não se descobre nunca é decodificada inteira', async () => {
  let decodificou = false;
  const antes = globalThis.createImageBitmap;
  globalThis.createImageBitmap = async () => { decodificou = true; throw new Error('não devia decodificar'); };
  try {
    await assert.rejects(prepararFoto(jpegComMetadadosLongos(0, 0, { semSof: true })), { message: 'foto-ilegivel' });
    assert.equal(decodificou, false);
  } finally { globalThis.createImageBitmap = antes; }
});
