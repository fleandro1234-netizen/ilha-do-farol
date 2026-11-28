// Molde comum das ferramentas: preenche a interface com o padrão e liga o esquema ao sanear e ao
// cfgParaCrianca. Cada ferramenta passa só o que é dela.
import { sanear, padraoDe, paraCrianca } from '../nucleo/sanear.js';

function telaVazia(ctx, f) {
  const { el, figura } = ctx.ui;
  const raiz = el('div', { class: 'ferramenta-vazia', 'data-teste': 'tela-' + f.id },
    figura(f.arte, f.nome),
    el('p', {}, f.nome));
  return { raiz };
}

export function definirFerramenta(def) {
  const esquema = def.esquema || { t: 'obj', campos: {} };
  const f = {
    guardaEstado: false,
    aoSair: 'manter',
    padrao: () => padraoDe(esquema),
    sanear: cfg => sanear(esquema, cfg),
    cfgParaCrianca: cfg => paraCrianca(esquema, cfg),
    problemas: () => [],
    estadoInicial: () => ({}),
    reconciliar: estado => estado,
    viraDia: estado => estado,
    acoes: {},
    consultas: {},
    cartoesDoComunicar: null,   // (cfg) -> cartões do primeiro nível, se o Comunicar pode abrir esta ferramenta
    controlesAdulto: () => [],  // (ctx) -> [{ id, rotulo, acesso, fazer }] na faixa do adulto
    tela: ctx => telaVazia(ctx, f),
    editor: null,
    ...def,
    esquema,
  };
  return f;
}
