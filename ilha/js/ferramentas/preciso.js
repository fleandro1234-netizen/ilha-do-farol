// Eu Preciso (apoio ao treino de comunicação funcional): de 2 a 8 cartões fixos; tocar fala a mensagem e mostra o
// cartão grande para o adulto ver de longe. Não guarda nada. O toque nunca é exigido (a criança pode pedir por fala
// ou gesto); sem ficha e sem condição de calma. Este módulo não lê estado de nenhuma ferramenta nem a internet.
import { definirFerramenta } from './base.js';
import { ESQ_CARTAO, CARTOES } from '../nucleo/cartao.js';

const PADRAO = ['ajuda', 'pausa', 'maisTempo', 'agua', 'banheiro', 'dor', 'naoQuero'];

export const FERRAMENTA = definirFerramenta({
  id: 'preciso',
  nome: 'Eu Preciso',
  arte: 'arte:carta-ajuda',
  guardaEstado: false,
  aoSair: 'desmontar',
  esquema: {
    t: 'obj', campos: {
      cartoes: { t: 'lista', item: ESQ_CARTAO, max: 8, p: () => PADRAO.map(id => structuredClone(CARTOES[id])) },
      modalidades: { t: 'conjunto', v: ['fala', 'gesto', 'cartao'], p: ['fala', 'gesto', 'cartao'], adulto: true },
      orientacao: { t: 'texto', max: 500, p: '', adulto: true },
      codigoAgenda: { t: 'texto', max: 60, p: '', adulto: true },
    },
  },
  problemas(cfg) {
    const p = [];
    if (!cfg || cfg.cartoes.length < 2) p.push('preciso-poucos-cartoes');
    if (cfg && cfg.cartoes.some(c => !c.texto.trim())) p.push('preciso-cartao-sem-texto');
    return p;
  },
  // o Comunicar pode abrir o painel do Eu Preciso: o primeiro nível são estes cartões
  cartoesDoComunicar: cfg => (cfg ? cfg.cartoes : []),
  tela(ctx) {
    const { el, figura } = ctx.ui;
    const tocar = c => {
      if (c.voz !== 'calado') ctx.falar({ texto: c.texto, quem: 'lume' });
      ctx.cartaoGrande(c);
    };
    const raiz = el('div', { class: 'preciso' },
      el('div', { class: 'grade-cartoes', 'data-teste': 'preciso-cartoes' },
        ctx.cfg.cartoes.map(c => el('button', {
          type: 'button', class: 'cartao-comunicar', 'data-teste': 'preciso-cartao-' + c.id, 'data-tipo': c.tipo,
          onclick: () => tocar(c),
        }, figura(c.figura, c.texto), el('span', { class: 'rotulo' }, c.texto)))));
    return { raiz };
  },
});
