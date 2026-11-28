// Mídia (fotos e, na Etapa 5, gravações): cada uma tem dono, um perfil ou 'aparelho' ("pode usar em todos").
// Um perfil nunca lê a mídia de outro (trava 9). O tipo sai dos bytes, nunca do nome do arquivo.
import { novoId } from './sanear.js';

const TIPOS = ['jpeg', 'png', 'webp', 'wav'];
const iguais = (b, inicio, seq) => seq.every((x, i) => b[inicio + i] === x);

export function tipoPelosBytes(bytes) {
  const b = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes || []);
  if (b.length >= 3 && iguais(b, 0, [0xFF, 0xD8, 0xFF])) return 'jpeg';
  if (b.length >= 8 && iguais(b, 0, [0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A])) return 'png';
  if (b.length >= 12 && iguais(b, 0, [0x52, 0x49, 0x46, 0x46]) && iguais(b, 8, [0x57, 0x45, 0x42, 0x50])) return 'webp';
  return null;
}

const semEspaco = e => e && (e.name === 'QuotaExceededError' || /quota/i.test(String(e.message)));

export async function guardarMidia(loja, { dono, tipo, blob, origem = 'adulto', licenca = '', identifica = false }) {
  if (typeof dono !== 'string' || !dono) throw new Error('dono-invalido');
  if (dono === 'aparelho' && identifica) throw new Error('foto-identifica');
  if (!TIPOS.includes(tipo)) throw new Error('tipo-invalido');
  const id = novoId('m');
  const registro = { id, dono, tipo, blob, origem: String(origem).slice(0, 60), licenca: String(licenca).slice(0, 120), identifica: !!identifica, criadoEm: Date.now() };
  try {
    await loja.gravar('midia', id, registro);
  } catch (e) {
    if (semEspaco(e)) throw new Error('sem-espaco');
    throw e;
  }
  return id;
}

export async function lerMidia(loja, id, perfilId) {
  const m = await loja.ler('midia', id);
  if (!m || (m.dono !== perfilId && m.dono !== 'aparelho')) return null;
  return m.blob || null;
}

export function referenciasDoPerfil(perfil) {
  const achadas = new Set();
  const andar = v => {
    if (typeof v === 'string') { const m = v.match(/^midia:([A-Za-z0-9_-]+)$/); if (m) achadas.add(m[1]); }
    else if (Array.isArray(v)) v.forEach(andar);
    else if (v && typeof v === 'object') Object.values(v).forEach(andar);
  };
  andar(perfil);
  return achadas;
}

// Apaga só a mídia que nenhum rascunho, publicado ou versão de nenhum perfil usa. Devolve quantas saíram.
export async function limparMidiasSemUso(loja) {
  const usadas = new Set();
  const juntar = p => { if (p) for (const id of referenciasDoPerfil(p)) usadas.add(id); };
  for (const [, r] of await loja.listar('perfis')) { juntar(r.rascunho); juntar(r.publicado); }
  for (const [, v] of await loja.listar('versoes')) juntar(v.perfil);
  const ops = (await loja.listar('midia')).filter(([id]) => !usadas.has(id)).map(([id]) => ({ tipo: 'del', colecao: 'midia', chave: id }));
  if (ops.length) await loja.lote(ops);
  return ops.length;
}
