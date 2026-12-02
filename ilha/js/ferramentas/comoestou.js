// Como Estou (apoio à regulação): a criança toca como está, a Ilha fala "Eu estou X." (um molde só, sem elogio nem
// lamento) e mostra o que pode ajudar. Nada é gravado: o que a criança escolheu e o que o adulto observou valem só
// enquanto a tela está aberta e aparecem só na faixa do adulto, nunca na frase falada. Este módulo não abre outra
// ferramenta nem lê o estado de nenhuma.
import { definirFerramenta } from './base.js';
import { sanear } from '../nucleo/sanear.js';

const CORES = ['nenhuma', 'azul', 'verde', 'amarelo', 'vermelho'];
const ID = /^[A-Za-z0-9_-]{1,40}$/;

const ESQ_ESTADO = {
  t: 'obj', campos: {
    id: { t: 'id', prefixo: 'e' },
    palavra: { t: 'texto', max: 24, p: '' },
    figura: { t: 'ref', p: null },
    cor: { t: 'opcao', v: CORES, p: 'nenhuma' },
  },
};

// estratégia geral (estados vazio) ou só para alguns estados
export const ESQ_ESTRATEGIA = {
  t: 'obj', campos: {
    id: { t: 'id', prefixo: 's' },
    texto: { t: 'texto', max: 40, p: '' },
    figura: { t: 'ref', p: null },
    estados: { t: 'fn', sanear: v => (Array.isArray(v) ? [...new Set(v.filter(x => typeof x === 'string' && ID.test(x)))].slice(0, 8) : []), p: [] },
  },
};

// o modelo do aparelho vira estratégia geral: os estados do perfil de origem não existem no outro perfil
export const ESQ_MODELO_ESTRATEGIA = { t: 'fn', sanear: v => ({ ...sanear(ESQ_ESTRATEGIA, v), estados: [] }) };

// Rosto do Lume quando já existe; cansado, agitado e "não sei" ficam na reserva com a letra até a arte nova (tarefa 31).
const ESTADOS_PADRAO = [
  ['calmo', 'Calmo', 'arte:lume-calmo'], ['feliz', 'Feliz', 'arte:lume-feliz'], ['cansado', 'Cansado', 'arte:lume-cansado'],
  ['triste', 'Triste', 'arte:lume-triste'], ['bravo', 'Bravo', 'arte:lume-bravo'], ['agitado', 'Agitado', 'arte:lume-agitado'],
  ['assustado', 'Assustado', 'arte:lume-medo'], ['naosei', 'Não sei', 'arte:lume-naosei'],
];
const ESTRATEGIAS_PADRAO = [
  ['pausa', 'Fazer uma pausa', 'arte:ferramenta-onda'], ['agua', 'Beber água', 'simbolo:agua'],
  ['caminhar', 'Caminhar', 'simbolo:passear'], ['barulho', 'Menos barulho', 'arte:ferramenta-silencio'],
  ['adulto', 'Chamar um adulto', 'simbolo:cuidador'], ['apertar', 'Apertar', 'arte:ferramenta-apertar'],
  ['cantinho', 'Ir para o cantinho', 'arte:ferramenta-cantinho'],
];

const ESQUEMA = {
  t: 'obj', campos: {
    estados: { t: 'lista', item: ESQ_ESTADO, max: 8, p: () => ESTADOS_PADRAO.map(([id, palavra, figura]) => sanear(ESQ_ESTADO, { id, palavra, figura })) },
    estrategias: { t: 'lista', item: ESQ_ESTRATEGIA, max: 12, p: () => ESTRATEGIAS_PADRAO.map(([id, texto, figura]) => sanear(ESQ_ESTRATEGIA, { id, texto, figura })) },
    coregulacao: { t: 'texto', max: 500, p: '', adulto: true },
  },
};

const semAcento = s => String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
const ehNaoSei = e => e.id === 'naosei' || semAcento(e.palavra) === 'nao sei';

// Um molde só para todos os estados.
export function fraseDoEstado(e) {
  if (ehNaoSei(e)) return 'Eu não sei como estou.';
  return 'Eu estou ' + e.palavra.trim().toLowerCase() + '.';
}

// As gerais e as do estado escolhido, na ordem do cfg.
export function estrategiasPara(cfg, estadoId) {
  return (cfg.estrategias || []).filter(s => s.texto.trim() && (!s.estados.length || s.estados.includes(estadoId)));
}

// Marcas só na memória, por perfil, enquanto a tela está aberta (trava 6: nada vai para a loja).
const marcas = new Map();
export function marcar(perfilId, quem, estadoId) {
  const m = marcas.get(perfilId) || { crianca: null, adulto: null };
  m[quem] = estadoId;
  marcas.set(perfilId, m);
}
export function esquecerMarcas(perfilId) { marcas.delete(perfilId); }
export function linhasDasMarcas(cfg, perfilId) {
  const m = marcas.get(perfilId);
  if (!m) return [];
  const palavra = id => { const e = (cfg.estados || []).find(x => x.id === id); return e ? e.palavra : null; };
  const linhas = [];
  if (m.crianca && palavra(m.crianca)) linhas.push('A criança escolheu: ' + palavra(m.crianca));
  if (m.adulto && palavra(m.adulto)) linhas.push('Observado pelo adulto: ' + palavra(m.adulto));
  return linhas;
}

export const FERRAMENTA = definirFerramenta({
  id: 'comoestou',
  nome: 'Como Estou',
  arte: 'arte:lume-calmo',
  guardaEstado: false,
  aoSair: 'desmontar',
  esquema: ESQUEMA,
  problemas(cfg) {
    const p = [];
    if (!cfg || cfg.estados.length < 2) p.push('comoestou-poucos-estados');
    if (cfg && cfg.estados.some(e => !e.palavra.trim())) p.push('comoestou-estado-sem-palavra');
    return p;
  },
  mensagens: {
    'comoestou-poucos-estados': 'O Como Estou precisa de pelo menos 2 estados.',
    'comoestou-estado-sem-palavra': 'Há estado do Como Estou sem palavra.',
  },
  // faixa do adulto: marcar o que o adulto observou (não muda a tela da criança nem a frase)
  controlesAdulto(ctx) {
    return (ctx.cfgAdulto.estados || []).filter(e => e.palavra.trim()).map(e => ({
      id: 'observei-' + e.id, rotulo: 'Observei: ' + e.palavra, acesso: 'usar',
      fazer: () => { marcar(ctx.perfilId, 'adulto', e.id); if (ctx.atualizarFaixa) ctx.atualizarFaixa(); },
    }));
  },
  infoAdulto: ctx => linhasDasMarcas(ctx.cfgAdulto, ctx.perfilId),
  tela(ctx) {
    const { el, figura, botao } = ctx.ui;
    let escolhido = null;
    const raiz = el('div', { class: 'comoestou', 'data-teste': 'tela-comoestou' });
    const cartao = (dataTeste, ref, texto, aoTocar, classe) => el('button', { type: 'button', class: ['cartao-comunicar', classe], 'data-teste': dataTeste, onclick: aoTocar },
      figura(ref, texto), el('span', { class: 'rotulo' }, texto));
    const escolher = e => {
      escolhido = e;
      ctx.falar({ texto: fraseDoEstado(e), quem: 'lume' });
      marcar(ctx.perfilId, 'crianca', e.id);
      if (ctx.atualizarFaixa) ctx.atualizarFaixa();
      desenhar();
    };
    const ajudar = s => {
      ctx.falar({ texto: s.texto, quem: 'lume' });
      ctx.cartaoGrande({ id: s.id, texto: s.texto, figura: s.figura, tipo: 'outro' });
    };
    function desenhar() {
      if (!escolhido) {
        raiz.replaceChildren(el('h2', { class: 'pergunta' }, 'Como você está?'),
          el('div', { class: 'grade-cartoes', 'data-teste': 'comoestou-estados' }, ctx.cfg.estados.filter(e => e.palavra.trim())
            .map(e => cartao('comoestou-estado-' + e.id, e.figura, e.palavra, () => escolher(e), e.cor !== 'nenhuma' && 'cor-' + e.cor))));
        return;
      }
      const lista = estrategiasPara(ctx.cfg, escolhido.id);
      raiz.replaceChildren(
        el('div', { class: 'comoestou-escolhido', 'data-teste': 'comoestou-escolhido' }, figura(escolhido.figura, escolhido.palavra), el('span', { class: 'rotulo' }, escolhido.palavra)),
        lista.length ? el('h2', { class: 'pergunta' }, 'O que pode me ajudar?') : null,
        lista.length ? el('div', { class: 'grade-cartoes', 'data-teste': 'comoestou-estrategias' }, lista.map(s => cartao('comoestou-estrategia-' + s.id, s.figura, s.texto, () => ajudar(s)))) : null,
        el('div', { class: 'linha-botoes centro' }, botao('Voltar', () => { escolhido = null; desenhar(); }, { dataTeste: 'comoestou-voltar' })));
    }
    desenhar();
    return { raiz, desmontar: () => esquecerMarcas(ctx.perfilId) };
  },
});
