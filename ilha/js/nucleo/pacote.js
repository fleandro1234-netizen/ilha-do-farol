// Pacote do perfil (o que vai dentro do arquivo .ilha) e as três entradas que o usam: a família recebe um perfil,
// a profissional faz e restaura a cópia de segurança, e o adulto que esqueceu o PIN prova quem é com o arquivo.
// Conteúdo em claro: [4 bytes big-endian com o tamanho do JSON] [JSON em UTF-8] [bytes das mídias, na ordem do JSON].
// Tudo o que chega passa pelo sanearPerfil; toda mídia ganha id novo; nada é gravado antes de tudo ser conferido.
import { cifrar, decifrar } from './cifra.js';
import { sanearPerfil } from './esquema.js';
import { novoId } from './sanear.js';
import { tipoPelosBytes, referenciasDoPerfil, limparMidiasSemUso } from './midia.js';
import { reconciliarVozDaFamilia, referenciasDaFamilia } from './voz-familia.js';
import { reconciliarTudo } from './estado.js';
import { trocarPinPorArquivo } from './pin.js';
import { naFila } from './fila.js';
import { LIMITES } from './esquema.js';
import { modelosParaCopia, juntarModelos, modelosRecebidos } from './modelos.js';

// 2 desde a 2.3.0 (Histórias, Passo a Passo, Escolhas e os modelos na cópia): a 2.2.0 recusa o arquivo novo com
// "atualize a Ilha" em vez de zerar sem aviso o que ela não conhece. Arquivo de formato 1 abre igual.
export const FORMATO_PACOTE = 2;
const TIPOS = ['perfil', 'copia'];
const MIME = { jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', wav: 'audio/wav' };
const ID = /^[A-Za-z0-9_-]{1,40}$/;
const RESERVADOS = new Set(['__proto__', 'constructor', 'prototype', 'toString', 'valueOf', 'hasOwnProperty']);
const idValido = v => typeof v === 'string' && ID.test(v) && !RESERVADOS.has(v);
const chaveVersao = (id, n) => `${id}:${String(n).padStart(4, '0')}`;
const invalido = () => new Error('arquivo-invalido');

/* ---------- Selo da cópia ---------- */
// A cópia de segurança leva o selo do aparelho que a fez. O "Esqueci o PIN" da profissional só aceita cópia com um selo
// deste aparelho: o formato é público e a senha é de quem cria o arquivo, então o tipo 'copia' sozinho não prova nada.
// Restaurar (que já pede o PIN da profissional) traz o selo da cópia, para ela usar a cópia antiga no aparelho novo.
const SELO = /^[0-9a-f]{32}$/;
const MAXIMO_DE_SELOS = 10;
async function selosDoAparelho(loja) {
  const s = await loja.ler('aparelho', 'selosCopia');
  return Array.isArray(s) ? s.filter(x => typeof x === 'string' && SELO.test(x)) : [];
}
async function seloDoAparelho(loja) {
  const lista = await selosDoAparelho(loja);
  if (lista.length) return lista[0];
  const novo = [...globalThis.crypto.getRandomValues(new Uint8Array(16))].map(b => b.toString(16).padStart(2, '0')).join('');
  await loja.gravar('aparelho', 'selosCopia', [novo]);
  return novo;
}
async function adotarSelos(loja, selos) {
  const lista = await selosDoAparelho(loja);
  const juntos = [...new Set([...lista, ...selos.filter(x => SELO.test(x))])].slice(0, MAXIMO_DE_SELOS);
  if (juntos.length !== lista.length) await loja.gravar('aparelho', 'selosCopia', juntos);
}
// O teto do arquivo vale para quem exporta com outra frase: é ela quem precisa tirar fotos do perfil.
const grandeParaQuemExporta = e => (e && e.message === 'arquivo-grande' ? new Error('perfil-grande') : e);

async function bytesDe(blob) {
  if (blob instanceof Uint8Array) return blob;
  if (blob instanceof ArrayBuffer) return new Uint8Array(blob);
  if (ArrayBuffer.isView(blob)) return new Uint8Array(blob.buffer, blob.byteOffset, blob.byteLength);
  if (blob && typeof blob.arrayBuffer === 'function') return new Uint8Array(await blob.arrayBuffer());
  return null;
}

function bateComTipo(bytes, tipo) {
  if (tipo === 'wav') {
    const t = s => [...s].map(c => c.charCodeAt(0));
    return bytes.length >= 12 && t('RIFF').every((x, i) => bytes[i] === x) && t('WAVE').every((x, i) => bytes[8 + i] === x);
  }
  return tipoPelosBytes(bytes) === tipo;
}

/* ---------- Envelope em claro ---------- */
export function empacotar(conteudo, midias = []) {
  const descr = midias.map(({ bytes, ...m }) => ({ ...m, tamanho: bytes.length }));
  const json = new TextEncoder().encode(JSON.stringify({ ...conteudo, midias: descr }));
  const total = 4 + json.length + midias.reduce((s, m) => s + m.bytes.length, 0);
  const saida = new Uint8Array(total);
  new DataView(saida.buffer).setUint32(0, json.length);
  saida.set(json, 4);
  let pos = 4 + json.length;
  for (const m of midias) { saida.set(m.bytes, pos); pos += m.bytes.length; }
  return saida;
}

export function desempacotar(claro) {
  if (!(claro instanceof Uint8Array) || claro.length < 4) throw invalido();
  const n = new DataView(claro.buffer, claro.byteOffset, 4).getUint32(0);
  if (n < 2 || 4 + n > claro.length) throw invalido();
  let conteudo;
  try { conteudo = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(claro.subarray(4, 4 + n))); } catch (e) { throw invalido(); }
  if (!conteudo || typeof conteudo !== 'object' || Array.isArray(conteudo)) throw invalido();
  if (!Number.isInteger(conteudo.formato) || conteudo.formato < 1) throw invalido();
  if (conteudo.formato > FORMATO_PACOTE) throw new Error('formato-novo');
  if (!TIPOS.includes(conteudo.tipo) || !idValido(conteudo.perfilId) || !Array.isArray(conteudo.midias)) throw invalido();
  let pos = 4 + n;
  const vistos = new Set();
  const midias = conteudo.midias.map(m => {
    if (!m || !idValido(m.id) || vistos.has(m.id) || !MIME[m.tipo] || !Number.isInteger(m.tamanho) || m.tamanho < 1) throw invalido();
    vistos.add(m.id);
    if (pos + m.tamanho > claro.length) throw invalido();
    const bytes = claro.slice(pos, pos + m.tamanho);
    pos += m.tamanho;
    if (!bateComTipo(bytes, m.tipo)) throw invalido();
    return { id: m.id, tipo: m.tipo, bytes, origem: String(m.origem || '').slice(0, 60), licenca: String(m.licenca || '').slice(0, 120), identifica: m.identifica === true, doAparelho: m.doAparelho === true };
  });
  if (pos !== claro.length) throw invalido();
  return { conteudo, midias };
}

/* ---------- Exportar ---------- */
function nomeDoArquivo(apelido) {
  const limpo = String(apelido || '').replace(/[\u0000-\u001f\u007f/\\:*?"<>|‎‏‪-‮⁦-⁩]/g, '').trim();
  return (limpo || 'perfil') + '.ilha';
}

async function midiasDe(loja, perfis) {
  const ids = new Set();
  for (const p of perfis) if (p) for (const id of referenciasDoPerfil(p)) ids.add(id);
  const saida = [];
  for (const id of ids) {
    const m = await loja.ler('midia', id);
    if (!m) continue;
    const bytes = await bytesDe(m.blob);
    if (!bytes || !bytes.length) continue;
    saida.push({ id, tipo: m.tipo, origem: m.origem || '', licenca: m.licenca || '', identifica: !!m.identifica, doAparelho: m.dono === 'aparelho', bytes });
  }
  return saida;
}

const arquivo = (bytes, nome) => new File([bytes], nome, { type: 'application/octet-stream' });

// Para a família: só o publicado (com as permissões da família dentro) e só as mídias que ele usa.
export async function exportarPerfil(loja, perfilId, senha, opcoes = {}) {
  const reg = await loja.ler('perfis', perfilId);
  if (!reg) throw new Error('perfil-inexistente');
  if (!reg.publicado) throw new Error('perfil-nao-publicado');
  const perfil = sanearPerfil(reg.publicado);
  const claro = empacotar({ formato: FORMATO_PACOTE, tipo: 'perfil', perfilId, versao: reg.ultimaVersao || 1, perfil }, await midiasDe(loja, [perfil]));
  try { return arquivo(await cifrar(claro, senha, opcoes), nomeDoArquivo(perfil.apelido)); } catch (e) { throw grandeParaQuemExporta(e); }
}

// Cópia de segurança da profissional: um arquivo por perfil, com rascunho, publicado e versões. O perfil que passa do
// teto fica fora (opcoes.aoFicarFora recebe o apelido) e os outros saem.
export async function exportarTudo(loja, senha, opcoes = {}) {
  const saida = [];
  const selo = await seloDoAparelho(loja);
  // os modelos do aparelho vão em cada arquivo: qualquer um deles restaura os modelos
  const modelos = await modelosParaCopia(loja);
  for (const [perfilId, reg] of await loja.listar('perfis')) {
    const versoes = (await loja.listar('versoes', perfilId + ':')).map(([, v]) => v);
    const conteudo = { formato: FORMATO_PACOTE, tipo: 'copia', perfilId, selo, ultimaVersao: reg.ultimaVersao || 0, criadoEm: reg.criadoEm || 0,
      rascunho: reg.rascunho, publicado: reg.publicado || null, versoes, modelos };
    const midias = await midiasDe(loja, [reg.rascunho, reg.publicado, ...versoes.map(v => v.perfil)]);
    const apelido = reg.rascunho && reg.rascunho.apelido;
    try {
      saida.push(arquivo(await cifrar(empacotar(conteudo, midias), senha, opcoes), nomeDoArquivo(apelido)));
    } catch (e) {
      if (grandeParaQuemExporta(e).message !== 'perfil-grande') throw e;
      if (typeof opcoes.aoFicarFora === 'function') opcoes.aoFicarFora(apelido || '');
    }
  }
  return saida;
}

/* ---------- Importar ---------- */
function trocarRefs(valor, mapa) {
  if (typeof valor === 'string') {
    const m = valor.match(/^midia:(.+)$/);
    return m ? (mapa.has(m[1]) ? 'midia:' + mapa.get(m[1]) : null) : valor;
  }
  if (Array.isArray(valor)) return valor.map(v => trocarRefs(v, mapa));
  if (valor && typeof valor === 'object') {
    const o = {};
    for (const [k, v] of Object.entries(valor)) o[k] = trocarRefs(v, mapa);
    return o;
  }
  return valor;
}

function sanearVersoes(lista, mapa) {
  if (!Array.isArray(lista)) return [];
  const vistos = new Set();
  return lista.filter(v => v && Number.isInteger(v.n) && v.n >= 1 && v.n <= 1e6 && !vistos.has(v.n) && vistos.add(v.n))
    .sort((a, b) => a.n - b.n).slice(-LIMITES.versoes)
    .map(v => ({ n: v.n, perfil: sanearPerfil(trocarRefs(v.perfil, mapa)), papel: v.papel === 'responsavel' ? 'responsavel' : 'profissional',
      resumo: String(v.resumo || '').slice(0, LIMITES.notaAdulto), quando: Number.isFinite(v.quando) ? v.quando : 0,
      partes: Array.isArray(v.partes) ? v.partes.filter(x => typeof x === 'string').slice(0, 40).map(x => x.slice(0, 40)) : [] }));
}

// Lê e confere tudo, sem gravar: devolve as operações do lote.
async function prepararImportacao(loja, bytes, senha, opcoes) {
  const { conteudo, midias } = desempacotar(await decifrar(bytes, senha, opcoes));
  // pelo "Arquivo novo" da família só entra o arquivo de perfil, nunca a cópia de segurança da profissional
  if (opcoes.soPerfil && conteudo.tipo !== 'perfil') throw new Error('arquivo-de-copia');
  const perfilId = conteudo.perfilId;
  const agora = opcoes.agora || Date.now();
  const mapa = new Map(midias.map(m => [m.id, novoId('m')]));
  const ops = midias.map(m => ({ tipo: 'put', colecao: 'midia', chave: mapa.get(m.id), valor: {
    id: mapa.get(m.id), dono: conteudo.tipo === 'copia' && m.doAparelho && !m.identifica ? 'aparelho' : perfilId, tipo: m.tipo,
    blob: new Blob([m.bytes], { type: MIME[m.tipo] }), origem: m.origem, licenca: m.licenca, identifica: m.identifica, criadoEm: agora } }));
  const existente = await loja.ler('perfis', perfilId);
  const versaoAntes = existente ? existente.ultimaVersao || 0 : null;
  let versao;
  let voltou = false;
  let apelido = '';
  if (conteudo.tipo === 'perfil') {
    const perfil = sanearPerfil(trocarRefs(conteudo.perfil, mapa));
    versao = Number.isInteger(conteudo.versao) && conteudo.versao >= 1 ? conteudo.versao : 1;
    apelido = perfil.apelido;
    // arquivo mais antigo que o do aparelho (um arquivo velho aberto de novo): só com o sim do adulto
    if (existente && versao < versaoAntes) {
      const ok = typeof opcoes.confirmarAntigo === 'function' && await opcoes.confirmarAntigo({ versaoArquivo: versao, versaoAparelho: versaoAntes });
      if (!ok) throw new Error('arquivo-antigo');
      voltou = true;
    }
    ops.push({ tipo: 'put', colecao: 'perfis', chave: perfilId, valor: {
      id: perfilId, rascunho: perfil, publicado: structuredClone(perfil), ultimaVersao: versao, publicadoEm: agora,
      criadoEm: existente ? existente.criadoEm : agora } });
  } else {
    const rascunho = sanearPerfil(trocarRefs(conteudo.rascunho, mapa));
    const publicado = conteudo.publicado ? sanearPerfil(trocarRefs(conteudo.publicado, mapa)) : null;
    const versoes = sanearVersoes(conteudo.versoes, mapa);
    versao = Math.max(Number.isInteger(conteudo.ultimaVersao) ? conteudo.ultimaVersao : 0, ...versoes.map(v => v.n), 0);
    apelido = rascunho.apelido;
    ops.push({ tipo: 'put', colecao: 'perfis', chave: perfilId, valor: {
      id: perfilId, rascunho, publicado, ultimaVersao: versao, criadoEm: Number.isFinite(conteudo.criadoEm) ? conteudo.criadoEm : agora } });
    for (const [k] of await loja.listar('versoes', perfilId + ':')) ops.push({ tipo: 'del', colecao: 'versoes', chave: k });
    for (const v of versoes) ops.push({ tipo: 'put', colecao: 'versoes', chave: chaveVersao(perfilId, v.n), valor: v });
  }
  const selo = conteudo.tipo === 'copia' && typeof conteudo.selo === 'string' && SELO.test(conteudo.selo) ? conteudo.selo : null;
  const modelos = conteudo.tipo === 'copia' ? modelosRecebidos(conteudo.modelos) : null;
  return { perfilId, versao, versaoAntes, voltou, apelido, selo, modelos, atualizado: !!existente, tipo: conteudo.tipo, ops };
}

// Só as mídias DESTE perfil que nada mais usa (as da versão anterior). As de outro dono ficam, usadas ou não.
async function limparMidiasAntigas(loja, perfilId) {
  const usadas = new Set();
  const juntar = p => { if (p) for (const id of referenciasDoPerfil(p)) usadas.add(id); };
  for (const [, r] of await loja.listar('perfis')) { juntar(r.rascunho); juntar(r.publicado); }
  for (const [, v] of await loja.listar('versoes')) juntar(v.perfil);
  // a gravação da família fica fora do perfil e sobrevive ao arquivo novo (Etapa 6, G1)
  for (const id of await referenciasDaFamilia(loja)) usadas.add(id);
  const ops = (await loja.listar('midia')).filter(([id, m]) => m.dono === perfilId && !usadas.has(id))
    .map(([id]) => ({ tipo: 'del', colecao: 'midia', chave: id }));
  if (ops.length) await loja.lote(ops);
}

async function gravarImportacao(loja, prep) {
  await naFila(loja, 'perfil:' + prep.perfilId, () => loja.lote(prep.ops));
  // o estado de uso do aparelho (saldo, rotina, timer) fica; o que o conteúdo novo não comporta é ajustado
  await reconciliarTudo(loja, prep.perfilId);
  // a gravação da família que dizia um texto que mudou (ou de cartão que sumiu) sai antes da limpeza de mídia
  await reconciliarVozDaFamilia(loja, prep.perfilId);
  await limparMidiasAntigas(loja, prep.perfilId);
  return { perfilId: prep.perfilId, versao: prep.versao, voltou: prep.voltou, atualizado: prep.atualizado, tipo: prep.tipo };
}

export async function importarPacote(loja, bytes, senha, opcoes = {}) {
  return gravarImportacao(loja, await prepararImportacao(loja, bytes, senha, opcoes));
}

// Vários arquivos: todos são decifrados e conferidos antes de gravar o primeiro. opcoes.confirmar(resumo) vê o que vai
// trocar (apelido, versão da cópia, versão do aparelho ou null) e decide; com "não", nada é gravado. Cada perfil é
// gravado de uma vez; se um falhar no meio, o erro 'restauracao-pela-metade' leva em restaurados os que entraram.
export async function restaurarTudo(loja, listaDeBytes, senha, opcoes = {}) {
  const preparos = [];
  for (const b of listaDeBytes) preparos.push(await prepararImportacao(loja, b, senha, opcoes));
  const ids = preparos.map(p => p.perfilId);
  if (new Set(ids).size !== ids.length) throw new Error('copia-repetida');
  if (typeof opcoes.confirmar === 'function') {
    const resumo = preparos.map(p => ({ perfilId: p.perfilId, apelido: p.apelido, versaoCopia: p.versao, versaoAparelho: p.versaoAntes }));
    if (!(await opcoes.confirmar(resumo))) return [];
  }
  const saida = [];
  try {
    for (const p of preparos) saida.push(await gravarImportacao(loja, p));
  } catch (e) {
    const x = new Error('restauracao-pela-metade');
    x.restaurados = saida;
    x.causa = e;
    throw x;
  }
  await adotarSelos(loja, preparos.map(p => p.selo).filter(Boolean));
  // os modelos são extra: se a gravação deles falhar (cota cheia), os perfis restaurados valem e a limpeza roda
  try { await juntarModelos(loja, preparos.map(p => p.modelos).filter(Boolean)); } catch (e) { /* melhor esforço */ }
  // a mídia do aparelho vem com id novo a cada restauração: a de antes, sem uso, sai (como depois de publicar)
  await limparMidiasSemUso(loja);
  return saida;
}

/* ---------- Esqueci o PIN ---------- */
// O arquivo do perfil com a senha prova que é o adulto certo, e só vale para um perfil que já existe neste aparelho.
// Devolve a prova com trocar(pin); conferir não grava nada.
export async function conferirArquivoParaPin(loja, bytes, senha, { papel, ...opcoes } = {}) {
  if (!['profissional', 'responsavel'].includes(papel)) throw new Error('papel-invalido');
  const { conteudo } = desempacotar(await decifrar(bytes, senha, opcoes));
  // o PIN da profissional só volta com a cópia de segurança dela: o arquivo da família, e a senha dele, estão com a família
  if (papel === 'profissional' && conteudo.tipo !== 'copia') throw new Error('arquivo-da-familia');
  if (papel === 'profissional' && !(await selosDoAparelho(loja)).includes(conteudo.selo)) throw new Error('copia-de-outro-aparelho');
  if (!(await loja.ler('perfis', conteudo.perfilId))) throw new Error('arquivo-de-outro-perfil');
  return { perfilId: conteudo.perfilId, trocar: (pin, opcoesPin = {}) => trocarPinPorArquivo(loja, papel, pin, opcoesPin) };
}
