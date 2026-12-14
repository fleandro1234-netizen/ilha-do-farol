// Eu Preciso (apoio ao treino de comunicação funcional): de 2 a 8 cartões fixos; tocar fala a mensagem e mostra o
// cartão grande para o adulto ver de longe. Não guarda nada. O toque nunca é exigido (a criança pode pedir por fala
// ou gesto); sem ficha e sem condição de calma. Este módulo não lê estado de nenhuma ferramenta nem a internet.
import { definirFerramenta } from './base.js';
import { gestoDeToque } from '../nucleo/toque.js';
import { ESQ_CARTAO, CARTOES } from '../nucleo/cartao.js';
import { falaComVoz } from '../nucleo/voz-chave.js';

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
  mensagens: {
    'preciso-poucos-cartoes': 'O Eu Preciso precisa de pelo menos 2 cartões.',
    'preciso-cartao-sem-texto': 'Há cartão do Eu Preciso sem texto.',
  },
  // o Comunicar pode abrir o painel do Eu Preciso: o primeiro nível são estes cartões
  cartoesDoComunicar: cfg => (cfg ? cfg.cartoes : []),
  editor(ctx) {
    const { el } = ctx.ui;
    const { campo } = ctx.campos;
    const modalidades = ctx.cfg.modalidades;
    const marcar = (m, v) => ctx.mudar(cfg => { cfg.modalidades = v ? [...new Set([...cfg.modalidades, m])] : cfg.modalidades.filter(x => x !== m); });
    return el('div', { class: 'editor-ferramenta', 'data-teste': 'editor-preciso' },
      el('p', { class: 'ajuda' }, 'De 2 a 8 cartões, cada um no seu lugar. O toque nunca é exigido: a criança pode pedir por fala ou gesto.'),
      ctx.editorDeCartoes({ cartoes: ctx.cfg.cartoes, minimo: 2, maximo: 8, dataTeste: 'preciso', escolherFigura: ctx.escolherFigura,
        aoMudar: lista => { ctx.cfg.cartoes = lista; ctx.mudar(cfg => { cfg.cartoes = lista; }); } }),
      ctx.blocoImprimir({ titulo: 'Eu Preciso', cartoes: () => ctx.cfg.cartoes, dataTeste: 'imprimir-preciso' }),
      el('h3', {}, 'Só para o adulto'),
      campo({ rotulo: 'Aceita por fala', tipo: 'interruptor', valor: modalidades.includes('fala'), dataTeste: 'preciso-fala', aoMudar: v => marcar('fala', v) }),
      campo({ rotulo: 'Aceita por gesto', tipo: 'interruptor', valor: modalidades.includes('gesto'), dataTeste: 'preciso-gesto', aoMudar: v => marcar('gesto', v) }),
      campo({ rotulo: 'Aceita pelo cartão', tipo: 'interruptor', valor: modalidades.includes('cartao'), dataTeste: 'preciso-cartao', aoMudar: v => marcar('cartao', v) }),
      campo({ rotulo: 'Orientação ao cuidador', tipo: 'texto', valor: ctx.cfg.orientacao, maximo: 500, dataTeste: 'preciso-orientacao', aoMudar: v => ctx.mudar(cfg => { cfg.orientacao = v; }) }),
      campo({ rotulo: 'Código do programa na agenda', tipo: 'texto', valor: ctx.cfg.codigoAgenda, maximo: 60, dataTeste: 'preciso-codigo', aoMudar: v => ctx.mudar(cfg => { cfg.codigoAgenda = v; }) }));
  },
  tela(ctx) {
    const { el, figura } = ctx.ui;
    // Etapa 6, E4: as opções motoras do perfil valem aqui (um gesto por tela: o toque repetido vale entre os cartões)
    const gesto = gestoDeToque(ctx.perfil && ctx.perfil.aparencia && ctx.perfil.aparencia.motor, { agora: ctx.agora });
    const tocar = c => {
      const f = falaComVoz(c.texto, c.voz);
      if (f) ctx.falar(f);
      ctx.cartaoGrande(c);
    };
    const raiz = el('div', { class: 'preciso' },
      el('div', { class: 'grade-cartoes', 'data-teste': 'preciso-cartoes' },
        ctx.cfg.cartoes.map(c => el('button', {
          type: 'button', class: 'cartao-comunicar', 'data-teste': 'preciso-cartao-' + c.id, 'data-tipo': c.tipo,
          ...gesto.props(() => tocar(c), c),
        }, figura(c.figura, c.texto), el('span', { class: 'rotulo' }, c.texto)))));
    return { raiz, desmontar: () => gesto.cancelar() };
  },
});
