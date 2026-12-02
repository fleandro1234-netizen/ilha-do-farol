// Minhas Escolhas: quadros de 2 a 6 opções com imagem. A criança toca, ouve "Eu escolho X." e a opção aparece grande;
// pode escolher de novo. "Não quero" é resposta válida. Escolha não é compromisso e preferência não prova reforço.
// Nada vai para a loja: a escolha fica na tela enquanto o app está aberto. A única ligação é com o catálogo do Meu
// Tesouro: a opção ligada a um item vira o "Escolhi" de lá (quem guarda é o Tesouro).
import { definirFerramenta } from './base.js';
import { sanear } from '../nucleo/sanear.js';

const ID = /^[A-Za-z0-9_-]{1,40}$/;
const ESQ_OPCAO = {
  t: 'obj', campos: {
    id: { t: 'id', prefixo: 'o' },
    texto: { t: 'texto', max: 40, p: '' },
    figura: { t: 'ref', p: null },
    disponivel: { t: 'bool', p: true },
    itemTesouro: { t: 'fn', sanear: v => (typeof v === 'string' && ID.test(v) ? v : null), p: null },
  },
};
export const ESQ_QUADRO = {
  t: 'obj', campos: {
    id: { t: 'id', prefixo: 'k' },
    titulo: { t: 'texto', max: 40, p: '' },
    arranjo: { t: 'opcao', v: ['grade', 'linha'], p: 'grade' },
    opcoes: { t: 'lista', item: ESQ_OPCAO, max: 6, p: [] },
    outro: { t: 'bool', p: true },
    naoQuero: { t: 'bool', p: true },
  },
};
// o modelo do aparelho é o quadro sem a ligação com o catálogo (o item é de outro perfil)
export const ESQ_MODELO_QUADRO = { t: 'fn', sanear: v => { const q = sanear(ESQ_QUADRO, v); q.opcoes = q.opcoes.map(o => ({ ...o, itemTesouro: null })); return q; } };

const quadroPadrao = () => sanear(ESQ_QUADRO, { id: 'k-brincar', titulo: 'Brincar', opcoes: [
  ['blocos', 'Blocos'], ['bola', 'Bola'], ['desenhar', 'Desenhar'], ['massinha', 'Massinha'],
].map(([id, texto]) => ({ id: 'o-' + id, texto, figura: 'simbolo:' + id })) });

const ESQUEMA = {
  t: 'obj', campos: {
    quadros: { t: 'lista', item: ESQ_QUADRO, max: 8, p: () => [quadroPadrao()] },
    orientacao: { t: 'texto', max: 500, p: '', adulto: true },
  },
};

const minuscula = s => s.charAt(0).toLowerCase() + s.slice(1);
export const fraseDaEscolha = texto => 'Eu escolho ' + minuscula(String(texto).trim()) + '.';
export const FRASE_NAO_QUERO = 'Eu não quero.';
export const FRASE_OUTRO = 'Eu quero outra coisa.';

const opcaoValida = o => !!(o.texto.trim() || o.figura);
const contaOpcoes = q => q.opcoes.filter(opcaoValida).length;

// Desligadas pela faixa do adulto: só na memória, por perfil, enquanto o app está aberto.
const desligadas = new Map();   // perfilId -> Set(opcaoId)
const telasAbertas = new Map(); // perfilId -> { quadroId, redesenhar }
export function desligadasDe(perfilId) { return desligadas.get(perfilId) || new Set(); }
export function alternarOpcao(perfilId, opcaoId) {
  const s = new Set(desligadasDe(perfilId));
  if (s.has(opcaoId)) s.delete(opcaoId); else s.add(opcaoId);
  desligadas.set(perfilId, s);
  const t = telasAbertas.get(perfilId);
  if (t) t.redesenhar();
}
export function esquecerDesligadas(perfilId) { desligadas.delete(perfilId); }

// opções que a criança vê: as disponíveis no cfg e não desligadas pela faixa
export function opcoesVisiveis(quadro, perfilId) {
  const fora = desligadasDe(perfilId);
  return quadro.opcoes.filter(o => opcaoValida(o) && o.disponivel && !fora.has(o.id));
}
export const quadrosNaLista = cfg => (cfg && cfg.quadros || []).filter(q => contaOpcoes(q) >= 1);

export const FERRAMENTA = definirFerramenta({
  id: 'escolhas',
  nome: 'Minhas Escolhas',
  arte: 'arte:ferr-escolhas',
  guardaEstado: false,
  aoSair: 'manter',
  esquema: ESQUEMA,
  problemas(cfg) {
    const ruim = q => contaOpcoes(q) === 0 || (contaOpcoes(q) === 1 && !q.outro);
    return cfg && cfg.quadros.some(ruim) ? ['quadro-sem-opcao'] : [];
  },
  mensagens: { 'quadro-sem-opcao': 'Há quadro de Minhas Escolhas sem opção para escolher (ponha pelo menos 2, ou 1 com "Outro").' },
  // faixa do adulto: ligar e desligar na hora as opções do quadro aberto (só na memória)
  controlesAdulto(ctx) {
    const aberta = telasAbertas.get(ctx.perfilId);
    const q = aberta && (ctx.cfgAdulto.quadros || []).find(x => x.id === aberta.quadroId);
    if (!q) return [];
    const fora = desligadasDe(ctx.perfilId);
    return q.opcoes.filter(o => opcaoValida(o) && o.disponivel).map(o => ({
      id: 'opcao-' + o.id, rotulo: (fora.has(o.id) ? 'Ligar: ' : 'Desligar: ') + o.texto, acesso: 'editarOpcoes',
      fazer: () => { alternarOpcao(ctx.perfilId, o.id); if (ctx.atualizarFaixa) ctx.atualizarFaixa(); },
    }));
  },
  tela(ctx) {
    const { el, figura, botao } = ctx.ui;
    const raiz = el('div', { class: 'escolhas', 'data-teste': 'tela-escolhas' });
    let aberto = null, escolhida = null;
    const marcarAberto = () => {
      if (aberto) telasAbertas.set(ctx.perfilId, { quadroId: aberto, redesenhar: desenhar });
      else telasAbertas.delete(ctx.perfilId);
      if (ctx.atualizarFaixa) ctx.atualizarFaixa();
    };
    const dizer = (texto, cartao) => {
      ctx.falar({ texto, quem: 'lume' });
      if (cartao) ctx.cartaoGrande(cartao);
    };
    const escolher = o => {
      escolhida = o.id;
      dizer(fraseDaEscolha(o.texto), { id: o.id, texto: o.texto, figura: o.figura, tipo: 'outro' });
      // a única ligação: o item do catálogo vira o "Escolhi" do Meu Tesouro (o Tesouro confere se o item existe)
      if (o.itemTesouro) Promise.resolve(ctx.mudarEm('tesouro', 'escolher', { item: o.itemTesouro })).catch(() => {});
      desenhar();
    };
    const cartaoDe = (dataTeste, ref, texto, aoTocar, marcado) => el('button', {
      type: 'button', class: ['cartao-comunicar', marcado && 'escolhida'], 'data-teste': dataTeste, 'aria-pressed': String(!!marcado), onclick: aoTocar,
    }, ref ? figura(ref, texto) : null, el('span', { class: 'rotulo' }, texto));
    function desenhar() {
      const lista = quadrosNaLista(ctx.cfg);
      const q = aberto && lista.find(x => x.id === aberto);
      if (!q) {
        if (aberto) { aberto = null; marcarAberto(); }
        escolhida = null;
        raiz.replaceChildren(el('div', { class: 'grade-cartoes', 'data-teste': 'escolhas-quadros' },
          lista.map(x => cartaoDe('escolhas-quadro-' + x.id, (x.opcoes.find(opcaoValida) || {}).figura, x.titulo || 'Escolher',
            () => { aberto = x.id; escolhida = null; marcarAberto(); desenhar(); }))));
        return;
      }
      raiz.replaceChildren(
        el('h2', {}, q.titulo),
        el('div', { class: [q.arranjo === 'linha' ? 'fila-escolhas' : 'grade-cartoes', 'opcoes-escolhas'], 'data-teste': 'escolhas-opcoes' },
          opcoesVisiveis(q, ctx.perfilId).map(o => cartaoDe('escolhas-opcao-' + o.id, o.figura, o.texto, () => escolher(o), escolhida === o.id))),
        el('div', { class: 'linha-botoes' },
          q.outro ? botao('Outro', () => { escolhida = 'outro'; dizer(FRASE_OUTRO, { id: 'outro', texto: 'Outra coisa', figura: null, tipo: 'outro' }); desenhar(); }, { dataTeste: 'escolhas-outro' }) : null,
          q.naoQuero ? botao('Não quero', () => { escolhida = 'naoQuero'; dizer(FRASE_NAO_QUERO, { id: 'naoQuero', texto: 'Não quero', figura: 'arte:carta-naoobrigado', tipo: 'recusa' }); desenhar(); }, { dataTeste: 'escolhas-nao-quero' }) : null,
          botao('Quadros', () => { aberto = null; escolhida = null; marcarAberto(); desenhar(); }, { dataTeste: 'escolhas-voltar' })));
    }
    desenhar();
    return { raiz, atualizar: desenhar, desmontar: () => { telasAbertas.delete(ctx.perfilId); } };
  },
});
