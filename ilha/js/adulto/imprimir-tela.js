// Controle reutilizável de impressão nos editores. Os cartões são lidos só no clique para usar o cfg atual.
import { el, figura, botao } from '../nucleo/ui.js';
import { campo } from './campos.js';
import { imprimir, ipadInstalado } from './imprimir.js';

export function blocoImprimir({ titulo, cartoes, dataTeste }) {
  let tamanhoCm = 4;
  return el('div', { class: 'bloco-imprimir' },
    el('h3', {}, 'Impressão'),
    campo({ rotulo: 'Tamanho', tipo: 'opcao', valor: String(tamanhoCm), dataTeste: dataTeste + '-tamanho',
      opcoes: [['3', '3 cm'], ['4', '4 cm'], ['5', '5 cm']], aoMudar: v => { tamanhoCm = Number(v); } }),
    botao('Imprimir', () => imprimir({ titulo, cartoes: cartoes(), tamanhoCm }, { el, figura }), { dataTeste }),
    ipadInstalado() ? el('p', { class: 'ajuda', 'data-teste': dataTeste + '-safari' },
      'Se o imprimir não abrir, abra a Ilha no Safari para imprimir.') : null);
}
