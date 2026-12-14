// Etapa 6, G1: camada da família. A família grava a voz de um cartão (Comunicar e Eu Preciso) e ajusta volume e
// velocidade, se a profissional liberou. Fica FORA do perfil, na coleção 'estado', chave '<perfilId>:_voz': o
// esquema do perfil, o arquivo .ilha e a cópia de segurança não mudam, e o arquivo novo da profissional não apaga.
// Decisões do dono (13/12): a voz da profissional manda (a família só grava cartão com a voz do perfil; cartão que
// ela gravou ou deixou sem voz fica como ela deixou) e o ajuste da família vale até a família mudar.
// Formato: { cartoes: { '<origem>:<cartaoId>': { texto, voz: 'midia:<id>' } }, ajuste: { volume?, velocidade? } }.
import { naFila } from './fila.js';
import { pode } from './acesso.js';

export const ORIGENS = ['rapido', 'preciso'];
const MAX_CARTOES = 60;
const ID_MIDIA = /^midia:[A-Za-z0-9_-]{1,64}$/;
const CHAVE = /^(rapido|preciso):[A-Za-z0-9_-]{1,64}$/;
export const LIMITES_DO_AJUSTE = { volume: [0.2, 1], velocidade: [0.7, 1.3] };
const chaveDe = perfilId => perfilId + ':_voz';
const objeto = x => !!x && typeof x === 'object' && !Array.isArray(x);
const prender = (n, [min, max]) => Math.round(Math.min(max, Math.max(min, n)) * 100) / 100;

export function sanearVozDaFamilia(x) {
  const saida = { cartoes: {}, ajuste: {} };
  if (!objeto(x)) return saida;
  if (objeto(x.cartoes)) {
    for (const k of Object.keys(x.cartoes)) {
      if (Object.keys(saida.cartoes).length >= MAX_CARTOES) break;
      const e = x.cartoes[k];
      if (!CHAVE.test(k) || !objeto(e) || typeof e.texto !== 'string' || typeof e.voz !== 'string' || !ID_MIDIA.test(e.voz)) continue;
      saida.cartoes[k] = { texto: Array.from(e.texto).slice(0, 40).join(''), voz: e.voz };
    }
  }
  if (objeto(x.ajuste)) {
    for (const nome of Object.keys(LIMITES_DO_AJUSTE)) {
      const n = x.ajuste[nome];
      if (typeof n === 'number' && Number.isFinite(n)) saida.ajuste[nome] = prender(n, LIMITES_DO_AJUSTE[nome]);
    }
  }
  return saida;
}

// Os cartões de cada origem dentro de um perfil (as listas que a camada pode tocar).
export function cartoesDaOrigem(perfil, origem) {
  if (origem === 'rapido') return (perfil && perfil.comunicar && perfil.comunicar.cartoesRapidos) || [];
  if (origem === 'preciso') return (perfil && perfil.cfg && perfil.cfg.preciso && perfil.cfg.preciso.cartoes) || [];
  return [];
}

// Perfil novo com a camada aplicada (puro: o perfil recebido não muda). A gravação só vale no cartão com a voz do
// perfil e o mesmo texto que foi gravado (texto mudado não acha a gravação, como no catálogo). Cada parte só vale com
// a permissão da profissional no perfil: desligada, a criança volta à voz dela (a camada fica guardada, sem efeito,
// e volta a valer se ela religar).
export function aplicarVozDaFamilia(perfil, registro) {
  const camada = sanearVozDaFamilia(registro);
  const novo = structuredClone(perfil);
  if (pode('responsavel', 'gravarVoz', perfil)) {
    for (const origem of ORIGENS) {
      for (const c of cartoesDaOrigem(novo, origem)) {
        const e = c && camada.cartoes[origem + ':' + c.id];
        if (e && c.voz === 'padrao' && c.texto === e.texto) c.voz = e.voz;
      }
    }
  }
  if (pode('responsavel', 'ajustarVoz', perfil) && Object.keys(camada.ajuste).length) novo.voz = { ...novo.voz, ...camada.ajuste };
  return novo;
}

export async function lerVozDaFamilia(loja, perfilId) {
  return sanearVozDaFamilia(await loja.ler('estado', chaveDe(perfilId)));
}

// Grava pela fila do perfil, a mesma da limpeza de mídia: quem apaga a gravação antiga roda depois desta edição.
function mudarCamada(loja, perfilId, fn) {
  return naFila(loja, 'perfil:' + perfilId, async () => {
    const camada = sanearVozDaFamilia(await loja.ler('estado', chaveDe(perfilId)));
    fn(camada);
    const limpa = sanearVozDaFamilia(camada);
    if (!Object.keys(limpa.cartoes).length && !Object.keys(limpa.ajuste).length) await loja.lote([{ tipo: 'del', colecao: 'estado', chave: chaveDe(perfilId) }]);
    else await loja.gravar('estado', chaveDe(perfilId), limpa);
    return limpa;
  });
}

// voz 'midia:<id>' grava o cartão; qualquer outra (a voz de sempre) tira o cartão da camada
export function gravarCartaoDaFamilia(loja, perfilId, { origem, cartaoId, texto, voz }) {
  if (!ORIGENS.includes(origem)) return Promise.reject(new Error('origem-invalida'));
  const k = origem + ':' + cartaoId;
  if (!CHAVE.test(k)) return Promise.reject(new Error('cartao-invalido'));
  return mudarCamada(loja, perfilId, camada => {
    if (typeof voz === 'string' && ID_MIDIA.test(voz)) camada.cartoes[k] = { texto: String(texto || ''), voz };
    else delete camada.cartoes[k];
  });
}

// { volume, velocidade }: o que vier fica (preso aos limites); o que faltar volta ao da profissional
export function gravarAjusteDaFamilia(loja, perfilId, ajuste = {}) {
  return mudarCamada(loja, perfilId, camada => { camada.ajuste = { ...ajuste }; });
}

// Depois de um arquivo novo da profissional: sai a entrada cujo cartão sumiu, cujo texto mudou ou que a
// profissional passou a gravar ou calar (a voz dela manda). A mídia que ficou solta sai na limpeza seguinte.
export function reconciliarVozDaFamilia(loja, perfilId) {
  return naFila(loja, 'perfil:' + perfilId, async () => {
    const gravado = await loja.ler('estado', chaveDe(perfilId));
    if (gravado === undefined) return 0;
    const camada = sanearVozDaFamilia(gravado);
    const reg = await loja.ler('perfis', perfilId);
    const perfil = reg && reg.publicado;
    let saiu = 0;
    for (const k of Object.keys(camada.cartoes)) {
      const [origem, id] = k.split(':');
      const c = cartoesDaOrigem(perfil, origem).find(x => x && x.id === id);
      if (!c || c.voz !== 'padrao' || c.texto !== camada.cartoes[k].texto) { delete camada.cartoes[k]; saiu++; }
    }
    if (!Object.keys(camada.cartoes).length && !Object.keys(camada.ajuste).length) await loja.lote([{ tipo: 'del', colecao: 'estado', chave: chaveDe(perfilId) }]);
    else if (saiu || JSON.stringify(camada) !== JSON.stringify(gravado)) await loja.gravar('estado', chaveDe(perfilId), camada);
    return saiu;
  });
}

// Mídia que as camadas da família de todos os perfis usam (a limpeza de mídia conta estas também).
export async function referenciasDaFamilia(loja) {
  const ids = new Set();
  for (const [k, v] of await loja.listar('estado')) {
    if (!k.endsWith(':_voz')) continue;
    for (const e of Object.values(sanearVozDaFamilia(v).cartoes)) ids.add(e.voz.slice(6));
  }
  return ids;
}
