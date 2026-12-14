// Meu Tempo (timer visual). O relógio guarda início, duração, pausas e extensões; o restante é calculado.
// O fim sinaliza mudança: não obriga a terminar a tarefa, não tira ficha, não fecha o Comunicar, nada de alarme alto
// ou repetido; sempre dá para parar. Som e fala só quando a mudança de fase aconteceu entre dois tiques com menos de
// 2 s entre eles (depois de o aparelho suspender o app, nada toca atrasado).
import { definirFerramenta } from './base.js';
import { novoTimer, pausar, continuar, estender, parar, restanteMs, fase } from '../nucleo/relogio.js';
import { fala, falaDeTexto, MOLDES } from '../nucleo/falas.js';

const MIN = 60000;
const avisoMs = cfg => (cfg.avisoMin || 0) * MIN;

export function formatarRestante(ms) {
  const s = Math.ceil(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}
function falarDuracao(ms) {
  const s = Math.ceil(ms / 1000), m = Math.floor(s / 60), r = s % 60;
  return [m ? `${m} min` : '', r ? `${r} s` : ''].filter(Boolean).join(' ') || '0 s';
}

// Mudou de fase para 'aviso' ou 'acabou' entre dois tiques próximos (menos de 2 s): toca uma vez.
export function deveSoar(t, anterior, agora, aviso) {
  if (!t || anterior === null || anterior === undefined) return null;
  const antes = fase(t, anterior, aviso), depois = fase(t, agora, aviso);
  if (antes === depois || (depois !== 'aviso' && depois !== 'acabou')) return null;
  return agora - anterior < 2000 ? depois : null;
}

const temTimer = e => !!(e && e.timer && !e.timer.parado);

export const FERRAMENTA = definirFerramenta({
  id: 'tempo',
  nome: 'Meu Tempo',
  arte: 'arte:ferr-tempo',
  guardaEstado: true,
  aoSair: 'manter',
  esquema: {
    t: 'obj', campos: {
      duracaoPadraoMin: { t: 'int', min: 1, max: 60, p: 5 },
      atalhosMin: { t: 'lista', item: { t: 'int', min: 1, max: 60 }, max: 4, p: [1, 2, 5, 10] },
      forma: { t: 'opcao', v: ['circulo', 'barra'], p: 'circulo' },
      avisoMin: { t: 'int', min: 0, max: 2, p: 1 },
      som: { t: 'opcao', v: ['desligado', 'suave'], p: 'suave' },
      vibrar: { t: 'bool', p: false },
      criancaControla: { t: 'bool', p: false },
      extensao: { t: 'obj', campos: { minutos: { t: 'int', min: 1, max: 10, p: 2 }, vezes: { t: 'int', min: 0, max: 5, p: 2 }, crianca: { t: 'bool', p: false } } },
      aoSair: { t: 'opcao', v: ['continua', 'pausa'], p: 'continua' },
    },
  },
  // aba do Meu Tempo no editor: tudo o que o esquema guarda ganha um campo
  editor(ctx) {
    const { el } = ctx.ui;
    const { campo } = ctx.campos;
    const c = ctx.cfg;
    const mudar = fn => ctx.mudar(fn);
    const atalhos = [...c.atalhosMin];
    const salvarAtalhos = () => mudar(cfg => { cfg.atalhosMin = atalhos.filter(n => n > 0); });
    return el('div', { class: 'editor-ferramenta', 'data-teste': 'tempo-editor' },
      campo({ rotulo: 'Duração quando ninguém escolhe (min)', tipo: 'numero', valor: c.duracaoPadraoMin, min: 1, max: 60, passo: 1, sufixo: 'min', dataTeste: 'tempo-duracao', aoMudar: v => mudar(cfg => { cfg.duracaoPadraoMin = v; }) }),
      el('h3', {}, 'Atalhos na faixa do adulto'),
      el('p', { class: 'ajuda' }, 'Até 4 botões "Começar". 0 tira o atalho; sem nenhum, a faixa oferece a duração acima.'),
      ...[0, 1, 2, 3].map(i => campo({ rotulo: 'Atalho ' + (i + 1) + ' (min)', tipo: 'numero', valor: atalhos[i] || 0, min: 0, max: 60, passo: 1, sufixo: 'min', dataTeste: 'tempo-atalho-' + i, aoMudar: v => { atalhos[i] = v; salvarAtalhos(); } })),
      campo({ rotulo: 'Formato', tipo: 'opcao', valor: c.forma, opcoes: [['circulo', 'Círculo'], ['barra', 'Barra']], dataTeste: 'tempo-forma', aoMudar: v => mudar(cfg => { cfg.forma = v; }) }),
      campo({ rotulo: 'Aviso antes do fim', tipo: 'opcao', valor: String(c.avisoMin), opcoes: [['0', 'Sem aviso'], ['1', '1 minuto antes'], ['2', '2 minutos antes']], dataTeste: 'tempo-aviso', aoMudar: v => mudar(cfg => { cfg.avisoMin = Number(v); }) }),
      campo({ rotulo: 'Som no aviso e no fim', tipo: 'opcao', valor: c.som, opcoes: [['suave', 'Som suave, uma vez'], ['desligado', 'Sem som']], dataTeste: 'tempo-som', aoMudar: v => mudar(cfg => { cfg.som = v; }) }),
      campo({ rotulo: 'Vibrar no aviso e no fim', tipo: 'interruptor', valor: c.vibrar, ajuda: 'Só nos aparelhos que vibram (o iPad não vibra).', dataTeste: 'tempo-vibrar', aoMudar: v => mudar(cfg => { cfg.vibrar = v; }) }),
      campo({ rotulo: 'A criança pode pausar e parar', tipo: 'interruptor', valor: c.criancaControla, ajuda: 'Desligado: só o adulto pausa e para, pela faixa.', dataTeste: 'tempo-crianca-controla', aoMudar: v => mudar(cfg => { cfg.criancaControla = v; }) }),
      el('h3', {}, 'Mais tempo'),
      campo({ rotulo: 'Minutos a cada vez (min)', tipo: 'numero', valor: c.extensao.minutos, min: 1, max: 10, passo: 1, sufixo: 'min', dataTeste: 'tempo-extensao-minutos', aoMudar: v => mudar(cfg => { cfg.extensao.minutos = v; }) }),
      campo({ rotulo: 'Quantas vezes', tipo: 'numero', valor: c.extensao.vezes, min: 0, max: 5, passo: 1, dataTeste: 'tempo-extensao-vezes', aoMudar: v => mudar(cfg => { cfg.extensao.vezes = v; }) }),
      campo({ rotulo: 'A criança estende sozinha', tipo: 'interruptor', valor: c.extensao.crianca, ajuda: 'Desligado: o pedido "Mais tempo" chega ao adulto, que libera pela faixa.', dataTeste: 'tempo-extensao-crianca', aoMudar: v => mudar(cfg => { cfg.extensao.crianca = v; }) }),
      campo({ rotulo: 'Ao sair da tela do Meu Tempo', tipo: 'opcao', valor: c.aoSair, opcoes: [['continua', 'O tempo continua correndo'], ['pausa', 'O tempo pausa']], dataTeste: 'tempo-ao-sair', aoMudar: v => mudar(cfg => { cfg.aoSair = v; }) }));
  },
  estadoInicial: () => ({ timer: null, pedido: false }),
  acoes: {
    // troca o que houver: a tela pergunta "Trocar?" antes, quando consultas.correndo não é null
    comecar: (e, cfg, { ms, origem = null, agora }) => ({ ...e, timer: novoTimer(Math.max(1000, ms || cfg.duracaoPadraoMin * MIN), agora, origem), pedido: false }),
    pausar: (e, cfg, { agora }) => (temTimer(e) ? { ...e, timer: pausar(e.timer, agora) } : e),
    continuar: (e, cfg, { agora }) => (temTimer(e) ? { ...e, timer: continuar(e.timer, agora) } : e),
    estender: (e, cfg, { ms }) => (temTimer(e) ? { ...e, timer: estender(e.timer, ms || cfg.extensao.minutos * MIN), pedido: false } : e),
    parar: e => (e.timer ? { ...e, timer: parar(e.timer), pedido: false } : e),
    pedirMaisTempo: (e, cfg) => {
      if (!temTimer(e)) return e;
      if (cfg.extensao.crianca && e.timer.extensoes < cfg.extensao.vezes) {
        return { ...e, timer: estender(e.timer, cfg.extensao.minutos * MIN), pedido: false };
      }
      return { ...e, pedido: true }; // vai para o adulto liberar
    },
  },
  consultas: {
    correndo: (e, cfg, { agora }) => {
      if (!temTimer(e)) return null;
      const r = restanteMs(e.timer, agora);
      return r > 0 ? r : null;
    },
    fase: (e, cfg, { agora }) => (e && e.timer ? fase(e.timer, agora, avisoMs(cfg)) : 'parado'),
  },
  // sair da ferramenta (não abrir o Comunicar por cima) pausa, se o perfil pediu
  aoSairDaTela(ctx) {
    if (ctx.cfg.aoSair === 'pausa' && ['correndo', 'aviso'].includes(ctx.consultar('fase'))) return ctx.mudar('pausar');
    return null;
  },
  // chamado a cada tique em qualquer tela, com a ferramenta aberta ou não
  // "Sem som" cala o som e as falas do aviso e do fim; a legenda continua (falarMudo mostra o texto sem voz).
  aoTiqueSempre({ estado, cfg, agora, anterior, falar, falarMudo, somSuave }) {
    if (!temTimer(estado)) return;
    const mudou = deveSoar(estado.timer, anterior, agora, avisoMs(cfg));
    if (!mudou) return;
    const dizer = cfg.som === 'suave' ? falar : (falarMudo || (() => {}));
    if (cfg.som === 'suave') somSuave();
    if (cfg.vibrar && globalThis.navigator && typeof navigator.vibrate === 'function') navigator.vibrate(200);
    if (mudou === 'aviso') dizer(fala('tempo.falta'));
    if (mudou === 'acabou') {
      dizer(fala('tempo.acabou'));
      const proximo = estado.timer.origem && estado.timer.origem.proximo;
      if (proximo) setTimeout(() => dizer(falaDeTexto(MOLDES.agora(proximo))), 1600);
    }
  },
  controlesAdulto(ctx) {
    const f = ctx.consultar('fase');
    const cfg = ctx.cfgAdulto;
    const c = [];
    if (f === 'parado' || f === 'acabou') {
      for (const m of (cfg.atalhosMin.length ? cfg.atalhosMin : [cfg.duracaoPadraoMin])) c.push({ id: 'comecar-' + m, rotulo: `Começar ${m} min`, acesso: 'timer', fazer: () => ctx.mudar('comecar', { ms: m * MIN }) });
    } else {
      if (f === 'pausado') c.push({ id: 'continuar', rotulo: 'Continuar', acesso: 'pausarPararTimer', fazer: () => ctx.mudar('continuar') });
      else c.push({ id: 'pausar', rotulo: 'Pausar', acesso: 'pausarPararTimer', fazer: () => ctx.mudar('pausar') });
      c.push({ id: 'estender', rotulo: (ctx.estado.pedido ? 'Liberar ' : 'Mais ') + cfg.extensao.minutos + ' min', acesso: 'timer', fazer: () => ctx.mudar('estender') });
      c.push({ id: 'parar', rotulo: 'Parar', acesso: 'pausarPararTimer', fazer: () => ctx.mudar('parar') });
    }
    return c;
  },
  tela(ctx) {
    const { el, botao } = ctx.ui;
    const NS = 'http://www.w3.org/2000/svg';
    const anel = document.createElementNS(NS, 'svg');
    anel.setAttribute('viewBox', '0 0 120 120');
    anel.setAttribute('class', 'tempo-anel');
    anel.setAttribute('aria-hidden', 'true');
    const fundo = document.createElementNS(NS, 'circle');
    const arco = document.createElementNS(NS, 'circle');
    for (const c of [fundo, arco]) { c.setAttribute('cx', '60'); c.setAttribute('cy', '60'); c.setAttribute('r', '52'); }
    fundo.setAttribute('class', 'tempo-fundo');
    arco.setAttribute('class', 'tempo-arco');
    anel.append(fundo, arco);
    const CIRC = 2 * Math.PI * 52;
    arco.setAttribute('stroke-dasharray', String(CIRC));
    const barra = el('div', { class: 'tempo-barra', 'aria-hidden': 'true' }, el('div', { class: 'tempo-barra-cheia' }));
    const numero = el('p', { class: 'tempo-numero', 'data-teste': 'tempo-restante', role: 'timer', 'aria-live': 'off' }, '');
    const recado = el('p', { class: 'tempo-recado', 'data-teste': 'tempo-recado', 'aria-live': 'polite' }, '');
    const botoes = el('div', { class: 'botoes-tempo' });
    const raiz = el('div', { class: 'tempo forma-' + ctx.cfg.forma, 'data-teste': 'tela-tempo' },
      el('div', { class: 'tempo-visual' }, ctx.cfg.forma === 'barra' ? barra : anel, numero), recado, botoes);
    let ultimaFase = null;
    function desenhar() {
      const e = ctx.estado;
      const agora = ctx.agora();
      const f = e && e.timer ? fase(e.timer, agora, avisoMs(ctx.cfg)) : 'parado';
      const total = e && e.timer ? e.timer.duracaoMs + e.timer.extensoesMs : 1;
      const r = e && e.timer && !e.timer.parado ? restanteMs(e.timer, agora) : 0;
      const parte = Math.max(0, Math.min(1, r / total));
      arco.setAttribute('stroke-dashoffset', String(CIRC * (1 - parte)));
      barra.firstChild.style.setProperty('--parte', String(parte));
      numero.textContent = f === 'parado' ? '' : formatarRestante(r);
      numero.setAttribute('aria-label', f === 'parado' ? 'Sem tempo correndo' : 'Faltam ' + falarDuracao(r));
      raiz.dataset.fase = f;
      if (f !== ultimaFase) {
        ultimaFase = f;
        const proximo = e && e.timer && e.timer.origem && e.timer.origem.proximo;
        recado.textContent = f === 'acabou' ? (proximo ? `Acabou o tempo. Agora: ${proximo}` : 'Acabou o tempo.')
          : f === 'pausado' ? 'Pausado.' : f === 'parado' ? 'Sem tempo correndo.' : e.pedido ? 'Pedido de mais tempo enviado.' : '';
        ctx.ui.limpar(botoes);
        if (f === 'correndo' || f === 'aviso') {
          botoes.append(botao('Mais tempo', () => { ctx.falar(fala('tempo.pedido')); ctx.mudar('pedirMaisTempo'); }, { classe: 'botao-grande', dataTeste: 'tempo-mais' }));
          if (ctx.pode('pausarPararTimer')) {
            botoes.append(botao('Pausar', () => ctx.mudar('pausar'), { classe: 'botao-grande', dataTeste: 'tempo-pausar' }),
              botao('Parar', () => ctx.mudar('parar'), { classe: 'botao-grande', dataTeste: 'tempo-parar' }));
          }
        } else if (f === 'pausado' && ctx.pode('pausarPararTimer')) {
          botoes.append(botao('Continuar', () => ctx.mudar('continuar'), { classe: 'botao-grande', dataTeste: 'tempo-continuar' }));
        }
      } else if (e && e.pedido && (f === 'correndo' || f === 'aviso')) recado.textContent = 'Pedido de mais tempo enviado.';
    }
    desenhar();
    return { raiz, atualizar() { ultimaFase = null; desenhar(); }, aoTique: desenhar };
  },
});
