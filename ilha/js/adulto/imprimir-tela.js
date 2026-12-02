// Controle reutilizável de impressão nos editores. Os cartões são lidos só no clique para usar o cfg atual.
// A foto do perfil (midia:) é lida da loja do perfil editado antes de abrir o imprimir.
import { el, figura, botao } from '../nucleo/ui.js';
import { campo } from './campos.js';
import { imprimir, ipadInstalado } from './imprimir.js';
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

export function blocoImprimir({ titulo, cartoes, dataTeste, loja = null, perfilId = null }) {
  let tamanhoCm = 4;
  return el('div', { class: 'bloco-imprimir' },
    el('h3', {}, 'Impressão'),
    campo({ rotulo: 'Tamanho', tipo: 'opcao', valor: String(tamanhoCm), dataTeste: dataTeste + '-tamanho',
      opcoes: [['3', '3 cm'], ['4', '4 cm'], ['5', '5 cm']], aoMudar: v => { tamanhoCm = Number(v); } }),
    botao('Imprimir', async () => {
      const lista = cartoes();
      const urls = await fotosDe(loja, perfilId, lista);
      const fig = (ref, rotulo) => (urls.has(ref) ? el('img', { class: 'figura foto', src: urls.get(ref), alt: String(rotulo || ''), draggable: 'false' }) : figura(ref, rotulo));
      await imprimir({ titulo, cartoes: lista, tamanhoCm }, { el, figura: fig, aoTirar: () => { for (const u of urls.values()) URL.revokeObjectURL(u); } });
    }, { dataTeste }),
    ipadInstalado() ? el('p', { class: 'ajuda', 'data-teste': dataTeste + '-safari' },
      'Se o imprimir não abrir, abra a Ilha no Safari para imprimir.') : null);
}
