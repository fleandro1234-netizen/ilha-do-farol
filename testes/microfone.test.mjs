// Tarefa 32: gravação do adulto no microfone. WAV PCM 16 bits, mono, 16 kHz, montado aqui (sem MediaRecorder: o formato
// dele muda por aparelho). Regra pura no Node; o microfone entra por parâmetro (de mentira no teste).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { paraWav, gravarDoMicrofone, LIMITE_GRAVACAO_MS } from '../ilha/js/nucleo/midia-aparelho.js';

const texto = (b, i, n) => String.fromCharCode(...b.slice(i, i + n));
const dv = b => new DataView(b.buffer, b.byteOffset, b.byteLength);

test('WAV de 2 s a 16 kHz: 64.044 bytes, RIFF/WAVE, fmt PCM de 1 canal, 16000 Hz e 16 bits', () => {
  const w = paraWav(new Float32Array(32000).fill(0.25), 16000);
  assert.equal(w.length, 64044);
  const v = dv(w);
  assert.equal(texto(w, 0, 4), 'RIFF');
  assert.equal(v.getUint32(4, true), 64036);
  assert.equal(texto(w, 8, 4), 'WAVE');
  assert.equal(texto(w, 12, 4), 'fmt ');
  assert.equal(v.getUint32(16, true), 16);
  assert.equal(v.getUint16(20, true), 1, 'PCM');
  assert.equal(v.getUint16(22, true), 1, '1 canal');
  assert.equal(v.getUint32(24, true), 16000, 'taxa');
  assert.equal(v.getUint32(28, true), 32000, 'bytes por segundo');
  assert.equal(v.getUint16(32, true), 2, 'bloco');
  assert.equal(v.getUint16(34, true), 16, '16 bits');
  assert.equal(texto(w, 36, 4), 'data');
  assert.equal(v.getUint32(40, true), 64000);
  assert.equal(v.getInt16(44, true), Math.round(0.25 * 32767));
});

test('2 s gravados a 48 kHz viram os mesmos 64.044 bytes, pela média de cada 3 amostras', () => {
  const a = new Float32Array(96000);
  for (let i = 0; i < a.length; i += 3) { a[i] = 0.3; a[i + 1] = 0.6; a[i + 2] = 0.9; }
  const w = paraWav(a, 48000);
  assert.equal(w.length, 64044);
  assert.equal(dv(w).getUint32(24, true), 16000);
  assert.equal(dv(w).getInt16(44, true), Math.round(0.6 * 32767));
  assert.equal(dv(w).getInt16(64042, true), Math.round(0.6 * 32767));
});

test('amostra acima de 1 vira 32767 e abaixo de -1 vira -32768; vazio dá só o cabeçalho', () => {
  const w = paraWav(new Float32Array([2, -3, 1, -1, 0]), 16000);
  const v = dv(w);
  assert.deepEqual([0, 1, 2, 3, 4].map(i => v.getInt16(44 + i * 2, true)), [32767, -32768, 32767, -32768, 0]);
  assert.equal(paraWav(new Float32Array(0), 44100).length, 44);
  assert.throws(() => paraWav(new Float32Array(10), 0), /taxa-invalida/);
});

// Microfone de mentira: o "processador" recebe blocos que o teste empurra; o relógio é do teste.
function microfoneDeMentira({ recusar = false } = {}) {
  const estado = { blocos: null, fechado: false, faixasParadas: 0, agendado: [] };
  const faixa = { stop: () => { estado.faixasParadas++; } };
  const midia = { getUserMedia: async () => { if (recusar) throw Object.assign(new Error('negado'), { name: 'NotAllowedError' }); return { getTracks: () => [faixa] }; } };
  class Contexto {
    constructor() { this.sampleRate = 48000; this.destination = {}; }
    createMediaStreamSource() { return { connect() {}, disconnect() {} }; }
    createScriptProcessor() {
      const p = { connect() {}, disconnect() {}, onaudioprocess: null };
      estado.blocos = bloco => p.onaudioprocess && p.onaudioprocess({ inputBuffer: { getChannelData: () => bloco } });
      return p;
    }
    async close() { estado.fechado = true; }
  }
  const agendar = (fn, ms) => { estado.agendado.push({ fn, ms }); return estado.agendado.length; };
  return { estado, opcoes: { midia, Contexto, agendar, desagendar: () => {} } };
}

test('gravar: 1 s a 48 kHz vira 1 s a 16 kHz; parar fecha o microfone e o som', async () => {
  const m = microfoneDeMentira();
  const niveis = [];
  const g = await gravarDoMicrofone({ ...m.opcoes, aoNivel: n => niveis.push(n) });
  for (let i = 0; i < 12; i++) m.estado.blocos(new Float32Array(4000).fill(0.5));
  const blob = await g.parar();
  assert.equal(blob.type, 'audio/wav');
  assert.equal(blob.size, 44 + 16000 * 2);
  assert.equal(m.estado.faixasParadas, 1);
  assert.equal(m.estado.fechado, true);
  assert.ok(niveis.length > 0 && niveis.every(n => n >= 0 && n <= 1));
});

test('limite: 31 s pedidos param em 30 s; o que chega depois do limite fica fora', async () => {
  assert.equal(LIMITE_GRAVACAO_MS, 30000);
  const m = microfoneDeMentira();
  const g = await gravarDoMicrofone({ ...m.opcoes, limiteMs: 31000 });
  assert.equal(m.estado.agendado[0].ms, 30000);
  m.estado.blocos(new Float32Array(48000).fill(0.1));
  m.estado.agendado[0].fn();
  m.estado.blocos(new Float32Array(48000).fill(0.1));
  const blob = await g.parar();
  assert.equal(blob.size, 44 + 16000 * 2, 'só o segundo antes do limite');
  assert.equal(m.estado.faixasParadas, 1, 'o limite já soltou o microfone; parar depois não solta de novo');
});

test('microfone negado: erro "sem-microfone"; cancelar solta o microfone sem devolver som', async () => {
  const negado = microfoneDeMentira({ recusar: true });
  await assert.rejects(gravarDoMicrofone(negado.opcoes), /^Error: sem-microfone$/);
  await assert.rejects(gravarDoMicrofone({ ...negado.opcoes, midia: undefined }), /^Error: sem-microfone$/);
  const m = microfoneDeMentira();
  const g = await gravarDoMicrofone(m.opcoes);
  m.estado.blocos(new Float32Array(4800).fill(0.2));
  g.cancelar();
  assert.equal(m.estado.faixasParadas, 1);
  assert.equal(m.estado.fechado, true);
});

test('_headers: microfone liberado só para a própria Ilha; câmera, localização, pagamento e USB negados', () => {
  const h = readFileSync(new URL('../ilha/_headers', import.meta.url), 'utf8');
  const linha = h.split(/\r?\n/).find(l => l.includes('Permissions-Policy'));
  assert.match(linha, /microphone=\(self\)/);
  for (const n of ['camera=()', 'geolocation=()', 'payment=()', 'usb=()']) assert.ok(linha.includes(n), n);
});
