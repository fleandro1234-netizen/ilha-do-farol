// Minhas Histórias (histórias visuais): estante com capa e título; cada história tem de 1 a 10 páginas com figura,
// texto de até 200 caracteres e voz. Sem pergunta de prova: a história descreve, acolhe o sentimento e mostra um
// caminho ("posso pedir uma pausa"). Guarda só a página em que cada história parou.
import { definirFerramenta } from './base.js';
import { sanear, novoId } from '../nucleo/sanear.js';
import { gestoDeToque } from '../nucleo/toque.js';
import { falaComVoz, vozComTextoNovo, AVISO_TEXTO_MUDOU } from '../nucleo/voz-chave.js';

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
  editor(ctx) {
    const { el, botao } = ctx.ui;
    const { campo, campoFigura } = ctx.campos;
    const raiz = el('div', { class: 'editor-ferramenta editor-historias', 'data-teste': 'editor-historias' });
    let cfg = structuredClone(ctx.cfg);
    let aberta = null;
    let apagando = null;

    const historiaAberta = () => cfg.historias.find(h => h.id === aberta) || null;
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
    const paginaNova = () => sanear(ESQ_PAGINA, { id: novoId('g'), figura: null, texto: '', voz: 'padrao' });
    const historiaNova = () => sanear(ESQ_HISTORIA, { id: novoId('h'), titulo: 'História nova', capa: null, ativa: true, paginas: [paginaNova()] });
    const alterarHistoria = (i, chave, valor) => guardar(c => { c.historias[i][chave] = valor; });
    let avisoVoz = null; // página cuja gravação saiu porque o texto mudou
    const alterarPagina = (j, chave, valor) => guardar(() => {
      const p = historiaAberta().paginas[j];
      if (chave === 'texto') { const v = vozComTextoNovo(p.voz, p.texto, valor); if (v !== p.voz) { p.voz = v; avisoVoz = p.id; } }
      p[chave] = valor;
    });
    // a gravação pode terminar de salvar depois de um Subir, Descer ou da troca de história: acha a página pelo id
    const mudarVozDaPagina = (id, valor) => guardar(c => {
      avisoVoz = null;
      for (const h of c.historias) for (const p of h.paginas) if (p.id === id) p.voz = valor;
    });

    function desenhar() {
      const h = historiaAberta();
      if (aberta && !h) aberta = null;
      const atual = historiaAberta();
      const conteudo = el('div', { class: 'editor-historias-conteudo' },
        el('p', { class: 'ajuda aviso-lugar', 'data-teste': 'hist-ed-regra' },
          'Escreva como a criança falaria (eu), descreva o que acontece e o que ela pode fazer. Sem perguntas de prova e sem prometer o que ninguém controla.'),
        el('h3', {}, 'Histórias'),
        cfg.historias.map((historia, i) => el('div', { class: 'cartao-editor' },
          campo({ rotulo: 'Título', tipo: 'texto', valor: historia.titulo, maximo: 60, dataTeste: 'hist-ed-titulo-' + i,
            aoMudar: v => alterarHistoria(i, 'titulo', v) }),
          campoFigura({ rotulo: 'Capa', valor: historia.capa, opcoes: ctx.figurasDaIlha, dataTeste: 'hist-ed-capa-' + i,
            escolherFigura: ctx.escolherFigura, aoMudar: v => alterarHistoria(i, 'capa', v) }),
          campo({ rotulo: 'Na estante', tipo: 'interruptor', valor: historia.ativa, dataTeste: 'hist-ed-ativa-' + i,
            aoMudar: v => alterarHistoria(i, 'ativa', v) }),
          el('div', { class: 'linha-botoes' },
            botao('Páginas', () => { aberta = historia.id; apagando = null; redesenharMantendoFoco(); }, { dataTeste: 'hist-ed-abrir-' + i }),
            botao('Subir', () => guardar(c => { [c.historias[i - 1], c.historias[i]] = [c.historias[i], c.historias[i - 1]]; }),
              { dataTeste: 'hist-ed-subir-' + i, desligado: i === 0 }),
            botao('Duplicar', () => guardar(c => {
              const origem = c.historias[i];
              const titulo = Array.from(origem.titulo + ' (cópia)').slice(0, 60).join('');
              const copia = { ...structuredClone(origem), id: novoId('h'), titulo,
                paginas: origem.paginas.map(p => ({ ...structuredClone(p), id: novoId('g') })) };
              c.historias.splice(i + 1, 0, copia);
            }), { dataTeste: 'hist-ed-duplicar-' + i, desligado: cfg.historias.length >= 12 }),
            botao('Apagar', () => { apagando = historia.id; redesenharMantendoFoco(); }, { dataTeste: 'hist-ed-apagar-' + i, classe: 'botao-p perigo' }),
            ctx.botaoGuardarModelo({ modelos: ctx.modelos, tipo: 'historia', valor: () => structuredClone(cfg.historias[i]),
              dataTeste: 'hist-ed-modelo-' + i })),
          apagando === historia.id ? el('div', { class: 'confirmar' },
            botao('Confirmar exclusão', () => guardar(c => {
              c.historias = c.historias.filter(x => x.id !== historia.id);
              if (aberta === historia.id) aberta = null;
              apagando = null;
            }), { dataTeste: 'hist-ed-apagar-confirmar-' + i, classe: 'botao-p perigo' })) : null)),
        atual ? el('div', { class: 'subeditor-ferramenta' },
          el('h3', {}, 'Páginas de ' + atual.titulo),
          atual.paginas.map((pagina, j) => el('div', { class: 'cartao-editor' },
            campoFigura({ valor: pagina.figura, opcoes: ctx.figurasDaIlha, dataTeste: 'hist-ed-pag-figura-' + j,
              escolherFigura: ctx.escolherFigura, aoMudar: v => alterarPagina(j, 'figura', v) }),
            campo({ rotulo: 'Texto', tipo: 'texto', valor: pagina.texto, maximo: 200, dataTeste: 'hist-ed-pag-texto-' + j,
              aoMudar: v => alterarPagina(j, 'texto', v) }),
            el('p', { class: 'ajuda contador-editor', 'data-teste': 'hist-ed-pag-conta-' + j }, Array.from(pagina.texto).length + ' de 200'),
            ctx.campos.campoVoz
              ? ctx.campos.campoVoz({ valor: pagina.voz, dataTeste: 'hist-ed-pag-voz-' + j, textoDoItem: pagina.texto,
                aviso: avisoVoz === pagina.id ? AVISO_TEXTO_MUDOU : '', aoMudar: v => mudarVozDaPagina(pagina.id, v) })
              : campo({ rotulo: 'Voz', tipo: 'opcao', valor: pagina.voz, opcoes: vozOpcoes(pagina.voz), dataTeste: 'hist-ed-pag-voz-' + j,
                aoMudar: v => alterarPagina(j, 'voz', v) }),
            el('div', { class: 'linha-botoes' },
              botao('Subir', () => guardar(() => { const ps = historiaAberta().paginas; [ps[j - 1], ps[j]] = [ps[j], ps[j - 1]]; }),
                { dataTeste: 'hist-ed-pag-subir-' + j, desligado: j === 0 }),
              botao('Descer', () => guardar(() => { const ps = historiaAberta().paginas; [ps[j], ps[j + 1]] = [ps[j + 1], ps[j]]; }),
                { dataTeste: 'hist-ed-pag-descer-' + j, desligado: j === atual.paginas.length - 1 }),
              botao('Tirar', () => guardar(() => { historiaAberta().paginas.splice(j, 1); }),
                { dataTeste: 'hist-ed-pag-tirar-' + j, desligado: atual.paginas.length <= 1 })))),
          botao('Acrescentar página', () => guardar(() => { historiaAberta().paginas.push(paginaNova()); }),
            { dataTeste: 'hist-ed-pag-nova', desligado: atual.paginas.length >= 10 }),
          ctx.blocoImprimir ? ctx.blocoImprimir({ formato: 'historia', titulo: () => 'Minhas Histórias: ' + (historiaAberta() || atual).titulo,
            item: () => historiaAberta(), dataTeste: 'imprimir-historias' }) : null) : null,
        el('div', { class: 'linha-botoes' },
          botao('Nova história', () => {
            const nova = historiaNova();
            guardar(c => { c.historias.push(nova); aberta = nova.id; apagando = null; });
          }, { dataTeste: 'hist-ed-nova', desligado: cfg.historias.length >= 12 }),
          botao('Pôr um modelo', async () => {
            const modelo = await ctx.modelos.escolher('historia');
            if (modelo && cfg.historias.length < 12) guardar(c => { c.historias.push(modelo); aberta = modelo.id; });
          }, { dataTeste: 'hist-ed-por-modelo', desligado: cfg.historias.length >= 12 })),
        el('h3', {}, 'Só para o adulto'),
        campo({ rotulo: 'Orientação ao cuidador', tipo: 'texto', valor: cfg.orientacao, maximo: 500, dataTeste: 'hist-ed-orientacao',
          aoMudar: v => guardar(c => { c.orientacao = v; }) }));
      raiz.replaceChildren(conteudo);
    }

    desenhar();
    return raiz;
  },
  tela(ctx) {
    const { el, figura, botao } = ctx.ui;
    const raiz = el('div', { class: 'historias', 'data-teste': 'tela-historias' });
    // Etapa 6, E4: as opções motoras do perfil valem nos botões de avançar (o toque repetido não pula etapa nem página)
    const gesto = gestoDeToque(ctx.perfil && ctx.perfil.aparencia && ctx.perfil.aparencia.motor, { agora: ctx.agora });
    let aberta = null;
    const ler = p => { const f = falaComVoz(p.texto, p.voz); if (f) ctx.falar(f); };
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
          botao('‹', () => ctx.mudar('irPara', { id: h.id, pagina: i - 1 }), { gesto, dataTeste: 'historias-anterior', desligado: i === 0, ariaLabel: 'Página anterior' }),
          el('span', { class: 'numero-pagina', 'data-teste': 'historias-numero' }, (i + 1) + ' / ' + paginas.length),
          ultima
            ? botao('Fim', () => { ctx.mudar('terminar', { id: h.id }); aberta = null; desenhar(); }, { gesto, dataTeste: 'historias-fim', classe: 'botao-p' })
            : botao('›', () => ctx.mudar('irPara', { id: h.id, pagina: i + 1 }), { gesto, dataTeste: 'historias-proxima', ariaLabel: 'Próxima página' })),
        el('div', { class: 'linha-botoes' },
          botao('Ouvir', () => ler(p), { dataTeste: 'historias-ouvir' }),
          botao('Estante', () => { aberta = null; desenhar(); }, { dataTeste: 'historias-voltar' })));
    }
    desenhar();
    return { raiz, atualizar: desenhar, desmontar: () => gesto.cancelar() };
  },
});
