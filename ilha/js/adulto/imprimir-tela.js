// Controle reutilizável de impressão nos editores. Os cartões são lidos só no clique para usar o cfg atual.
// A foto do perfil (midia:) é lida da loja do perfil editado antes de abrir o imprimir.
import { el, figura, botao } from '../nucleo/ui.js';
import { campo } from './campos.js';
import { imprimir, ipadInstalado, cartoesDeSequencia, cartoesDoQuadro } from './imprimir.js';
import { lerMidia } from '../nucleo/midia.js';

async function fotosDe(loja, perfilId, lista) {
  const urls = new Map();
  if (!loja) return urls;
  for (const c of lista) {
    const m = c && typeof c.figura === 'string' ? c.figura.match(/^midia:(.+)$/) : null;
    if (!m || urls.has(c.figura)) continue;
    const blob = await lerMidia(loja, m[1], perfilId).catch(() => null);
    if (blob) urls.set(c.figura, URL.createObjectURL(blob));
  }
  return urls;
}

// formato 'cartoes': grade de cartões de 3, 4 ou 5 cm, lidos de cartoes(). Etapa 6, E3: 'sequencia' e 'quadro' viram
// cartões a partir de item() (a sequência ou o quadro aberto no editor); 'historia' sai 2 páginas por folha, sem
// escolha de tamanho. A conversão fica aqui, no lado do adulto: as ferramentas não importam código do adulto.
const DE_ITEM = { sequencia: cartoesDeSequencia, quadro: cartoesDoQuadro, historia: h => (h && h.paginas) || [] };
export function blocoImprimir({ titulo, cartoes, item, dataTeste, loja = null, perfilId = null, formato = 'cartoes' }) {
  let tamanhoCm = 4;
  const historia = formato === 'historia';
  const paginas = () => DE_ITEM.historia(item());
  if (DE_ITEM[formato] && !historia) cartoes = () => DE_ITEM[formato](item());
  return el('div', { class: 'bloco-imprimir' },
    el('h3', {}, 'Impressão'),
    historia ? el('p', { class: 'ajuda' }, 'Sai em folha A4, duas páginas da história por folha.')
      : campo({ rotulo: 'Tamanho', tipo: 'opcao', valor: String(tamanhoCm), dataTeste: dataTeste + '-tamanho',
        opcoes: [['3', '3 cm'], ['4', '4 cm'], ['5', '5 cm']], aoMudar: v => { tamanhoCm = Number(v); } }),
    botao('Imprimir', async () => {
      const lista = (historia ? paginas : cartoes)() || [];
      const urls = await fotosDe(loja, perfilId, lista);
      const fig = (ref, rotulo) => (urls.has(ref) ? el('img', { class: 'figura foto', src: urls.get(ref), alt: String(rotulo || ''), draggable: 'false' }) : figura(ref, rotulo));
      const nome = typeof titulo === 'function' ? titulo() : titulo;
      const dados = historia ? { formato: 'historia', titulo: nome, paginas: lista } : { titulo: nome, cartoes: lista, tamanhoCm, rotuloLongo: formato === 'sequencia' || formato === 'quadro' };
      await imprimir(dados, { el, figura: fig, aoTirar: () => { for (const u of urls.values()) URL.revokeObjectURL(u); } });
    }, { dataTeste }),
    ipadInstalado() ? el('p', { class: 'ajuda', 'data-teste': dataTeste + '-safari' },
      'Se o imprimir não abrir, abra a Ilha no Safari para imprimir.') : null);
}
