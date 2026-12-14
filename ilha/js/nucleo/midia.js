// Mídia (fotos e, na Etapa 5, gravações): cada uma tem dono, um perfil ou 'aparelho' ("pode usar em todos").
// Um perfil nunca lê a mídia de outro (trava 9). O tipo sai dos bytes, nunca do nome do arquivo.
import { novoId } from './sanear.js';
import { naFila } from './fila.js';
import { referenciasDaFamilia } from './voz-familia.js';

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
const cortar40 = t => (typeof t === 'string' ? Array.from(t.trim()).slice(0, 40).join('') : '');
const BYTES_POR_SEGUNDO = 16000 * 2; // gravação do adulto: WAV de 16 kHz, 16 bits, mono, com 44 bytes de cabeçalho

// Etapa 6, G3: gravações que dá para reaproveitar noutro campo do mesmo perfil. Só wav do próprio perfil que o
// rascunho usa: nada solto, nada de outro perfil (nem vindo num modelo), nada que só uma versão antiga guarda.
// Mais novas primeiro.
export async function gravacoesDoPerfil(loja, perfilId, rascunho) {
  const lista = [];
  for (const id of referenciasDoPerfil(rascunho || {})) {
    const m = await loja.ler('midia', id);
    if (!m || m.dono !== perfilId || m.tipo !== 'wav') continue;
    const bytes = m.blob && typeof m.blob.size === 'number' ? m.blob.size : 0;
    lista.push({ id, texto: typeof m.texto === 'string' ? m.texto : '', segundos: Math.round(Math.max(0, bytes - 44) / BYTES_POR_SEGUNDO), criadoEm: m.criadoEm || 0 });
  }
  return lista.sort((a, b) => b.criadoEm - a.criadoEm);
}

// A lista do campo: as gravações que dizem o mesmo texto do item primeiro; as outras depois, na ordem que vieram.
const normal = t => cortar40(String(t || '')).toLocaleLowerCase('pt-BR');
export function ordemParaReusar(gravacoes, texto) {
  const alvo = normal(texto);
  const igual = g => !!alvo && normal(g.texto) === alvo;
  return [...gravacoes.filter(igual), ...gravacoes.filter(g => !igual(g))];
}

// texto (opcional, Etapa 6, G3): o que a gravação diz, até 40 letras; dá nome à gravação na lista de reaproveitar
export async function guardarMidia(loja, { dono, tipo, blob, origem = 'adulto', licenca = '', identifica = false, texto }) {
  if (typeof dono !== 'string' || !dono) throw new Error('dono-invalido');
  if (dono === 'aparelho' && identifica) throw new Error('foto-identifica');
  if (!TIPOS.includes(tipo)) throw new Error('tipo-invalido');
  const id = novoId('m');
  const nome = cortar40(texto);
  const registro = { id, dono, tipo, blob, origem: String(origem).slice(0, 60), licenca: String(licenca).slice(0, 120), identifica: !!identifica, criadoEm: Date.now(),
    ...(nome ? { texto: nome } : {}) };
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

// Quem usa cada mídia: 'rascunho' (o que a profissional edita agora, mais a camada da família) e 'guardada'
// (publicado e versões, que 'Restaurar versão' precisa). Vale para todos os perfis do aparelho.
async function usosDaMidia(loja) {
  const rascunho = new Set(), guardada = new Set();
  const juntar = (p, alvo) => { if (p) for (const id of referenciasDoPerfil(p)) alvo.add(id); };
  for (const [, r] of await loja.listar('perfis')) { juntar(r.rascunho, rascunho); juntar(r.publicado, guardada); }
  for (const [, v] of await loja.listar('versoes')) juntar(v.perfil, guardada);
  // a gravação da família (Etapa 6, G1) está em uso como a do rascunho
  for (const id of await referenciasDaFamilia(loja)) rascunho.add(id);
  return { rascunho, guardada };
}

// Apaga só a mídia que nenhum rascunho, publicado ou versão de nenhum perfil usa. Devolve quantas saíram.
export async function limparMidiasSemUso(loja) {
  const { rascunho, guardada } = await usosDaMidia(loja);
  const ops = (await loja.listar('midia')).filter(([id]) => !rascunho.has(id) && !guardada.has(id)).map(([id]) => ({ tipo: 'del', colecao: 'midia', chave: id }));
  if (ops.length) await loja.lote(ops);
  return ops.length;
}

// Etapa 6, G5: 'Apagar gravação' (e gravar de novo por cima) tira o áudio do aparelho quando ninguém mais o usa.
// Roda na fila do perfil, DEPOIS da edição do rascunho que tirou a referência. Só apaga gravação (wav) do próprio
// perfil. Devolve 'apagada', 'em-uso' (um rascunho ainda usa), 'publicada' (só o publicado ou uma versão usa: sai
// quando a versão sair da lista, porque 'Restaurar versão' precisa dela) ou 'ausente' (não é gravação deste perfil).
export function apagarMidiaSeSemUso(loja, perfilId, midiaId) {
  return naFila(loja, 'perfil:' + perfilId, async () => {
    const m = await loja.ler('midia', midiaId);
    if (!m || m.dono !== perfilId || m.tipo !== 'wav') return 'ausente';
    const { rascunho, guardada } = await usosDaMidia(loja);
    if (rascunho.has(midiaId)) return 'em-uso';
    if (guardada.has(midiaId)) return 'publicada';
    await loja.lote([{ tipo: 'del', colecao: 'midia', chave: midiaId }]);
    return 'apagada';
  });
}
