// Arquivo .ilha: o perfil cifrado que vai à família (ou a cópia de segurança). Cabeçalho de 41 bytes, todo ele
// autenticado como additionalData do AES-256-GCM:
//   0..3 'ILHA' | 4 versão (1) | 5..8 voltas do PBKDF2 (big-endian) | 9..12 tamanho do texto cifrado (big-endian)
//   13..28 sal | 29..40 iv
// O tamanho vai no cabeçalho porque o AES-GCM dá o mesmo erro para arquivo cortado e para senha errada (medido).
// Tudo o que se confere sem a senha (assinatura, versão, voltas, tamanho, teto) vem antes do PBKDF2.
import { normalizarSenha } from './palavras.js';

export const VERSAO_ARQUIVO = 1;
export const VOLTAS_ARQUIVO = 600000;
export const VOLTAS_MINIMAS = 100000;
export const VOLTAS_MAXIMAS = 2000000;
export const TAMANHO_CABECALHO = 41;
export const TETO_ARQUIVO = 60 * 1024 * 1024;
const ASSINATURA = [0x49, 0x4c, 0x48, 0x41]; // ILHA
const MARCA = 16; // a marca de autenticação do AES-GCM (128 bits)

const subtleDoAparelho = () => (globalThis.crypto && globalThis.crypto.subtle) || null;
function sortear(n) { const b = new Uint8Array(n); globalThis.crypto.getRandomValues(b); return b; }

function paraBytes(x) {
  if (x instanceof Uint8Array) return x;
  if (x instanceof ArrayBuffer) return new Uint8Array(x);
  if (ArrayBuffer.isView(x)) return new Uint8Array(x.buffer, x.byteOffset, x.byteLength);
  return null;
}

// Só pela assinatura: o seletor de arquivo não filtra por extensão (o iPad deixaria o .ilha cinza).
export function pareceArquivoIlha(bytes) {
  const b = paraBytes(bytes);
  return !!b && b.length >= 4 && ASSINATURA.every((x, i) => b[i] === x);
}

async function chave(subtle, senha, sal, voltas, usos) {
  const base = await subtle.importKey('raw', new TextEncoder().encode(senha), 'PBKDF2', false, ['deriveKey']);
  return subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt: sal, iterations: voltas }, base,
    { name: 'AES-GCM', length: 256 }, false, usos);
}

export async function cifrar(bytes, senha, { iter = VOLTAS_ARQUIVO, subtle = subtleDoAparelho() } = {}) {
  const claro = paraBytes(bytes);
  if (!claro) throw new Error('dados-invalidos');
  if (!Number.isInteger(iter) || iter < 1 || iter > VOLTAS_MAXIMAS) throw new Error('voltas-invalidas');
  const s = normalizarSenha(senha);
  if (!s) throw new Error('senha-invalida');
  if (TAMANHO_CABECALHO + claro.length + MARCA > TETO_ARQUIVO) throw new Error('arquivo-grande');
  if (!subtle) throw new Error('sem-cripto');
  const sal = sortear(16);
  const iv = sortear(12);
  const cab = new Uint8Array(TAMANHO_CABECALHO);
  const dv = new DataView(cab.buffer);
  cab.set(ASSINATURA, 0);
  cab[4] = VERSAO_ARQUIVO;
  dv.setUint32(5, iter);
  dv.setUint32(9, claro.length + MARCA);
  cab.set(sal, 13);
  cab.set(iv, 29);
  const k = await chave(subtle, s, sal, iter, ['encrypt']);
  const cifrado = new Uint8Array(await subtle.encrypt({ name: 'AES-GCM', iv, additionalData: cab, tagLength: 128 }, k, claro));
  if (cifrado.length !== claro.length + MARCA) throw new Error('cifra-falhou');
  const saida = new Uint8Array(TAMANHO_CABECALHO + cifrado.length);
  saida.set(cab, 0);
  saida.set(cifrado, TAMANHO_CABECALHO);
  return saida;
}

// minimo: só os testes baixam (por parâmetro); o app abre arquivo de 100 mil a 2 milhões de voltas.
export async function decifrar(envelope, senha, { minimo = VOLTAS_MINIMAS, subtle = subtleDoAparelho() } = {}) {
  const b = paraBytes(envelope);
  if (!b) throw new Error('arquivo-invalido');
  if (b.length > TETO_ARQUIVO) throw new Error('arquivo-grande');
  if (!pareceArquivoIlha(b) || b.length < 5) throw new Error('arquivo-invalido');
  if (b[4] > VERSAO_ARQUIVO) throw new Error('formato-novo');
  if (b[4] < 1 || b.length < TAMANHO_CABECALHO + MARCA) throw new Error('arquivo-invalido');
  const dv = new DataView(b.buffer, b.byteOffset, TAMANHO_CABECALHO);
  const voltas = dv.getUint32(5);
  const tamanho = dv.getUint32(9);
  if (voltas < Math.max(1, minimo) || voltas > VOLTAS_MAXIMAS) throw new Error('arquivo-invalido');
  if (tamanho < MARCA || TAMANHO_CABECALHO + tamanho !== b.length) throw new Error('arquivo-invalido');
  const s = normalizarSenha(senha);
  if (!s) throw new Error('senha-errada');
  if (!subtle) throw new Error('sem-cripto');
  const cab = b.slice(0, TAMANHO_CABECALHO);
  const k = await chave(subtle, s, cab.slice(13, 29), voltas, ['decrypt']);
  try {
    return new Uint8Array(await subtle.decrypt({ name: 'AES-GCM', iv: cab.slice(29, 41), additionalData: cab, tagLength: 128 }, k, b.subarray(TAMANHO_CABECALHO)));
  } catch (e) {
    throw new Error('senha-errada');
  }
}
