// Passo a Passo: sequências de etapas para consultar durante a tarefa de verdade (escovar os dentes, lavar as mãos).
// A etapa atual aparece grande e, se a profissional quiser, a fileira das etapas embaixo. "Feito" avança e "Recomeçar"
// volta à primeira. Concluir na tela não prova aprendizado nem independência: nada é contado nem registrado; guarda
// só a etapa atual de cada sequência.
import { definirFerramenta } from './base.js';
import { sanear, novoId } from '../nucleo/sanear.js';
import { gestoDeToque } from '../nucleo/toque.js';
import { falaComVoz, vozComTextoNovo, AVISO_TEXTO_MUDOU } from '../nucleo/voz-chave.js';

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

// Sequências de fábrica com a arte que já existe (a da Oficina dos Passos da 0.4.2). Cada figura vai escrita por
// extenso, com o prefixo da arte: é assim que ferramentas/copiar_arte.mjs acha a figura e a copia para ilha/img.
const FABRICA = [
  ['dentes', 'Escovar os dentes', [['Pôr a pasta na escova', 'arte:passo-dentes-1'], ['Escovar', 'arte:passo-dentes-2'], ['Cuspir', 'arte:passo-dentes-3'], ['Enxaguar', 'arte:passo-dentes-4']]],
  ['maos', 'Lavar as mãos', [['Abrir a torneira', 'arte:passo-maos-1'], ['Molhar as mãos', 'arte:passo-maos-2'], ['Passar sabão', 'arte:passo-maos-3'], ['Esfregar', 'arte:passo-maos-4'], ['Secar', 'arte:passo-maos-5']]],
  ['vestir', 'Vestir', [['Camiseta', 'arte:passo-vestir-1'], ['Bermuda', 'arte:passo-vestir-2'], ['Meias', 'arte:passo-vestir-3'], ['Tênis', 'arte:passo-vestir-4']]],
];
export function sequenciasDeFabrica() {
  return FABRICA.map(([id, nome, etapas]) => sanear(ESQ_SEQUENCIA, {
    id: 'q-' + id, nome, etapas: etapas.map(([texto, arte], i) => ({ id: 't-' + id + '-' + (i + 1), texto, figura: arte })),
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
    // "Feito" avança; na última etapa, volta à primeira (o fim aparece na tela, nada é contado). de = a etapa que a
    // tela mostrava: um segundo toque antes do redesenho chega com a etapa velha e não faz nada.
    feito(e, cfg, { id, de }) {
      const s = acharSeq(cfg, id); if (!s) return e;
      const n = etapasDe(s).length, i = e[id] || 0;
      if (Number.isInteger(de) && de !== i) return e;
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
  editor(ctx) {
    const { el, botao } = ctx.ui;
    const { campo, campoFigura } = ctx.campos;
    const raiz = el('div', { class: 'editor-ferramenta editor-passos', 'data-teste': 'editor-passos' });
    let cfg = structuredClone(ctx.cfg);
    let aberta = null;
    let apagando = null;

    const sequenciaAberta = () => cfg.sequencias.find(s => s.id === aberta) || null;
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
    const vozOpcoes = valor => [['padrao', 'Voz do perfil'], ['calado', 'Sem voz'],
      ...(typeof valor === 'string' && valor.startsWith('midia:') ? [[valor, 'Gravação']] : [])];
    const etapaNova = () => sanear(ESQ_ETAPA, { id: novoId('t'), figura: null, texto: '', voz: 'padrao' });
    const sequenciaNova = () => sanear(ESQ_SEQUENCIA, { id: novoId('q'), nome: 'Sequência nova', etapas: [etapaNova(), etapaNova()] });
    const alterarSequencia = (i, chave, valor) => guardar(c => { c.sequencias[i][chave] = valor; });
    let avisoVoz = null; // etapa cuja gravação saiu porque o texto mudou
    const alterarEtapa = (j, chave, valor) => guardar(() => {
      const e = sequenciaAberta().etapas[j];
      if (chave === 'texto') { const v = vozComTextoNovo(e.voz, e.texto, valor); if (v !== e.voz) { e.voz = v; avisoVoz = e.id; } }
      e[chave] = valor;
    });
    // a gravação pode terminar de salvar depois de um Subir, Descer ou da troca de sequência: acha a etapa pelo id
    const mudarVozDaEtapa = (id, valor) => guardar(c => {
      avisoVoz = null;
      for (const s of c.sequencias) for (const e of s.etapas) if (e.id === id) e.voz = valor;
    });

    function desenhar() {
      const s = sequenciaAberta();
      if (aberta && !s) aberta = null;
      const atual = sequenciaAberta();
      const conteudo = el('div', { class: 'editor-passos-conteudo' },
        el('p', { class: 'ajuda aviso-lugar', 'data-teste': 'passos-ed-regra' },
          'Concluir na tela não prova que a criança aprendeu: nada é contado nem registrado.'),
        el('h3', {}, 'Opções'),
        campo({ rotulo: 'Mostrar', tipo: 'opcao', valor: cfg.mostrar, dataTeste: 'passos-ed-mostrar',
          opcoes: [['fileira', 'A etapa atual e a fileira'], ['atual', 'Só a etapa atual']], aoMudar: v => guardar(c => { c.mostrar = v; }) }),
        campo({ rotulo: 'Permitir pular', tipo: 'interruptor', valor: cfg.permitirPular, dataTeste: 'passos-ed-pular',
          aoMudar: v => guardar(c => { c.permitirPular = v; }) }),
        campo({ rotulo: 'Permitir voltar', tipo: 'interruptor', valor: cfg.permitirVoltar, dataTeste: 'passos-ed-voltar',
          aoMudar: v => guardar(c => { c.permitirVoltar = v; }) }),
        el('h3', {}, 'Sequências'),
        cfg.sequencias.map((sequencia, i) => el('div', { class: 'cartao-editor' },
          campo({ rotulo: 'Nome', tipo: 'texto', valor: sequencia.nome, maximo: 40, dataTeste: 'passos-ed-nome-' + i,
            aoMudar: v => alterarSequencia(i, 'nome', v) }),
          el('div', { class: 'linha-botoes' },
            botao('Etapas', () => { aberta = sequencia.id; apagando = null; redesenharMantendoFoco(); }, { dataTeste: 'passos-ed-abrir-' + i }),
            botao('Subir', () => guardar(c => { [c.sequencias[i - 1], c.sequencias[i]] = [c.sequencias[i], c.sequencias[i - 1]]; }),
              { dataTeste: 'passos-ed-subir-' + i, desligado: i === 0 }),
            botao('Duplicar', () => guardar(c => {
              const origem = c.sequencias[i];
              const copia = { ...structuredClone(origem), id: novoId('q'),
                etapas: origem.etapas.map(t => ({ ...structuredClone(t), id: novoId('t') })) };
              c.sequencias.splice(i + 1, 0, copia);
            }), { dataTeste: 'passos-ed-duplicar-' + i, desligado: cfg.sequencias.length >= 8 }),
            botao('Apagar', () => { apagando = sequencia.id; redesenharMantendoFoco(); }, { dataTeste: 'passos-ed-apagar-' + i, classe: 'botao-p perigo' }),
            ctx.botaoGuardarModelo({ modelos: ctx.modelos, tipo: 'sequencia', valor: () => structuredClone(cfg.sequencias[i]),
              dataTeste: 'passos-ed-modelo-' + i })),
          apagando === sequencia.id ? el('div', { class: 'confirmar' },
            botao('Confirmar exclusão', () => guardar(c => {
              c.sequencias = c.sequencias.filter(x => x.id !== sequencia.id);
              if (aberta === sequencia.id) aberta = null;
              apagando = null;
            }), { dataTeste: 'passos-ed-apagar-confirmar-' + i, classe: 'botao-p perigo' })) : null)),
        atual ? el('div', { class: 'subeditor-ferramenta' },
          el('h3', {}, 'Etapas de ' + atual.nome),
          atual.etapas.map((etapa, j) => el('div', { class: 'cartao-editor' },
            campoFigura({ valor: etapa.figura, opcoes: ctx.figurasDaIlha, dataTeste: 'passos-ed-etapa-figura-' + j,
              escolherFigura: ctx.escolherFigura, aoMudar: v => alterarEtapa(j, 'figura', v) }),
            campo({ rotulo: 'Texto', tipo: 'texto', valor: etapa.texto, maximo: 80, dataTeste: 'passos-ed-etapa-texto-' + j,
              aoMudar: v => alterarEtapa(j, 'texto', v) }),
            ctx.campos.campoVoz
              ? ctx.campos.campoVoz({ valor: etapa.voz, dataTeste: 'passos-ed-etapa-voz-' + j, textoDoItem: etapa.texto,
                aviso: avisoVoz === etapa.id ? AVISO_TEXTO_MUDOU : '', aoMudar: v => mudarVozDaEtapa(etapa.id, v) })
              : campo({ rotulo: 'Voz', tipo: 'opcao', valor: etapa.voz, opcoes: vozOpcoes(etapa.voz), dataTeste: 'passos-ed-etapa-voz-' + j,
                aoMudar: v => alterarEtapa(j, 'voz', v) }),
            el('div', { class: 'linha-botoes' },
              botao('Subir', () => guardar(() => { const es = sequenciaAberta().etapas; [es[j - 1], es[j]] = [es[j], es[j - 1]]; }),
                { dataTeste: 'passos-ed-etapa-subir-' + j, desligado: j === 0 }),
              botao('Descer', () => guardar(() => { const es = sequenciaAberta().etapas; [es[j], es[j + 1]] = [es[j + 1], es[j]]; }),
                { dataTeste: 'passos-ed-etapa-descer-' + j, desligado: j === atual.etapas.length - 1 }),
              botao('Tirar', () => guardar(() => { sequenciaAberta().etapas.splice(j, 1); }),
                { dataTeste: 'passos-ed-etapa-tirar-' + j, desligado: atual.etapas.length <= 2 })))),
          botao('Acrescentar etapa', () => guardar(() => { sequenciaAberta().etapas.push(etapaNova()); }),
            { dataTeste: 'passos-ed-etapa-nova', desligado: atual.etapas.length >= 12 }),
          ctx.blocoImprimir ? ctx.blocoImprimir({ formato: 'sequencia', titulo: () => 'Passo a Passo: ' + (sequenciaAberta() || atual).nome,
            item: () => sequenciaAberta(), dataTeste: 'imprimir-passos' }) : null) : null,
        el('div', { class: 'linha-botoes' },
          botao('Nova sequência', () => {
            const nova = sequenciaNova();
            guardar(c => { c.sequencias.push(nova); aberta = nova.id; apagando = null; });
          }, { dataTeste: 'passos-ed-nova', desligado: cfg.sequencias.length >= 8 }),
          botao('Pôr um modelo', async () => {
            const modelo = await ctx.modelos.escolher('sequencia');
            if (modelo && cfg.sequencias.length < 8) guardar(c => { c.sequencias.push(modelo); aberta = modelo.id; });
          }, { dataTeste: 'passos-ed-por-modelo', desligado: cfg.sequencias.length >= 8 })),
        el('h3', {}, 'Só para o adulto'),
        campo({ rotulo: 'Orientação ao cuidador', tipo: 'texto', valor: cfg.orientacao, maximo: 500, dataTeste: 'passos-ed-orientacao',
          aoMudar: v => guardar(c => { c.orientacao = v; }) }));
      raiz.replaceChildren(conteudo);
    }

    desenhar();
    return raiz;
  },
  tela(ctx) {
    const { el, figura, botao } = ctx.ui;
    const raiz = el('div', { class: 'passos', 'data-teste': 'tela-passos' });
    // Etapa 6, E4: as opções motoras do perfil valem nos botões de avançar (o toque repetido não pula etapa nem página)
    const gesto = gestoDeToque(ctx.perfil && ctx.perfil.aparencia && ctx.perfil.aparencia.motor, { agora: ctx.agora });
    let aberta = null, fim = false;
    const falarEtapa = t => { const f = falaComVoz(t.texto, t.voz); if (f) ctx.falar(f); };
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
          ctx.cfg.permitirVoltar ? botao('‹', () => ctx.mudar('ir', { id: s.id, etapa: i - 1 }), { gesto, dataTeste: 'passos-anterior', desligado: i === 0, ariaLabel: 'Etapa anterior' }) : null,
          el('span', { class: 'numero-pagina', 'data-teste': 'passos-numero' }, (i + 1) + ' / ' + etapas.length),
          ctx.cfg.permitirPular ? botao('›', () => ctx.mudar('ir', { id: s.id, etapa: i + 1 }), { gesto, dataTeste: 'passos-proxima', desligado: i === etapas.length - 1, ariaLabel: 'Próxima etapa' }) : null),
        el('div', { class: 'linha-botoes' },
          botao('Feito', () => { const ultima = i === etapas.length - 1; ctx.mudar('feito', { id: s.id, de: i }); if (ultima) { fim = true; desenhar(); } }, { gesto, dataTeste: 'passos-feito', classe: 'botao-grande' }),
          botao('Ouvir', () => falarEtapa(t), { dataTeste: 'passos-ouvir' }),
          botao('Recomeçar', () => ctx.mudar('recomecar', { id: s.id }), { dataTeste: 'passos-recomecar' }),
          botao('Lista', () => { aberta = null; desenhar(); }, { dataTeste: 'passos-lista-voltar' })),
        // replaceChildren é o do DOM: escreveria "null"; a fileira entra só quando é para mostrar
        ...(ctx.cfg.mostrar === 'fileira' ? [el('ol', { class: 'fileira-etapas', 'data-teste': 'passos-fileira' },
          etapas.map((x, j) => el('li', { class: ['etapa-pequena', j === i && 'atual', j < i && 'antes'], 'aria-current': j === i ? 'step' : null },
            figura(x.figura, x.texto), el('span', { class: 'rotulo' }, x.texto))))] : []));
    }
    desenhar();
    return { raiz, atualizar: desenhar, desmontar: () => gesto.cancelar() };
  },
});
