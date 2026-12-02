// Passo a Passo: sequências de etapas para consultar durante a tarefa de verdade (escovar os dentes, lavar as mãos).
// A etapa atual aparece grande e, se a profissional quiser, a fileira das etapas embaixo. "Feito" avança e "Recomeçar"
// volta à primeira. Concluir na tela não prova aprendizado nem independência: nada é contado nem registrado; guarda
// só a etapa atual de cada sequência.
import { definirFerramenta } from './base.js';
import { sanear } from '../nucleo/sanear.js';

function sanearVozDaEtapa(v) {
  if (v === 'padrao' || v === 'calado') return v;
  if (typeof v === 'string' && /^midia:[A-Za-z0-9_-]{1,64}$/.test(v)) return v;
  return 'padrao';
}

const ESQ_ETAPA = {
  t: 'obj', campos: {
    id: { t: 'id', prefixo: 't' },
    figura: { t: 'ref', p: null },
    texto: { t: 'texto', max: 80, p: '' },
    voz: { t: 'fn', sanear: sanearVozDaEtapa, p: 'padrao' },
  },
};
export const ESQ_SEQUENCIA = {
  t: 'obj', campos: {
    id: { t: 'id', prefixo: 'q' },
    nome: { t: 'texto', max: 40, p: '' },
    etapas: { t: 'lista', item: ESQ_ETAPA, max: 12, p: [] },
  },
};
export const ESQ_MODELO_SEQUENCIA = ESQ_SEQUENCIA;

// Sequências de fábrica com a arte que já existe (a da Oficina dos Passos da 0.4.2).
const FABRICA = [
  ['dentes', 'Escovar os dentes', [['Pôr a pasta na escova', 'passo-dentes-1'], ['Escovar', 'passo-dentes-2'], ['Cuspir', 'passo-dentes-3'], ['Enxaguar', 'passo-dentes-4']]],
  ['maos', 'Lavar as mãos', [['Abrir a torneira', 'passo-maos-1'], ['Molhar as mãos', 'passo-maos-2'], ['Passar sabão', 'passo-maos-3'], ['Esfregar', 'passo-maos-4'], ['Secar', 'passo-maos-5']]],
  ['vestir', 'Vestir', [['Camiseta', 'passo-vestir-1'], ['Bermuda', 'passo-vestir-2'], ['Meias', 'passo-vestir-3'], ['Tênis', 'passo-vestir-4']]],
];
export function sequenciasDeFabrica() {
  return FABRICA.map(([id, nome, etapas]) => sanear(ESQ_SEQUENCIA, {
    id: 'q-' + id, nome, etapas: etapas.map(([texto, arte], i) => ({ id: 't-' + id + '-' + (i + 1), texto, figura: 'arte:' + arte })),
  }));
}

const ESQUEMA = {
  t: 'obj', campos: {
    sequencias: { t: 'lista', item: ESQ_SEQUENCIA, max: 8, p: sequenciasDeFabrica },
    mostrar: { t: 'opcao', v: ['fileira', 'atual'], p: 'fileira' },
    permitirPular: { t: 'bool', p: true },
    permitirVoltar: { t: 'bool', p: true },
    orientacao: { t: 'texto', max: 500, p: '', adulto: true },
  },
};

const etapasDe = s => s.etapas.filter(t => t.texto.trim() || t.figura);
export const sequenciasNaLista = cfg => (cfg && cfg.sequencias || []).filter(s => etapasDe(s).length >= 2);

// estado = { [sequenciaId]: índice da etapa atual }
const comIndice = (e, id, i) => ({ ...e, [id]: i });
function acharSeq(cfg, id) { return (cfg.sequencias || []).find(s => s.id === id) || null; }

export const FERRAMENTA = definirFerramenta({
  id: 'passos',
  nome: 'Passo a Passo',
  arte: 'arte:passo-maos-1',
  guardaEstado: true,
  aoSair: 'manter',
  esquema: ESQUEMA,
  estadoInicial: () => ({}),
  problemas(cfg) { return cfg && cfg.sequencias.some(s => etapasDe(s).length < 2) ? ['sequencia-curta'] : []; },
  mensagens: { 'sequencia-curta': 'Há sequência do Passo a Passo com menos de 2 etapas.' },
  acoes: {
    // "Feito" avança; na última etapa, volta à primeira (o fim aparece na tela, nada é contado)
    feito(e, cfg, { id }) {
      const s = acharSeq(cfg, id); if (!s) return e;
      const n = etapasDe(s).length, i = e[id] || 0;
      return comIndice(e, id, i + 1 >= n ? 0 : i + 1);
    },
    ir(e, cfg, { id, etapa }) {
      const s = acharSeq(cfg, id); if (!s) return e;
      const n = etapasDe(s).length, i = e[id] || 0, alvo = Math.trunc(Number(etapa));
      if (!Number.isFinite(alvo) || alvo < 0 || alvo >= n) return e;
      if (alvo > i && !cfg.permitirPular) return e;
      if (alvo < i && !cfg.permitirVoltar) return e;
      return comIndice(e, id, alvo);
    },
    recomecar(e, cfg, { id }) { return acharSeq(cfg, id) ? comIndice(e, id, 0) : e; },
  },
  // índice fora da sequência (que ficou mais curta) volta a 0; sequência apagada some
  reconciliar(e, cfg) {
    const saida = {};
    for (const s of (cfg && cfg.sequencias) || []) {
      if (!Object.prototype.hasOwnProperty.call(e || {}, s.id)) continue;
      const i = e[s.id];
      saida[s.id] = Number.isInteger(i) && i >= 0 && i < etapasDe(s).length ? i : 0;
    }
    return saida;
  },
  tela(ctx) {
    const { el, figura, botao } = ctx.ui;
    const raiz = el('div', { class: 'passos', 'data-teste': 'tela-passos' });
    let aberta = null, fim = false;
    const falarEtapa = t => { if (t.voz !== 'calado' && t.texto.trim()) ctx.falar({ texto: t.texto, quem: 'lume' }); };
    function desenhar() {
      const lista = sequenciasNaLista(ctx.cfg);
      const s = aberta && lista.find(x => x.id === aberta);
      if (!s) {
        aberta = null; fim = false;
        raiz.replaceChildren(el('div', { class: 'grade-cartoes', 'data-teste': 'passos-lista' },
          lista.map(x => el('button', { type: 'button', class: 'cartao-comunicar', 'data-teste': 'passos-' + x.id,
            onclick: () => { aberta = x.id; fim = false; desenhar(); } }, figura(etapasDe(x)[0].figura, x.nome), el('span', { class: 'rotulo' }, x.nome)))));
        return;
      }
      if (fim) {
        raiz.replaceChildren(el('div', { class: 'passos-fim', 'data-teste': 'passos-fim' },
          el('p', { class: 'texto-grande' }, 'Pronto.'),
          botao('Voltar à lista', () => { aberta = null; fim = false; desenhar(); }, { dataTeste: 'passos-voltar', classe: 'botao-grande' })));
        return;
      }
      const etapas = etapasDe(s);
      const i = Math.min(etapas.length - 1, Math.max(0, (ctx.estado && ctx.estado[s.id]) || 0));
      const t = etapas[i];
      raiz.replaceChildren(
        el('h2', {}, s.nome),
        el('div', { class: 'etapa-atual', 'data-teste': 'passos-atual' }, figura(t.figura, t.texto), el('p', { class: 'texto-grande' }, t.texto)),
        el('div', { class: 'navegar-historia' },
          ctx.cfg.permitirVoltar ? botao('‹', () => ctx.mudar('ir', { id: s.id, etapa: i - 1 }), { dataTeste: 'passos-anterior', desligado: i === 0, ariaLabel: 'Etapa anterior' }) : null,
          el('span', { class: 'numero-pagina', 'data-teste': 'passos-numero' }, (i + 1) + ' / ' + etapas.length),
          ctx.cfg.permitirPular ? botao('›', () => ctx.mudar('ir', { id: s.id, etapa: i + 1 }), { dataTeste: 'passos-proxima', desligado: i === etapas.length - 1, ariaLabel: 'Próxima etapa' }) : null),
        el('div', { class: 'linha-botoes' },
          botao('Feito', () => { const ultima = i === etapas.length - 1; ctx.mudar('feito', { id: s.id }); if (ultima) { fim = true; desenhar(); } }, { dataTeste: 'passos-feito', classe: 'botao-grande' }),
          botao('Ouvir', () => falarEtapa(t), { dataTeste: 'passos-ouvir' }),
          botao('Recomeçar', () => ctx.mudar('recomecar', { id: s.id }), { dataTeste: 'passos-recomecar' }),
          botao('Lista', () => { aberta = null; desenhar(); }, { dataTeste: 'passos-lista-voltar' })),
        // replaceChildren é o do DOM: escreveria "null"; a fileira entra só quando é para mostrar
        ...(ctx.cfg.mostrar === 'fileira' ? [el('ol', { class: 'fileira-etapas', 'data-teste': 'passos-fileira' },
          etapas.map((x, j) => el('li', { class: ['etapa-pequena', j === i && 'atual', j < i && 'antes'], 'aria-current': j === i ? 'step' : null },
            figura(x.figura, x.texto), el('span', { class: 'rotulo' }, x.texto))))] : []));
    }
    desenhar();
    return { raiz, atualizar: desenhar };
  },
});
