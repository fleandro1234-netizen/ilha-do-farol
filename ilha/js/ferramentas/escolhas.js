// Minhas Escolhas: quadros de 2 a 6 opções com imagem. A criança toca, ouve "Eu escolho X." e a opção aparece grande;
// pode escolher de novo. "Não quero" é resposta válida. Escolha não é compromisso e preferência não prova reforço.
// Nada vai para a loja: a escolha fica na tela enquanto o app está aberto. A única ligação é com o catálogo do Meu
// Tesouro: a opção ligada a um item vira o "Escolhi" de lá (quem guarda é o Tesouro).
import { definirFerramenta } from './base.js';
import { sanear, novoId } from '../nucleo/sanear.js';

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
// opção só com figura: nada a dizer (a figura aparece grande)
export const fraseDaEscolha = texto => (String(texto).trim() ? 'Eu escolho ' + minuscula(String(texto).trim()) + '.' : '');
export const FRASE_NAO_QUERO = 'Eu não quero.';
export const FRASE_OUTRO = 'Eu quero outra coisa.';

const opcaoValida = o => !!(o.texto.trim() || o.figura);
const contaOpcoes = q => q.opcoes.filter(opcaoValida).length;
const contaDisponiveis = q => q.opcoes.filter(o => opcaoValida(o) && o.disponivel).length;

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
    // conta só o que a criança vê: opção indisponível não vale como opção
    const ruim = q => contaDisponiveis(q) === 0 || (contaDisponiveis(q) === 1 && !q.outro);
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
      id: 'opcao-' + o.id, rotulo: (fora.has(o.id) ? 'Ligar: ' : 'Desligar: ') + (o.texto.trim() || 'opção ' + (q.opcoes.indexOf(o) + 1) + ' (só figura)'),
      acesso: 'editarOpcoes',
      fazer: () => { alternarOpcao(ctx.perfilId, o.id); if (ctx.atualizarFaixa) ctx.atualizarFaixa(); },
    }));
  },
  editor(ctx) {
    const { el, botao } = ctx.ui;
    const { campo, campoFigura } = ctx.campos;
    const raiz = el('div', { class: 'editor-ferramenta editor-escolhas', 'data-teste': 'editor-escolhas' });
    let cfg = structuredClone(ctx.cfg);
    let aberto = null;
    let apagando = null;

    const quadroAberto = () => cfg.quadros.find(q => q.id === aberto) || null;
    const redesenharMantendoFoco = () => {
      const ativo = document.activeElement;
      const dataTeste = ativo && ativo.getAttribute ? ativo.getAttribute('data-teste') : null;
      const inicio = ativo && typeof ativo.selectionStart === 'number' ? ativo.selectionStart : null;
      const fim = ativo && typeof ativo.selectionEnd === 'number' ? ativo.selectionEnd : null;
      desenhar();
      if (!dataTeste) return;
      const novo = raiz.querySelector('[data-teste="' + dataTeste + '"]');
      if (!novo) return;
      novo.focus();
      if (inicio !== null && novo.setSelectionRange) novo.setSelectionRange(inicio, fim);
    };
    const guardar = mutacao => {
      mutacao(cfg);
      const copia = structuredClone(cfg);
      ctx.mudar(atual => Object.assign(atual, copia));
      redesenharMantendoFoco();
    };
    const opcaoNova = () => sanear(ESQ_OPCAO, { id: novoId('o'), texto: '', figura: null, disponivel: true, itemTesouro: null });
    const quadroNovo = () => sanear(ESQ_QUADRO, { id: novoId('k'), titulo: 'Quadro novo', arranjo: 'grade',
      opcoes: [opcaoNova(), opcaoNova()], outro: true, naoQuero: true });
    const alterarQuadro = (i, chave, valor) => guardar(c => { c.quadros[i][chave] = valor; });
    const alterarOpcao = (j, chave, valor) => guardar(() => { quadroAberto().opcoes[j][chave] = valor; });

    function desenhar() {
      const q = quadroAberto();
      if (aberto && !q) aberto = null;
      const atual = quadroAberto();
      const catalogo = ctx.catalogoDoTesouro();
      const conteudo = el('div', { class: 'editor-escolhas-conteudo' },
        el('p', { class: 'ajuda aviso-lugar', 'data-teste': 'esc-ed-regra' },
          'Escolha não é compromisso, e "Não quero" é resposta válida. Preferência não prova que algo funciona como reforço.'),
        el('h3', {}, 'Quadros'),
        cfg.quadros.map((quadro, i) => el('div', { class: 'cartao-editor' },
          campo({ rotulo: 'Título', tipo: 'texto', valor: quadro.titulo, maximo: 40, dataTeste: 'esc-ed-titulo-' + i,
            aoMudar: v => alterarQuadro(i, 'titulo', v) }),
          campo({ rotulo: 'Arranjo', tipo: 'opcao', valor: quadro.arranjo, dataTeste: 'esc-ed-arranjo-' + i,
            opcoes: [['grade', 'Em grade'], ['linha', 'Em linha']], aoMudar: v => alterarQuadro(i, 'arranjo', v) }),
          campo({ rotulo: 'Outro', tipo: 'interruptor', valor: quadro.outro, dataTeste: 'esc-ed-outro-' + i,
            aoMudar: v => alterarQuadro(i, 'outro', v) }),
          campo({ rotulo: 'Não quero', tipo: 'interruptor', valor: quadro.naoQuero, dataTeste: 'esc-ed-nao-quero-' + i,
            aoMudar: v => alterarQuadro(i, 'naoQuero', v) }),
          el('div', { class: 'linha-botoes' },
            botao('Opções', () => { aberto = quadro.id; apagando = null; redesenharMantendoFoco(); }, { dataTeste: 'esc-ed-abrir-' + i }),
            botao('Apagar', () => { apagando = quadro.id; redesenharMantendoFoco(); }, { dataTeste: 'esc-ed-apagar-' + i, classe: 'botao-p perigo' }),
            ctx.botaoGuardarModelo({ modelos: ctx.modelos, tipo: 'quadro', valor: () => structuredClone(cfg.quadros[i]),
              dataTeste: 'esc-ed-modelo-' + i })),
          apagando === quadro.id ? el('div', { class: 'confirmar' },
            botao('Confirmar exclusão', () => guardar(c => {
              c.quadros = c.quadros.filter(x => x.id !== quadro.id);
              if (aberto === quadro.id) aberto = null;
              apagando = null;
            }), { dataTeste: 'esc-ed-apagar-confirmar-' + i, classe: 'botao-p perigo' })) : null)),
        atual ? el('div', { class: 'subeditor-ferramenta' },
          el('h3', {}, 'Opções de ' + atual.titulo),
          atual.opcoes.map((opcao, j) => el('div', { class: 'cartao-editor' },
            campo({ rotulo: 'Texto', tipo: 'texto', valor: opcao.texto, maximo: 40, dataTeste: 'esc-ed-opcao-texto-' + j,
              aoMudar: v => alterarOpcao(j, 'texto', v) }),
            campoFigura({ valor: opcao.figura, opcoes: ctx.figurasDaIlha, dataTeste: 'esc-ed-opcao-figura-' + j,
              escolherFigura: ctx.escolherFigura, aoMudar: v => alterarOpcao(j, 'figura', v) }),
            campo({ rotulo: 'Disponível', tipo: 'interruptor', valor: opcao.disponivel, dataTeste: 'esc-ed-opcao-disponivel-' + j,
              aoMudar: v => alterarOpcao(j, 'disponivel', v) }),
            catalogo.length ? campo({ rotulo: 'Item do Meu Tesouro', tipo: 'opcao', valor: opcao.itemTesouro || '',
              dataTeste: 'esc-ed-opcao-tesouro-' + j, opcoes: [['', 'Nenhum'], ...catalogo.map(i => [i.id, i.texto])],
              aoMudar: v => alterarOpcao(j, 'itemTesouro', v || null) }) : null,
            botao('Tirar', () => guardar(() => { quadroAberto().opcoes.splice(j, 1); }),
              { dataTeste: 'esc-ed-opcao-tirar-' + j, desligado: atual.opcoes.length <= 2 }))),
          botao('Acrescentar opção', () => guardar(() => { quadroAberto().opcoes.push(opcaoNova()); }),
            { dataTeste: 'esc-ed-opcao-nova', desligado: atual.opcoes.length >= 6 })) : null,
        el('div', { class: 'linha-botoes' },
          botao('Novo quadro', () => {
            const novo = quadroNovo();
            guardar(c => { c.quadros.push(novo); aberto = novo.id; apagando = null; });
          }, { dataTeste: 'esc-ed-novo', desligado: cfg.quadros.length >= 8 }),
          botao('Pôr um modelo', async () => {
            const modelo = await ctx.modelos.escolher('quadro');
            if (modelo && cfg.quadros.length < 8) guardar(c => { c.quadros.push(modelo); aberto = modelo.id; });
          }, { dataTeste: 'esc-ed-por-modelo', desligado: cfg.quadros.length >= 8 })),
        el('h3', {}, 'Só para o adulto'),
        campo({ rotulo: 'Orientação ao cuidador', tipo: 'texto', valor: cfg.orientacao, maximo: 500, dataTeste: 'esc-ed-orientacao',
          aoMudar: v => guardar(c => { c.orientacao = v; }) }));
      raiz.replaceChildren(conteudo);
    }

    desenhar();
    return raiz;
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
      if (texto) ctx.falar({ texto, quem: 'lume' });
      if (cartao) ctx.cartaoGrande(cartao);
    };
    const escolher = o => {
      escolhida = o.id;
      dizer(fraseDaEscolha(o.texto), { id: o.id, texto: o.texto, figura: o.figura, tipo: 'outro' });
      // a única ligação: o item do catálogo vira o "Escolhi" do Meu Tesouro (o Tesouro confere se o item existe)
      // uma troca que espera o adulto no Tesouro não é cancelada por aqui
      if (o.itemTesouro) Promise.resolve(ctx.mudarEm('tesouro', 'escolher', { item: o.itemTesouro, semCancelarTroca: true })).catch(() => {});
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
