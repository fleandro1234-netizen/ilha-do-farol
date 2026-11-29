// Perfis: um por criança. A profissional edita o rascunho; a criança vê o publicado; cada publicação guarda
// uma versão (até 30). Configuração e estado de uso ficam separados: publicar não zera saldo nem rotina.
import { LIMITES, perfilPadrao, sanearPerfil } from './esquema.js';
import { novoId } from './sanear.js';
import { ferramenta, idsRegistrados } from '../ferramentas/indice.js';
import { naFila } from './fila.js';

const chaveVersao = (id, n) => `${id}:${String(n).padStart(4, '0')}`;
const copiar = v => structuredClone(v);
// o que lê e regrava o registro do perfil passa pela fila dele: duas edições ao mesmo tempo ficam as duas
const doPerfil = (loja, id, fn) => naFila(loja, 'perfil:' + id, fn);

export async function lerPerfil(loja, id) { return loja.ler('perfis', id); }

export async function listarPerfis(loja) {
  return (await loja.listar('perfis')).map(([id, r]) => ({
    id, apelido: (r.publicado || r.rascunho).apelido, personagem: (r.publicado || r.rascunho).personagem,
    publicado: !!r.publicado, ultimaVersao: r.ultimaVersao, criadoEm: r.criadoEm,
  })).sort((a, b) => a.apelido.localeCompare(b.apelido, 'pt-BR'));
}

export async function criarPerfil(loja, { apelido, personagem, partida = 'vazio' }, { agora = Date.now() } = {}) {
  const id = novoId('p');
  const rascunho = perfilPadrao({ apelido, personagem, partida });
  await loja.gravar('perfis', id, { id, rascunho, publicado: null, ultimaVersao: 0, criadoEm: agora });
  return id;
}

// Troca toda referência a mídia que não é de dono 'aparelho' por null (a cópia não leva foto do perfil de origem).
function soMidiaDoAparelho(valor, donos) {
  if (typeof valor === 'string') {
    const m = valor.match(/^midia:(.+)$/);
    return m && donos.get(m[1]) !== 'aparelho' ? null : valor;
  }
  if (Array.isArray(valor)) return valor.map(v => soMidiaDoAparelho(v, donos));
  if (valor && typeof valor === 'object') {
    const o = {};
    for (const [k, v] of Object.entries(valor)) o[k] = soMidiaDoAparelho(v, donos);
    return o;
  }
  return valor;
}

export async function duplicarPerfil(loja, id, apelido, { agora = Date.now() } = {}) {
  const origem = await lerPerfil(loja, id);
  if (!origem) throw new Error('perfil-inexistente');
  const donos = new Map((await loja.listar('midia')).map(([mid, m]) => [mid, m.dono]));
  const rascunho = sanearPerfil({ ...soMidiaDoAparelho(copiar(origem.rascunho), donos), apelido });
  const novo = novoId('p');
  await loja.gravar('perfis', novo, { id: novo, rascunho, publicado: null, ultimaVersao: 0, criadoEm: agora });
  return novo;
}

// fn recebe uma cópia do rascunho e pode mudá-la ou devolver outra. Grava até 300 ms depois.
export function editarRascunho(loja, id, fn) {
  return doPerfil(loja, id, async () => {
    const reg = await lerPerfil(loja, id);
    if (!reg) throw new Error('perfil-inexistente');
    const copia = copiar(reg.rascunho);
    const devolvido = fn(copia);
    const rascunho = sanearPerfil(devolvido && typeof devolvido === 'object' ? devolvido : copia);
    loja.gravarDepois('perfis', id, { ...reg, rascunho });
    return rascunho;
  });
}

function cartoesDoComunicar(perfil) {
  const c = perfil.comunicar;
  if (c.abre === 'rapido') return c.cartoesRapidos;
  const f = ferramenta(c.abre);
  return f && f.cartoesDoComunicar ? f.cartoesDoComunicar(perfil.cfg[c.abre]) || [] : [];
}

export function validarParaPublicar(perfil) {
  const p = sanearPerfil(perfil);
  const problemas = [];
  if (!p.ferramentas.ligadas.length) problemas.push('sem-ferramenta');
  if (p.comunicar.ligado) {
    if (p.comunicar.abre !== 'rapido' && !p.ferramentas.ligadas.includes(p.comunicar.abre)) problemas.push('comunicar-ferramenta-desligada');
    const cartoes = cartoesDoComunicar(p).filter(c => c.texto.trim());
    const tem = tipos => cartoes.some(c => tipos.includes(c.tipo));
    if (!tem(['recusa'])) problemas.push('comunicar-sem-recusa');
    if (!tem(['pausa', 'ajuda'])) problemas.push('comunicar-sem-pausa-ou-ajuda');
    if (!tem(['necessidade'])) problemas.push('comunicar-sem-necessidade');
  }
  for (const id of p.ferramentas.ligadas) {
    for (const codigo of ferramenta(id).problemas(p.cfg[id]) || []) problemas.push(codigo);
  }
  return problemas;
}

const PARTES = [['perfil', p => [p.apelido, p.personagem, p.janelaAdultoMin]], ['ferramentas', p => p.ferramentas],
  ['comunicar', p => p.comunicar], ['aparencia', p => p.aparencia], ['voz', p => p.voz], ['familia', p => p.familia]];

export function partesMudadas(a, b) {
  const igual = (x, y) => JSON.stringify(x) === JSON.stringify(y);
  if (!a) return [...PARTES.map(([n]) => n), ...idsRegistrados()];
  const saida = PARTES.filter(([, f]) => !igual(f(a), f(b))).map(([n]) => n);
  for (const id of idsRegistrados()) if (!igual(a.cfg && a.cfg[id], b.cfg && b.cfg[id])) saida.push(id);
  return saida;
}

export async function listarVersoes(loja, id) {
  return (await loja.listar('versoes', id + ':')).map(([, v]) => v).sort((x, y) => x.n - y.n);
}

export function publicar(loja, id, opcoes = {}) { return doPerfil(loja, id, () => publicarJa(loja, id, opcoes)); }
async function publicarJa(loja, id, { papel = 'profissional', resumo = '', agora = Date.now() } = {}) {
  const reg = await lerPerfil(loja, id);
  if (!reg) throw new Error('perfil-inexistente');
  const perfil = sanearPerfil(reg.rascunho);
  const problemas = validarParaPublicar(perfil);
  if (problemas.length) { const e = new Error('nao-publica'); e.problemas = problemas; throw e; }
  const n = (reg.ultimaVersao || 0) + 1;
  const partes = partesMudadas(reg.publicado, perfil);
  const versoes = await listarVersoes(loja, id);
  const sobram = versoes.length + 1 - LIMITES.versoes;
  const ops = [
    { tipo: 'put', colecao: 'perfis', chave: id, valor: { ...reg, rascunho: perfil, publicado: copiar(perfil), ultimaVersao: n, publicadoEm: agora } },
    { tipo: 'put', colecao: 'versoes', chave: chaveVersao(id, n), valor: { n, perfil: copiar(perfil), papel, resumo: String(resumo).slice(0, LIMITES.notaAdulto), quando: agora, partes } },
  ];
  for (const v of versoes.slice(0, Math.max(0, sobram))) ops.push({ tipo: 'del', colecao: 'versoes', chave: chaveVersao(id, v.n) });
  await loja.lote(ops);
  return n;
}

export function restaurarVersao(loja, id, n) { return doPerfil(loja, id, () => restaurarJa(loja, id, n)); }
async function restaurarJa(loja, id, n) {
  const v = await loja.ler('versoes', chaveVersao(id, n));
  if (!v) throw new Error('versao-inexistente');
  const reg = await lerPerfil(loja, id);
  const rascunho = sanearPerfil(v.perfil);
  await loja.gravar('perfis', id, { ...reg, rascunho });
  return rascunho;
}

export function apagarPerfil(loja, id) { return doPerfil(loja, id, () => apagarJa(loja, id)); }
async function apagarJa(loja, id) {
  const ops = [{ tipo: 'del', colecao: 'perfis', chave: id }];
  for (const [k] of await loja.listar('versoes', id + ':')) ops.push({ tipo: 'del', colecao: 'versoes', chave: k });
  for (const [k] of await loja.listar('estado', id + ':')) ops.push({ tipo: 'del', colecao: 'estado', chave: k });
  for (const [k, m] of await loja.listar('midia')) if (m.dono === id) ops.push({ tipo: 'del', colecao: 'midia', chave: k });
  await loja.lote(ops);
}
