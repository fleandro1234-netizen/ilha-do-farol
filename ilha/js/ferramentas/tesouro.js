// Meu Tesouro (economia de fichas). Quem dá a ficha é o adulto, segurando o controle na faixa. Retirar ficha nunca é
// automático e vem desligado; só a profissional liga (trava 2). Comunicação, água, descanso, comida e acolhimento
// nunca dependem de ficha. A criança vê a escolha e as fichas; nunca vê alvo, critério nem momento de entrega.
import { definirFerramenta } from './base.js';
import { sanear as sanearPorEsquema } from '../nucleo/sanear.js';
import { fala } from '../nucleo/falas.js';

export const SIMBOLOS_DE_FICHA = ['arte:concha-azul', 'arte:concha-rosa', 'arte:concha-amarela', 'arte:estrela', 'arte:peixe'];
const MIN = 60000;

export const ESQ_ITEM_CATALOGO = {
  t: 'obj', campos: {
    id: { t: 'id', prefixo: 'i' },
    texto: { t: 'texto', max: 40, p: '' },
    figura: { t: 'ref', p: null },
    custo: { t: 'int', min: 1, max: 10, p: 5 },
    disponivel: { t: 'bool', p: true },
    duracaoMin: { t: 'int', min: 0, max: 60, p: 0 },
  },
};

const ESQUEMA = {
  t: 'obj', campos: {
    alvo: { t: 'texto', max: 200, p: '', adulto: true },
    criterio: { t: 'texto', max: 200, p: '', adulto: true },
    momentoEntrega: { t: 'texto', max: 200, p: '', adulto: true },
    fichasPorResposta: { t: 'int', min: 1, max: 3, p: 1, adulto: true },
    meta: { t: 'int', min: 1, max: 10, p: 5 },
    simbolo: { t: 'opcao', v: SIMBOLOS_DE_FICHA, p: 'arte:concha-azul' },
    catalogo: { t: 'lista', item: ESQ_ITEM_CATALOGO, max: 12, p: [] },
    depoisDaTroca: { t: 'opcao', v: ['descontar', 'zerar'], p: 'descontar', adulto: true },
    viradaDoDia: { t: 'opcao', v: ['manter', 'zerar'], p: 'manter', adulto: true },
    permitirRetirar: { t: 'bool', p: false, adulto: true },
  },
};

const itemDe = (cfg, id) => (cfg.catalogo || []).find(i => i.id === id) || null;

export const FERRAMENTA = definirFerramenta({
  id: 'tesouro',
  nome: 'Meu Tesouro',
  arte: 'arte:bau',
  guardaEstado: true,
  aoSair: 'manter',
  esquema: ESQUEMA,
  // o custo vai de 1 até a meta
  sanear(cfg) {
    const s = sanearPorEsquema(ESQUEMA, cfg);
    s.catalogo = s.catalogo.map(i => ({ ...i, custo: Math.min(i.custo, s.meta) }));
    return s;
  },
  mensagens: { 'tesouro-item-sem-texto': 'Há item do catálogo do Meu Tesouro sem texto.' },
  problemas: cfg => (cfg && cfg.catalogo.some(i => !i.texto.trim()) ? ['tesouro-item-sem-texto'] : []),
  estadoInicial: () => ({ saldo: 0, escolhido: null, pendente: false, ultimaFicha: null, ultimaTroca: null }),
  acoes: {
    // no limite de 99 guarda só o que entrou de fato: o Desfazer volta exatamente ao saldo de antes
    darFicha: (e, cfg, { faixaId = null } = {}) => { const saldo = Math.min(99, e.saldo + cfg.fichasPorResposta); return { ...e, saldo, ultimaFicha: { faixaId, quantidade: saldo - e.saldo } }; },
    // desfaz só a última ficha dada na mesma faixa (engano do adulto)
    desfazerFicha: (e, cfg, { faixaId = null } = {}) => (e.ultimaFicha && e.ultimaFicha.faixaId === faixaId
      ? { ...e, saldo: Math.max(0, e.saldo - e.ultimaFicha.quantidade), ultimaFicha: null } : e),
    retirarFicha: (e, cfg) => (cfg.permitirRetirar === true ? { ...e, saldo: Math.max(0, e.saldo - 1), ultimaFicha: null } : e),
    // semCancelarTroca (vindo das Minhas Escolhas): com troca esperando o adulto, nada muda
    escolher: (e, cfg, { item, semCancelarTroca = false }) => {
      if (semCancelarTroca && e.pendente) return e;
      const i = itemDe(cfg, item);
      return i && i.disponivel ? { ...e, escolhido: i.id, pendente: false } : e;
    },
    pedirTroca: (e, cfg) => {
      const i = itemDe(cfg, e.escolhido);
      return i && i.disponivel && e.saldo >= i.custo ? { ...e, pendente: true } : e;
    },
    confirmarTroca: (e, cfg, { agora = 0 } = {}) => {
      const i = itemDe(cfg, e.escolhido);
      if (!e.pendente || !i) return e;
      const saldo = cfg.depoisDaTroca === 'zerar' ? 0 : Math.max(0, e.saldo - i.custo);
      return { ...e, saldo, pendente: false, ultimaFicha: null, ultimaTroca: { item: i.id, quando: agora, tempoComecado: false } };
    },
    marcarTempoComecado: e => (e.ultimaTroca ? { ...e, ultimaTroca: { ...e.ultimaTroca, tempoComecado: true } } : e),
  },
  consultas: {
    item: (e, cfg) => itemDe(cfg, e.escolhido),
    podeTrocar: (e, cfg) => { const i = itemDe(cfg, e.escolhido); return !!(i && i.disponivel && !e.pendente && e.saldo >= i.custo); },
  },
  reconciliar(e, cfg) {
    let n = { ...e };
    if (n.escolhido && !itemDe(cfg, n.escolhido)) n = { ...n, escolhido: null, pendente: false };
    if (n.pendente && !n.escolhido) n.pendente = false;
    if (n.ultimaTroca && !itemDe(cfg, n.ultimaTroca.item)) n.ultimaTroca = null;
    return n;
  },
  viraDia: (e, cfg) => ({ ...e, saldo: cfg.viradaDoDia === 'zerar' ? 0 : e.saldo, ultimaFicha: null, ultimaTroca: null }),

  controlesAdulto(ctx) {
    const e = ctx.estado;
    const cfg = ctx.cfgAdulto;
    const faixa = ctx.faixaId;
    const c = [{ id: 'ficha', rotulo: '+ Ficha', acesso: 'darFicha', fazer: () => ctx.mudar('darFicha') }];
    if (e.ultimaFicha && e.ultimaFicha.faixaId === faixa) c.push({ id: 'desfazer', rotulo: 'Desfazer', acesso: 'darFicha', fazer: () => ctx.mudar('desfazerFicha') });
    if (e.pendente) c.push({ id: 'entreguei', rotulo: 'Entreguei', acesso: 'confirmarTroca', fazer: () => ctx.mudar('confirmarTroca') });
    const troca = e.ultimaTroca && itemDe(cfg, e.ultimaTroca.item);
    if (troca && troca.duracaoMin > 0 && !e.ultimaTroca.tempoComecado) {
      c.push({ id: 'comecar-tempo', rotulo: `Começar o tempo (${troca.duracaoMin} min)`, acesso: 'timer', fazer: async () => {
        const correndo = ctx.consultarEm('tempo', 'correndo');
        if (correndo && !(await ctx.confirmar(`Já tem um tempo correndo, faltam ${Math.ceil(correndo / 1000)} s. Trocar?`))) return;
        await ctx.mudarEm('tempo', 'comecar', { ms: troca.duracaoMin * MIN, origem: { ferramenta: 'tesouro', item: troca.texto } });
        await ctx.mudar('marcarTempoComecado');
      } });
    }
    if (cfg.permitirRetirar) c.push({ id: 'retirar', rotulo: 'Retirar', acesso: 'retirarFicha', fazer: () => ctx.mudar('retirarFicha') });
    return c;
  },

  tela(ctx) {
    const { el, figura, botao, limpar } = ctx.ui;
    const escolhi = el('div', { class: 'tesouro-escolhi', 'data-teste': 'tesouro-escolhi' });
    const fichas = el('div', { class: 'tesouro-fichas', 'data-teste': 'tesouro-fichas', role: 'img' });
    const saldo = el('p', { class: 'tesouro-saldo', 'data-teste': 'tesouro-saldo' });
    const acoes = el('div', { class: 'botoes-tempo' });
    const catalogo = el('div', { class: 'tesouro-catalogo', 'data-teste': 'tesouro-catalogo', hidden: true });
    const raiz = el('div', { class: 'tesouro' }, escolhi, fichas, saldo, acoes, catalogo);
    function abrirCatalogo() {
      limpar(catalogo).append(el('h2', { class: 'pergunta' }, 'O que você escolhe?'),
        el('div', { class: 'grade-cartoes' }, ctx.cfg.catalogo.filter(i => i.disponivel).map(i => el('button', {
          type: 'button', class: ['cartao-comunicar', i.id === ctx.estado.escolhido ? 'escolhido' : null], 'data-teste': 'tesouro-item-' + i.id,
          'aria-current': i.id === ctx.estado.escolhido ? 'true' : undefined,
          onclick: () => { catalogo.hidden = true; ctx.mudar('escolher', { item: i.id }); },
        }, figura(i.figura, i.texto), el('span', { class: 'rotulo' }, i.texto)))),
        botao('Voltar', () => { catalogo.hidden = true; }, { classe: 'botao-p', dataTeste: 'tesouro-catalogo-voltar' }));
      catalogo.hidden = false;
    }
    function desenhar() {
      const e = ctx.estado;
      const meta = ctx.cfg.meta;
      const item = ctx.cfg.catalogo.find(i => i.id === e.escolhido) || null;
      limpar(escolhi);
      if (ctx.cfg.catalogo.length) {
        escolhi.append(el('button', { type: 'button', class: 'tesouro-escolha', 'data-teste': 'tesouro-escolher', onclick: abrirCatalogo },
          el('span', { class: 'rotulo-pequeno' }, 'Escolhi:'),
          item ? figura(item.figura, item.texto) : null,
          el('span', { class: 'rotulo' }, item ? item.texto : 'Tocar para escolher'),
          item && !item.disponivel ? el('span', { class: 'indisponivel' }, 'indisponível agora') : null));
      }
      limpar(fichas).append(...Array.from({ length: meta }, (_, i) => el('span', { class: 'ficha' + (i < e.saldo ? ' cheia' : '') },
        i < e.saldo ? figura(ctx.cfg.simbolo, 'ficha') : null)));
      fichas.setAttribute('aria-label', `${e.saldo} de ${meta} fichas`);
      saldo.textContent = e.saldo > meta ? `${e.saldo} fichas (meta ${meta})` : `${e.saldo} de ${meta}`;
      limpar(acoes);
      if (e.pendente) acoes.append(el('p', { class: 'tempo-recado', 'data-teste': 'tesouro-pendente' }, 'Pedido de troca: o adulto vai entregar.'));
      else if (item && item.disponivel && e.saldo >= item.custo) {
        acoes.append(botao('Quero trocar', () => { ctx.falar(fala('tesouro.trocar')); ctx.mudar('pedirTroca'); }, { classe: 'botao-grande', dataTeste: 'tesouro-trocar' }));
      }
    }
    desenhar();
    return { raiz, atualizar: desenhar };
  },

  editor(ctx) {
    const { el, botao, limpar } = ctx.ui;
    const { campo, escolhaComFiguras } = ctx.campos;
    const raiz = el('section', { class: 'bloco', 'data-teste': 'tesouro-editor' });
    const mudar = fn => ctx.mudar(cfg => fn(cfg));
    const { campoFigura } = ctx.campos;
    let catalogoAtual = structuredClone(ctx.cfg.catalogo);
    let metaAtual = ctx.cfg.meta;
    const desenharCatalogo = () => {
      const catalogo = raiz.querySelector('[data-teste="tesouro-catalogo-editor"]');
      limpar(catalogo);
      catalogoAtual.forEach((item, i) => {
        const mudarItem = (chave, valor) => { item[chave] = valor; mudar(cfg => { cfg.catalogo[i][chave] = valor; }); };
        catalogo.append(el('div', { class: 'cartao-editor', 'data-teste': 'tesouro-item-' + i },
          campo({ rotulo: 'Texto', tipo: 'texto', valor: item.texto, maximo: 40, dataTeste: 'tesouro-item-' + i + '-texto', aoMudar: v => mudarItem('texto', v) }),
          campoFigura({ valor: item.figura, opcoes: ctx.figurasDaIlha, dataTeste: 'tesouro-item-' + i + '-figura', escolherFigura: ctx.escolherFigura, aoMudar: v => mudarItem('figura', v) }),
          campo({ rotulo: 'Custo', tipo: 'numero', valor: item.custo, min: 1, max: ctx.cfg.meta, passo: 1, dataTeste: 'tesouro-item-' + i + '-custo', aoMudar: v => mudarItem('custo', v) }),
          campo({ rotulo: 'Disponível', tipo: 'interruptor', valor: item.disponivel, dataTeste: 'tesouro-item-' + i + '-disponivel', aoMudar: v => mudarItem('disponivel', v) }),
          campo({ rotulo: 'Duração em minutos', tipo: 'numero', valor: item.duracaoMin, min: 0, max: 60, passo: 1, ajuda: '0 = sem tempo; com tempo, a faixa oferece começar o Meu Tempo', dataTeste: 'tesouro-item-' + i + '-duracao', aoMudar: v => mudarItem('duracaoMin', v) }),
          el('div', { class: 'linha-botoes' },
            botao('Remover', () => { catalogoAtual.splice(i, 1); mudar(cfg => { cfg.catalogo.splice(i, 1); }); desenharCatalogo(); }, { dataTeste: 'tesouro-item-' + i + '-remover' }),
            ctx.botaoGuardarModelo ? ctx.botaoGuardarModelo({ modelos: ctx.modelos, tipo: 'itemCatalogo', valor: () => catalogoAtual[i], dataTeste: 'tesouro-item-' + i + '-guardar-modelo' }) : null)));
      });
      if (catalogoAtual.length < 12) catalogo.append(el('div', { class: 'linha-botoes' },
        botao('Adicionar item', () => {
          const novo = { texto: 'Novo item', custo: ctx.cfg.meta, disponivel: true, duracaoMin: 0 };
          catalogoAtual.push(novo); mudar(cfg => { cfg.catalogo.push(novo); }); desenharCatalogo();
        }, { dataTeste: 'tesouro-item-adicionar' }),
        ctx.modelos ? botao('Pôr um modelo', async () => {
          const novo = await ctx.modelos.escolher('itemCatalogo');
          if (!novo || catalogoAtual.length >= 12) return;
          novo.custo = Math.min(novo.custo, metaAtual); // o mesmo teto que o esquema aplica no rascunho
          catalogoAtual.push(novo); mudar(cfg => { cfg.catalogo.push(structuredClone(novo)); }); desenharCatalogo();
        }, { dataTeste: 'tesouro-item-por-modelo' }) : null));
    };
    raiz.append(
      campo({ rotulo: 'Alvo observável', tipo: 'texto', valor: ctx.cfg.alvo, maximo: 200, ajuda: 'Só o adulto vê. Não premie obediência indiscriminada nem parar movimento inofensivo.', dataTeste: 'tesouro-alvo', aoMudar: v => mudar(cfg => { cfg.alvo = v; }) }),
      campo({ rotulo: 'Critério', tipo: 'texto', valor: ctx.cfg.criterio, maximo: 200, ajuda: 'Só o adulto vê.', dataTeste: 'tesouro-criterio', aoMudar: v => mudar(cfg => { cfg.criterio = v; }) }),
      campo({ rotulo: 'Momento de entrega', tipo: 'texto', valor: ctx.cfg.momentoEntrega, maximo: 200, dataTeste: 'tesouro-momentoEntrega', aoMudar: v => mudar(cfg => { cfg.momentoEntrega = v; }) }),
      campo({ rotulo: 'Fichas por resposta', tipo: 'numero', valor: ctx.cfg.fichasPorResposta, min: 1, max: 3, passo: 1, dataTeste: 'tesouro-fichasPorResposta', aoMudar: v => mudar(cfg => { cfg.fichasPorResposta = v; }) }),
      campo({ rotulo: 'Meta de fichas', tipo: 'numero', valor: ctx.cfg.meta, min: 1, max: 10, passo: 1, dataTeste: 'tesouro-meta', aoMudar: v => { metaAtual = v; mudar(cfg => { cfg.meta = v; }); } }),
      el('div', { class: 'campo' }, el('p', {}, 'Símbolo da ficha'), escolhaComFiguras({ nome: 'tesouro-simbolo', dataTeste: 'tesouro-simbolo', valor: ctx.cfg.simbolo,
        opcoes: SIMBOLOS_DE_FICHA.map((valor, i) => ({ valor, figura: valor, rotulo: ['Concha azul', 'Concha rosa', 'Concha amarela', 'Estrela', 'Peixe'][i] })), aoMudar: v => mudar(cfg => { cfg.simbolo = v; }) })),
      el('h3', {}, 'Catálogo de troca'), el('div', { 'data-teste': 'tesouro-catalogo-editor' }),
      campo({ rotulo: 'Depois da troca', tipo: 'opcao', valor: ctx.cfg.depoisDaTroca, dataTeste: 'tesouro-depoisDaTroca', opcoes: [['descontar', 'Descontar o custo e guardar a sobra'], ['zerar', 'Zerar']], aoMudar: v => mudar(cfg => { cfg.depoisDaTroca = v; }) }),
      campo({ rotulo: 'Na virada do dia', tipo: 'opcao', valor: ctx.cfg.viradaDoDia, dataTeste: 'tesouro-viradaDoDia', opcoes: [['manter', 'Manter o saldo'], ['zerar', 'Zerar']], aoMudar: v => mudar(cfg => { cfg.viradaDoDia = v; }) }),
      campo({ rotulo: 'Permitir retirar ficha', tipo: 'interruptor', valor: ctx.cfg.permitirRetirar, dataTeste: 'tesouro-permitirRetirar', ajuda: 'Vem desligado. A especificação pede não retirar fichas por padrão: retirar nunca é automático e nunca é castigo.', aoMudar: v => mudar(cfg => { cfg.permitirRetirar = v; }) }));
    desenharCatalogo();
    return raiz;
  },
});

