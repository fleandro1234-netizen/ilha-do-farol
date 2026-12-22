// Tarefa 33: as falas fixas da V2 (FALAS e frases de fábrica das ferramentas) gravadas na voz do jogo.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { FALAS } from '../ilha/js/nucleo/falas.js';
import { chaveFala } from '../ilha/js/nucleo/voz-chave.js';
import { catalogoCompleto, frasesDeFabrica, SEM_GRAVACAO } from '../ferramentas/frases_de_fabrica.mjs';

const RAIZ = fileURLToPath(new URL('..', import.meta.url));
const AUDIO = fileURLToPath(new URL('../ilha/audio/', import.meta.url));
const GRAVADAS = JSON.parse(readFileSync(AUDIO + 'falas.json', 'utf8'));
const CATALOGO = catalogoCompleto();

test('frases de fábrica: as cinco ferramentas, com os textos que a criança ouve', () => {
  const lista = frasesDeFabrica();
  const por = {};
  for (const f of lista) { const o = f.id.split('.')[1]; por[o] = (por[o] || 0) + 1; }
  assert.deepEqual(por, { comoestou: 15, voz: 126, escolhas: 6, historias: 16, passos: 13 });
  const textos = lista.map(f => f.texto);
  for (const t of ['Eu estou calmo.', 'Ir para o cantinho', 'Eu', 'Mãe', 'Ouvido', 'Eu escolho blocos.', 'Eu não quero.',
    'Eu quero outra coisa.', 'Às vezes eu vou ao médico. Um adulto que eu conheço vai comigo.', 'Pôr a pasta na escova', 'Tênis']) {
    assert.ok(textos.includes(t), t);
  }
  assert.ok(lista.every(f => f.quem === 'lume'));
});

test('o catálogo tem o FALAS inteiro e as frases de fábrica, sem chave repetida', () => {
  const chaves = CATALOGO.map(f => f.chave);
  assert.equal(new Set(chaves).size, chaves.length);
  for (const f of FALAS) assert.ok(chaves.includes(chaveFala(f)), f.id);
  for (const f of frasesDeFabrica()) assert.ok(chaves.includes(chaveFala(f)), f.texto);
  assert.equal(CATALOGO.length, 225);
});

test('toda fala do catálogo tem gravação com t e q iguais, sem exceção desde a 2.7.0', () => {
  const faltam = CATALOGO.filter(f => { const a = GRAVADAS[f.chave]; return !(a && a.t === f.texto && a.q === f.quem); });
  assert.deepEqual(faltam.map(f => f.texto).sort(), [...SEM_GRAVACAO].sort());
  assert.deepEqual(SEM_GRAVACAO, []);
  assert.equal(Object.keys(GRAVADAS).length, 225);
});

test('cada gravação do falas.json é de uma fala do catálogo, com a chave do texto e do falante', () => {
  const chaves = new Set(CATALOGO.map(f => f.chave));
  for (const [k, a] of Object.entries(GRAVADAS)) {
    assert.equal(chaveFala({ quem: a.q, texto: a.t }), k, 'chave de ' + a.t);
    assert.ok(chaves.has(k), 'fora do catálogo: ' + a.t);
    assert.equal(a.f, 'v/' + k + '.mp3');
    assert.ok(typeof a.d === 'number' && a.d > 0 && a.d < 30, 'duração de ' + a.t);
  }
});

test('o nome e a pasta da chave da voz não aparecem em nenhum arquivo do repositório', () => {
  // o padrão vai em pedaços para este arquivo não achar a si mesmo
  const padrao = ['c', ':.\\{1,2\\}', 'eleven', '\\|', 'chave', '\\.txt'].join('');
  const r = spawnSync('git', ['grep', '-n', '-I', '-i', padrao, '--', '.'], { cwd: RAIZ, encoding: 'utf8' });
  assert.equal(r.status, 1, 'achado: ' + (r.stdout || r.stderr));
});

test('cada MP3 é áudio MPEG de verdade (quadro no começo, depois da etiqueta ID3) e do tamanho da duração anotada', () => {
  // o robô de aceite prova que o tocador escolhe a gravação; aqui, que a gravação escolhida é som (e não arquivo vazio)
  for (const a of Object.values(GRAVADAS)) {
    const b = readFileSync(AUDIO + a.f);
    let o = 0;
    if (b.subarray(0, 3).toString('latin1') === 'ID3') o = 10 + ((b[6] & 0x7f) << 21 | (b[7] & 0x7f) << 14 | (b[8] & 0x7f) << 7 | (b[9] & 0x7f));
    assert.ok(b[o] === 0xff && (b[o + 1] & 0xe0) === 0xe0, a.f + ': sem quadro MPEG no começo');
    assert.ok(b.length >= a.d * 2000, a.f + ': ' + b.length + ' bytes para ' + a.d + ' s');
  }
});

test('os MP3 da Ilha e do jogo duram o que o falas.json anota e nenhum é igual a outro', () => {
  // conta os quadros MPEG 1 camada III (56 kbps, 44,1 kHz, 1.152 amostras): pega arquivo vazio, cortado ou trocado
  const KBPS = [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320], HZ = [44100, 48000, 32000];
  for (const pasta of ['../ilha/audio/', '../docs/jogo/audio/']) {
    const base = fileURLToPath(new URL(pasta, import.meta.url));
    const vistos = new Map();
    for (const a of Object.values(JSON.parse(readFileSync(base + 'falas.json', 'utf8')))) {
      const b = readFileSync(base + a.f);
      let o = b.subarray(0, 3).toString('latin1') === 'ID3' ? 10 + ((b[6] & 0x7f) << 21 | (b[7] & 0x7f) << 14 | (b[8] & 0x7f) << 7 | (b[9] & 0x7f)) : 0;
      let quadros = 0, hz = 44100;
      while (o + 4 <= b.length && b[o] === 0xff && (b[o + 1] & 0xfe) === 0xfa) {
        hz = HZ[(b[o + 2] >> 2) & 3];
        o += Math.floor(144000 * KBPS[b[o + 2] >> 4] / hz) + ((b[o + 2] >> 1) & 1);
        quadros++;
      }
      const s = quadros * 1152 / hz;
      assert.ok(s > a.d - 0.03 && s < a.d + 0.15, `${pasta}${a.f}: ${s.toFixed(2)} s de áudio para ${a.d} s anotados`);
      const igual = vistos.get(b.toString('latin1'));
      assert.equal(igual, undefined, `${a.f} tem o mesmo áudio de ${igual}`);
      vistos.set(b.toString('latin1'), a.f);
    }
  }
});

test('ilha/audio/v tem só os MP3 do falas.json: nada sobra nem falta', () => {
  const noDisco = readdirSync(AUDIO + 'v').sort();
  const listados = Object.values(GRAVADAS).map(a => a.f.slice(2)).sort();
  assert.deepEqual(noDisco, listados);
});
