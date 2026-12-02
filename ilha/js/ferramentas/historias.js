// Minhas Histórias (histórias visuais): estante com capa e título; cada história tem de 1 a 10 páginas com figura,
// texto de até 200 caracteres e voz. Sem pergunta de prova: a história descreve, acolhe o sentimento e mostra um
// caminho ("posso pedir uma pausa"). Guarda só a página em que cada história parou.
import { definirFerramenta } from './base.js';
import { sanear } from '../nucleo/sanear.js';

// voz da página: 'padrao' (a voz do perfil), 'calado' ou 'midia:<id>' (gravação do adulto, Etapa 5)
function sanearVozDaPagina(v) {
  if (v === 'padrao' || v === 'calado') return v;
  if (typeof v === 'string' && /^midia:[A-Za-z0-9_-]{1,64}$/.test(v)) return v;
  return 'padrao';
}

const ESQ_PAGINA = {
  t: 'obj', campos: {
    id: { t: 'id', prefixo: 'g' },
    figura: { t: 'ref', p: null },
    texto: { t: 'texto', max: 200, p: '' },
    voz: { t: 'fn', sanear: sanearVozDaPagina, p: 'padrao' },
  },
};
export const ESQ_HISTORIA = {
  t: 'obj', campos: {
    id: { t: 'id', prefixo: 'h' },
    titulo: { t: 'texto', max: 60, p: '' },
    capa: { t: 'ref', p: null },
    ativa: { t: 'bool', p: true },
    paginas: { t: 'lista', item: ESQ_PAGINA, max: 10, p: [] },
  },
};
// o modelo do aparelho é a história inteira (o modelos.js tira a foto e dá ids novos)
export const ESQ_MODELO_HISTORIA = ESQ_HISTORIA;

// Histórias de fábrica, escritas pela regra dela: primeira pessoa, mais frases que descrevem do que frases que
// mandam, o sentimento acolhido e um caminho possível; sem pergunta de prova e sem promessa sobre o que não se controla.
const FABRICA = [
  ['medico', 'Ir ao médico', [
    ['arte:medico-1', 'Às vezes eu vou ao médico. Um adulto que eu conheço vai comigo.'],
    ['arte:medico-2', 'Na sala de espera tem cadeiras e brinquedos. Às vezes a espera é longa. Enquanto espero, posso brincar ou pedir uma pausa.'],
    ['arte:medico-3', 'A médica pode escutar o meu coração. O aparelho é gelado.'],
    ['arte:medico-4', 'A médica pode olhar a minha boca com uma luzinha.'],
    ['arte:medico-5', 'Se eu ficar com medo, posso segurar a mão do adulto e respirar devagar. Tudo bem sentir medo.'],
    ['arte:medico-6', 'Quando a consulta acaba, eu volto para casa.'],
  ]],
  ['perder', 'Perder um jogo', [
    ['simbolo:amigo', 'Eu gosto de jogar com outras pessoas.'],
    ['simbolo:quebra-cabeca', 'Em um jogo, às vezes eu ganho e às vezes outra pessoa ganha.'],
    ['simbolo:triste', 'Quando eu perco, posso ficar triste ou bravo. Tudo bem sentir isso.'],
    ['simbolo:pausa', 'Posso respirar devagar, pedir uma pausa ou dizer como estou.'],
    ['simbolo:brincar', 'Depois, posso jogar de novo ou escolher outra brincadeira.'],
  ]],
  ['planos', 'Mudança de planos', [
    ['simbolo:parque', 'Às vezes o plano muda.'],
    ['simbolo:casa', 'Uma coisa que eu esperava pode não acontecer agora.'],
    ['simbolo:triste', 'Quando o plano muda, posso ficar triste ou bravo. Tudo bem sentir isso.'],
    ['simbolo:cuidador', 'Um adulto pode me mostrar o que vai acontecer agora.'],
    ['simbolo:ajuda', 'Posso pedir ajuda, pedir uma pausa ou olhar a minha rotina.'],
  ]],
];
export function historiasDeFabrica() {
  return FABRICA.map(([id, titulo, paginas]) => sanear(ESQ_HISTORIA, {
    id: 'h-' + id, titulo, capa: paginas[0][0],
    paginas: paginas.map(([figura, texto], i) => ({ id: 'g-' + id + '-' + (i + 1), figura, texto })),
  }));
}

const ESQUEMA = {
  t: 'obj', campos: {
    historias: { t: 'lista', item: ESQ_HISTORIA, max: 12, p: historiasDeFabrica },
    orientacao: { t: 'texto', max: 500, p: '', adulto: true },
  },
};

const paginaVazia = p => !p.texto.trim() && !p.figura;
const paginasDe = h => h.paginas.filter(p => !paginaVazia(p));
// histórias que a criança vê: ligadas e com pelo menos uma página
export const historiasNaEstante = cfg => (cfg && cfg.historias || []).filter(h => h.ativa && paginasDe(h).length);

// estado = { [historiaId]: índice da página em que parou }
function irPara(e, cfg, { id, pagina }) {
  const h = (cfg.historias || []).find(x => x.id === id);
  if (!h) return e;
  const n = paginasDe(h).length;
  if (!n) return e;
  return { ...e, [id]: Math.min(n - 1, Math.max(0, Math.trunc(Number(pagina) || 0))) };
}

export const FERRAMENTA = definirFerramenta({
  id: 'historias',
  nome: 'Minhas Histórias',
  arte: 'arte:ferr-historias',
  guardaEstado: true,
  aoSair: 'manter',
  esquema: ESQUEMA,
  estadoInicial: () => ({}),
  problemas(cfg) {
    return cfg && cfg.historias.some(h => !paginasDe(h).length) ? ['historia-sem-pagina'] : [];
  },
  mensagens: { 'historia-sem-pagina': 'Há história sem página em Minhas Histórias. Ponha pelo menos uma página ou apague a história.' },
  acoes: {
    irPara,
    // o fim da história: a próxima vez começa da primeira página
    terminar: (e, cfg, { id }) => { const n = { ...e }; delete n[id]; return n; },
  },
  // tira a história que não existe mais; a que ficou mais curta volta à primeira página
  reconciliar(e, cfg) {
    const saida = {};
    for (const h of (cfg && cfg.historias) || []) {
      if (!Object.prototype.hasOwnProperty.call(e || {}, h.id)) continue;
      const i = e[h.id];
      saida[h.id] = Number.isInteger(i) && i >= 0 && i < paginasDe(h).length ? i : 0;
    }
    return saida;
  },
  tela(ctx) {
    const { el, figura, botao } = ctx.ui;
    const raiz = el('div', { class: 'historias', 'data-teste': 'tela-historias' });
    let aberta = null;
    const ler = p => { if (p.voz !== 'calado' && p.texto.trim()) ctx.falar({ texto: p.texto, quem: 'lume' }); };
    function desenhar() {
      const estante = historiasNaEstante(ctx.cfg);
      const h = aberta && estante.find(x => x.id === aberta);
      if (!h) {
        aberta = null;
        raiz.replaceChildren(el('div', { class: 'grade-cartoes estante', 'data-teste': 'historias-estante' },
          estante.map(x => el('button', { type: 'button', class: 'cartao-comunicar capa-historia', 'data-teste': 'historia-' + x.id,
            onclick: () => { aberta = x.id; desenhar(); } }, figura(x.capa, x.titulo), el('span', { class: 'rotulo' }, x.titulo)))));
        return;
      }
      const paginas = paginasDe(h);
      const i = Math.min(paginas.length - 1, Math.max(0, (ctx.estado && ctx.estado[h.id]) || 0));
      const p = paginas[i];
      const ultima = i === paginas.length - 1;
      raiz.replaceChildren(
        el('h2', { class: 'titulo-historia' }, h.titulo),
        el('div', { class: 'pagina-historia', 'data-teste': 'historias-pagina' },
          p.figura ? figura(p.figura, p.texto) : null,
          el('p', { class: 'texto-historia', 'data-teste': 'historias-texto' }, p.texto)),
        el('div', { class: 'navegar-historia' },
          botao('‹', () => ctx.mudar('irPara', { id: h.id, pagina: i - 1 }), { dataTeste: 'historias-anterior', desligado: i === 0, ariaLabel: 'Página anterior' }),
          el('span', { class: 'numero-pagina', 'data-teste': 'historias-numero' }, (i + 1) + ' / ' + paginas.length),
          ultima
            ? botao('Fim', () => { ctx.mudar('terminar', { id: h.id }); aberta = null; desenhar(); }, { dataTeste: 'historias-fim', classe: 'botao-p' })
            : botao('›', () => ctx.mudar('irPara', { id: h.id, pagina: i + 1 }), { dataTeste: 'historias-proxima', ariaLabel: 'Próxima página' })),
        el('div', { class: 'linha-botoes' },
          botao('Ouvir', () => ler(p), { dataTeste: 'historias-ouvir' }),
          botao('Estante', () => { aberta = null; desenhar(); }, { dataTeste: 'historias-voltar' })));
    }
    desenhar();
    return { raiz, atualizar: desenhar };
  },
});
