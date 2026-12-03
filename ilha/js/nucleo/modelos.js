// Modelos do aparelho: cartões (Eu Preciso e Comunicar), itens do catálogo do Meu Tesouro, modelos da Minha Rotina, pranchas da Minha Voz
// estratégias do Como Estou, histórias, sequências do Passo a Passo e quadros do Minhas Escolhas
// guardados uma vez para usar em outro perfil. Ficam na coleção 'aparelho', chave 'modelos'. Quem usa um modelo
// recebe uma cópia com ids novos: o modelo e o perfil de origem não mudam. Foto não vai para o modelo (como no
// duplicar perfil, a foto é do perfil): a figura midia: vira null; símbolo e arte da Ilha ficam.
import { sanear, novoId } from './sanear.js';
import { naFila } from './fila.js';
import { ESQ_CARTAO } from './cartao.js';
import { ESQ_ITEM_CATALOGO } from '../ferramentas/tesouro.js';
import { ESQ_MODELO_ROTINA } from '../ferramentas/rotina.js';
import { ESQ_MODELO_PRANCHA } from '../ferramentas/voz.js';
import { ESQ_MODELO_ESTRATEGIA } from '../ferramentas/comoestou.js';
import { ESQ_MODELO_HISTORIA } from '../ferramentas/historias.js';
import { ESQ_MODELO_SEQUENCIA } from '../ferramentas/passos.js';
import { ESQ_MODELO_QUADRO } from '../ferramentas/escolhas.js';

export const TIPOS_DE_MODELO = {
  cartao: { esquema: ESQ_CARTAO, nome: 'Cartões', nomeDe: v => v.texto },
  itemCatalogo: { esquema: ESQ_ITEM_CATALOGO, nome: 'Itens do catálogo do Meu Tesouro', nomeDe: v => v.texto },
  rotina: { esquema: ESQ_MODELO_ROTINA, nome: 'Modelos da Minha Rotina', nomeDe: v => v.nome },
  prancha: { esquema: ESQ_MODELO_PRANCHA, nome: 'Pranchas da Minha Voz', nomeDe: v => 'Prancha ' + v.grade.linhas + ' x ' + v.grade.colunas },
  estrategia: { esquema: ESQ_MODELO_ESTRATEGIA, nome: 'Estratégias do Como Estou', nomeDe: v => v.texto },
  historia: { esquema: ESQ_MODELO_HISTORIA, nome: 'Minhas Histórias', nomeDe: v => v.titulo },
  sequencia: { esquema: ESQ_MODELO_SEQUENCIA, nome: 'Sequências do Passo a Passo', nomeDe: v => v.nome },
  quadro: { esquema: ESQ_MODELO_QUADRO, nome: 'Quadros do Minhas Escolhas', nomeDe: v => v.titulo },
};
export const MAXIMO_POR_TIPO = 50;
const CHAVE = 'modelos';
const ate60 = s => Array.from(String(s || '')).slice(0, 60).join('');

function tipoDe(tipo) {
  if (!Object.prototype.hasOwnProperty.call(TIPOS_DE_MODELO, tipo)) throw new Error('tipo-de-modelo');
  return TIPOS_DE_MODELO[tipo];
}

// troca toda figura midia: por null e, com tirarIds, apaga os ids (o esquema dá ids novos)
function limpar(v, tirarIds) {
  if (typeof v === 'string') return /^midia:/.test(v) ? null : v;
  if (Array.isArray(v)) return v.map(x => limpar(x, tirarIds));
  if (v && typeof v === 'object') {
    const saida = {};
    for (const [k, x] of Object.entries(v)) if (!(tirarIds && k === 'id')) saida[k] = limpar(x, tirarIds);
    return saida;
  }
  return v;
}

async function lerTudo(loja) {
  const gravado = await loja.ler('aparelho', CHAVE);
  const tudo = {};
  for (const [tipo, def] of Object.entries(TIPOS_DE_MODELO)) {
    const lista = gravado && Array.isArray(gravado[tipo]) ? gravado[tipo] : [];
    tudo[tipo] = lista.filter(m => m && typeof m.id === 'string').slice(0, MAXIMO_POR_TIPO).map(m => ({
      id: m.id,
      nome: ate60(m.nome),
      valor: sanear(def.esquema, limpar(m.valor, false)),
    }));
  }
  return tudo;
}

export async function listarModelos(loja, tipo) {
  tipoDe(tipo);
  return (await lerTudo(loja))[tipo];
}

export async function guardarModelo(loja, tipo, valor, { nome } = {}) {
  const def = tipoDe(tipo);
  return naFila(loja, 'aparelho:' + CHAVE, async () => {
    const tudo = await lerTudo(loja);
    if (tudo[tipo].length >= MAXIMO_POR_TIPO) throw new Error('modelos-cheio');
    const limpo = sanear(def.esquema, limpar(structuredClone(valor), false));
    const id = novoId('mod');
    tudo[tipo].push({ id, nome: ate60(nome || def.nomeDe(limpo) || 'Modelo'), valor: limpo });
    await loja.gravar('aparelho', CHAVE, tudo);
    return id;
  });
}

export async function apagarModelo(loja, tipo, id) {
  tipoDe(tipo);
  return naFila(loja, 'aparelho:' + CHAVE, async () => {
    const tudo = await lerTudo(loja);
    tudo[tipo] = tudo[tipo].filter(m => m.id !== id);
    await loja.gravar('aparelho', CHAVE, tudo);
  });
}

// Cópia de segurança: cada arquivo da cópia leva os modelos (já sem foto). Na restauração entram os que o aparelho não
// tem (pelo id), até o máximo por tipo; os do aparelho ficam como estão. Tipo desconhecido e id estranho ficam fora.
const ID_MODELO = /^[A-Za-z0-9_-]{1,40}$/;
export async function modelosParaCopia(loja) { return lerTudo(loja); }

// Os modelos que vieram num arquivo, já limpos e antes de gravar qualquer coisa: só tipo conhecido, id do formato, nome
// em texto e valor saneado; a lista é cortada no máximo por tipo ANTES de sanear (lista gigante num arquivo forjado não
// pesa). Modelo estranho fica fora sem derrubar a restauração.
export function modelosRecebidos(r) {
  const saida = {};
  for (const [tipo, def] of Object.entries(TIPOS_DE_MODELO)) {
    saida[tipo] = [];
    const lista = r && typeof r === 'object' && Array.isArray(r[tipo]) ? r[tipo].slice(0, MAXIMO_POR_TIPO) : [];
    const ids = new Set();
    for (const m of lista) {
      try {
        if (!m || typeof m.id !== 'string' || !ID_MODELO.test(m.id) || ids.has(m.id)) continue;
        const valor = sanear(def.esquema, limpar(m.valor, false));
        const nome = (typeof m.nome === 'string' ? ate60(m.nome) : '') || ate60(def.nomeDe(valor)) || 'Modelo';
        ids.add(m.id);
        saida[tipo].push({ id: m.id, nome, valor });
      } catch (e) { /* modelo estranho fica fora */ }
    }
  }
  return saida;
}

export async function juntarModelos(loja, recebidos) {
  return naFila(loja, 'aparelho:' + CHAVE, async () => {
    const tudo = await lerTudo(loja);
    let entraram = 0;
    for (const r of recebidos) {
      const limpos = modelosRecebidos(r);
      for (const tipo of Object.keys(TIPOS_DE_MODELO)) {
        const ids = new Set(tudo[tipo].map(m => m.id));
        for (const m of limpos[tipo]) {
          if (tudo[tipo].length >= MAXIMO_POR_TIPO) break;
          if (ids.has(m.id)) continue;
          ids.add(m.id);
          tudo[tipo].push(m);
          entraram++;
        }
      }
    }
    if (entraram) await loja.gravar('aparelho', CHAVE, tudo);
    return entraram;
  });
}

// cópia para pôr num perfil: ids novos em tudo
export function copiaDoModelo(tipo, modelo) {
  return sanear(tipoDe(tipo).esquema, limpar(modelo.valor, true));
}
