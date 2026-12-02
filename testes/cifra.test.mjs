// Tarefa 21: arquivo .ilha (cabeçalho de 41 bytes autenticado, AES-256-GCM, PBKDF2-SHA256) e senha de 5 palavras
// (eram 4 até a 2.2.0; decisão dele em 02/12).
// Testes com 1.000 voltas, liberadas só por parâmetro (minimo: 1000); o padrão do app recusa abaixo de 100 mil.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { webcrypto } from 'node:crypto';
import { PALAVRAS, gerarSenha, normalizarSenha } from '../ilha/js/nucleo/palavras.js';
import { cifrar, decifrar, pareceArquivoIlha, VOLTAS_ARQUIVO, TETO_ARQUIVO } from '../ilha/js/nucleo/cifra.js';

const TESTE = { iter: 1000 };
const ABRIR = { minimo: 1000 };
const SENHA = 'gato-cachorro-cavalo-ovelha';

function aleatorios(n) {
  const b = new Uint8Array(n);
  for (let i = 0; i < n; i += 65536) webcrypto.getRandomValues(b.subarray(i, Math.min(n, i + 65536)));
  return b;
}
const be32 = (b, pos) => new DataView(b.buffer, b.byteOffset).getUint32(pos);
function poe32(b, pos, v) { new DataView(b.buffer, b.byteOffset).setUint32(pos, v); }

// espião do WebCrypto: conta quantas vezes o PBKDF2 e o AES rodam
function espiao() {
  const s = webcrypto.subtle;
  const n = { importKey: 0, deriveKey: 0, decrypt: 0 };
  return {
    n,
    importKey: (...a) => { n.importKey++; return s.importKey(...a); },
    deriveKey: (...a) => { n.deriveKey++; return s.deriveKey(...a); },
    encrypt: (...a) => s.encrypt(...a),
    decrypt: (...a) => { n.decrypt++; return s.decrypt(...a); },
  };
}

test('PALAVRAS: 1.024 palavras de 3 a 10 letras, só de a a z, sem repetição', () => {
  assert.equal(PALAVRAS.length, 1024);
  assert.equal(new Set(PALAVRAS).size, 1024);
  for (const p of PALAVRAS) assert.match(p, /^[a-z]{3,10}$/, p);
  assert.ok(Object.isFrozen(PALAVRAS));
});

test('gerarSenha com aleatório fixo [0, 1, 2, 3, 4] dá as 5 primeiras palavras da lista', () => {
  assert.equal(gerarSenha(() => [0, 1, 2, 3, 4]), PALAVRAS.slice(0, 5).join('-'));
  assert.equal(gerarSenha(() => [1024, 1025, 2047, 4294967295, 3]), [PALAVRAS[0], PALAVRAS[1], PALAVRAS[1023], PALAVRAS[1023], PALAVRAS[3]].join('-'));
  const sorteada = gerarSenha();
  assert.match(sorteada, /^[a-z]+(-[a-z]+){4}$/);
  for (const p of sorteada.split('-')) assert.ok(PALAVRAS.includes(p), p);
});

test('normalizarSenha: maiúscula, acento, espaço e hífen viram a mesma senha', () => {
  assert.equal(normalizarSenha('  Gato Cachorro-CAVALO   ovelha '), SENHA);
  assert.equal(normalizarSenha('gáto, cachorro. cavalo_ovelha'), SENHA);
  assert.equal(normalizarSenha(''), '');
  assert.equal(normalizarSenha(null), '');
});

test('ida e volta de 1 MB de bytes aleatórios; cabeçalho com ILHA, versão 1, voltas e tamanho', async () => {
  const claro = aleatorios(1024 * 1024);
  const env = await cifrar(claro, SENHA, TESTE);
  assert.equal(env.length, 41 + claro.length + 16);
  assert.deepEqual([...env.subarray(0, 4)], [0x49, 0x4c, 0x48, 0x41]);
  assert.equal(env[4], 1);
  assert.equal(be32(env, 5), 1000);
  assert.equal(be32(env, 9), claro.length + 16);
  assert.equal(pareceArquivoIlha(env), true);
  const volta = await decifrar(env, SENHA, ABRIR);
  assert.deepEqual(volta, claro);
  // a senha digitada com espaço e maiúscula abre o mesmo arquivo
  assert.deepEqual(await decifrar(env.buffer, '  GATO cachorro Cavalo ovelha', ABRIR), claro);
});

test('sem iter, a exportação usa 600 mil voltas; duas cifras do mesmo dado têm sal e iv diferentes', async () => {
  const env = await cifrar(new Uint8Array([1, 2, 3]), SENHA);
  assert.equal(VOLTAS_ARQUIVO, 600000);
  assert.equal(be32(env, 5), 600000);
  const a = await cifrar(new Uint8Array([1, 2, 3]), SENHA, TESTE);
  const b = await cifrar(new Uint8Array([1, 2, 3]), SENHA, TESTE);
  assert.notDeepEqual([...a.subarray(13, 41)], [...b.subarray(13, 41)]);
});

test('arquivo cortado pela metade: arquivo-invalido (o tamanho declarado não bate), sem rodar o PBKDF2', async () => {
  const env = await cifrar(aleatorios(4096), SENHA, TESTE);
  const sub = espiao();
  await assert.rejects(decifrar(env.slice(0, Math.floor(env.length / 2)), SENHA, { ...ABRIR, subtle: sub }), /^Error: arquivo-invalido$/);
  assert.equal(sub.n.deriveKey, 0);
});

test('senha errada: senha-errada', async () => {
  const env = await cifrar(aleatorios(4096), SENHA, TESTE);
  await assert.rejects(decifrar(env, 'gato-cachorro-cavalo-zebra', ABRIR), /^Error: senha-errada$/);
  await assert.rejects(decifrar(env, '', ABRIR), /^Error: senha-errada$/);
});

test('versão 2: formato-novo, sem rodar o PBKDF2; versão 0: arquivo-invalido', async () => {
  const env = await cifrar(aleatorios(64), SENHA, TESTE);
  const v2 = env.slice(); v2[4] = 2;
  const sub = espiao();
  await assert.rejects(decifrar(v2, SENHA, { ...ABRIR, subtle: sub }), /^Error: formato-novo$/);
  assert.equal(sub.n.importKey, 0);
  const v0 = env.slice(); v0[4] = 0;
  await assert.rejects(decifrar(v0, SENHA, ABRIR), /^Error: arquivo-invalido$/);
});

test('voltas = 4.000.000.000 ou abaixo do mínimo: arquivo-invalido sem rodar o PBKDF2', async () => {
  const env = await cifrar(aleatorios(64), SENHA, TESTE);
  const muitas = env.slice(); poe32(muitas, 5, 4000000000);
  const sub = espiao();
  await assert.rejects(decifrar(muitas, SENHA, { ...ABRIR, subtle: sub }), /^Error: arquivo-invalido$/);
  // sem a liberação do teste, 1.000 voltas ficam abaixo das 100 mil do app
  await assert.rejects(decifrar(env, SENHA, { subtle: sub }), /^Error: arquivo-invalido$/);
  assert.equal(sub.n.importKey, 0);
  assert.equal(sub.n.deriveKey, 0);
});

test('um byte do cabeçalho trocado (sal, iv ou voltas) ou do texto cifrado: falha', async () => {
  const env = await cifrar(aleatorios(256), SENHA, TESTE);
  for (const pos of [13, 28, 29, 40, 41, env.length - 1]) {
    const x = env.slice(); x[pos] ^= 0x01;
    await assert.rejects(decifrar(x, SENHA, ABRIR), /^Error: senha-errada$/, 'byte ' + pos);
  }
  const voltas = env.slice(); poe32(voltas, 5, 1001); // dentro da faixa: chave diferente, autenticação falha
  await assert.rejects(decifrar(voltas, SENHA, ABRIR), /^Error: senha-errada$/);
  const tam = env.slice(); poe32(tam, 9, be32(env, 9) + 1);
  await assert.rejects(decifrar(tam, SENHA, ABRIR), /^Error: arquivo-invalido$/);
});

test('assinatura errada, arquivo curto ou que não é bytes: arquivo-invalido; pareceArquivoIlha só pela assinatura', async () => {
  const env = await cifrar(aleatorios(64), SENHA, TESTE);
  const outro = env.slice(); outro[0] = 0x50;
  await assert.rejects(decifrar(outro, SENHA, ABRIR), /^Error: arquivo-invalido$/);
  await assert.rejects(decifrar(env.slice(0, 50), SENHA, ABRIR), /^Error: arquivo-invalido$/);
  await assert.rejects(decifrar('ILHA', SENHA, ABRIR), /^Error: arquivo-invalido$/);
  assert.equal(pareceArquivoIlha(outro), false);
  assert.equal(pareceArquivoIlha(new Uint8Array([0x49, 0x4c])), false);
});

test('acima de 60 MB: arquivo-grande antes de cifrar ou de decifrar', async () => {
  assert.equal(TETO_ARQUIVO, 60 * 1024 * 1024);
  const sub = espiao();
  const grande = new Uint8Array(TETO_ARQUIVO - 56); // 41 + 16 de cabeçalho e marca: passa 1 byte do teto
  await assert.rejects(cifrar(grande, SENHA, { ...TESTE, subtle: sub }), /^Error: arquivo-grande$/);
  const env61 = new Uint8Array(61 * 1024 * 1024); env61.set([0x49, 0x4c, 0x48, 0x41, 1]);
  await assert.rejects(decifrar(env61, SENHA, { ...ABRIR, subtle: sub }), /^Error: arquivo-grande$/);
  assert.equal(sub.n.importKey, 0);
});

test('cifrar recusa senha vazia, voltas fora da faixa e aparelho sem crypto.subtle', async () => {
  await assert.rejects(cifrar(new Uint8Array(1), '  - ', TESTE), /^Error: senha-invalida$/);
  await assert.rejects(cifrar(new Uint8Array(1), SENHA, { iter: 0 }), /^Error: voltas-invalidas$/);
  await assert.rejects(cifrar(new Uint8Array(1), SENHA, { iter: 2000001 }), /^Error: voltas-invalidas$/);
  await assert.rejects(cifrar(new Uint8Array(1), SENHA, { ...TESTE, subtle: null }), /^Error: sem-cripto$/);
});
