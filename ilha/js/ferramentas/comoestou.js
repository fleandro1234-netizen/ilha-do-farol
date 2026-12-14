// Como Estou (apoio à regulação): a criança toca como está, a Ilha fala "Eu estou X." (um molde só, sem elogio nem
// lamento) e mostra o que pode ajudar. Nada é gravado: o que a criança escolheu e o que o adulto observou valem só
// enquanto a tela está aberta e aparecem só na faixa do adulto, nunca na frase falada. Este módulo não abre outra
// ferramenta nem lê o estado de nenhuma.
import { definirFerramenta } from './base.js';
import { gestoDeToque } from '../nucleo/toque.js';
import { sanear, novoId } from '../nucleo/sanear.js';
import { sanearVozDoCartao } from '../nucleo/cartao.js';
import { falaComVoz, vozComTextoNovo, AVISO_TEXTO_MUDOU } from '../nucleo/voz-chave.js';

const CORES = ['nenhuma', 'azul', 'verde', 'amarelo', 'vermelho'];
const ID = /^[A-Za-z0-9_-]{1,40}$/;

const ESQ_ESTADO = {
  t: 'obj', campos: {
    id: { t: 'id', prefixo: 'e' },
    palavra: { t: 'texto', max: 24, p: '' },
    figura: { t: 'ref', p: null },
    cor: { t: 'opcao', v: CORES, p: 'nenhuma' },
    // voz do estado: 'padrao' (voz do perfil), 'calado' (sem voz) ou 'midia:<id>' (gravação do adulto)
    voz: { t: 'fn', sanear: sanearVozDoCartao, p: 'padrao' },
  },
};

// estratégia geral (estados vazio) ou só para alguns estados
export const ESQ_ESTRATEGIA = {
  t: 'obj', campos: {
    id: { t: 'id', prefixo: 's' },
    texto: { t: 'texto', max: 40, p: '' },
    figura: { t: 'ref', p: null },
    estados: { t: 'fn', sanear: v => (Array.isArray(v) ? [...new Set(v.filter(x => typeof x === 'string' && ID.test(x)))].slice(0, 8) : []), p: [] },
    voz: { t: 'fn', sanear: sanearVozDoCartao, p: 'padrao' },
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
  editor(ctx) {
    const { el, botao } = ctx.ui;
    const { campo, campoFigura } = ctx.campos;
    const raiz = el('div', { class: 'editor-ferramenta editor-comoestou', 'data-teste': 'editor-comoestou' });
    let cfg = structuredClone(ctx.cfg);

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
    // item cuja gravação saiu porque a palavra (ou o texto) mudou: mostra o aviso até a próxima mudança
    let avisoVoz = null;
    const alterarEstado = (i, chave, valor) => guardar(c => {
      const e = c.estados[i];
      if (chave === 'palavra') {
        const v = vozComTextoNovo(e.voz, fraseDoEstado(e), fraseDoEstado({ ...e, palavra: valor }));
        if (v !== e.voz) { e.voz = v; avisoVoz = e.id; }
      }
      e[chave] = valor;
    });
    const alterarEstrategia = (i, chave, valor) => guardar(c => {
      const s = c.estrategias[i];
      if (chave === 'texto') {
        const v = vozComTextoNovo(s.voz, s.texto, valor);
        if (v !== s.voz) { s.voz = v; avisoVoz = s.id; }
      }
      s[chave] = valor;
    });
    // a gravação pode terminar depois de um Subir ou Tirar: o item é achado pelo id, não pelo índice
    const mudarVozDoEstado = (id, valor) => guardar(c => { avisoVoz = null; const e = c.estados.find(x => x.id === id); if (e) e.voz = valor; });
    const mudarVozDaEstrategia = (id, valor) => guardar(c => { avisoVoz = null; const s = c.estrategias.find(x => x.id === id); if (s) s.voz = valor; });
    const vozOpcoes = valor => [['padrao', 'Voz do perfil'], ['calado', 'Sem voz'],
      ...(/^midia:/.test(valor) ? [[valor, 'Gravação']] : [])];
    const AJUDA_VOZ = 'Grave a frase que a criança diz ao tocar, por exemplo: Eu estou calmo.';
    const AJUDA_VOZ_ESTRATEGIA = 'Grave a frase que a criança diz ao tocar, por exemplo: Beber água.';
    const campoDeVoz = (item, dataTeste, ajuda, aoMudar) => ctx.campos.campoVoz
      ? ctx.campos.campoVoz({ valor: item.voz, dataTeste, ajuda, aviso: avisoVoz === item.id ? AVISO_TEXTO_MUDOU : '', aoMudar,
        textoDoItem: item.texto || item.palavra || '' })
      : campo({ rotulo: 'Voz', tipo: 'opcao', valor: item.voz, opcoes: vozOpcoes(item.voz), dataTeste, ajuda, aoMudar });

    function desenhar() {
      const conteudo = el('div', { class: 'editor-comoestou-conteudo' },
        el('h3', {}, 'Estados'),
        cfg.estados.map((estado, i) => el('div', { class: 'cartao-editor' },
          campo({ rotulo: 'Palavra', tipo: 'texto', valor: estado.palavra, maximo: 24, dataTeste: 'ce-ed-palavra-' + i,
            aoMudar: v => alterarEstado(i, 'palavra', v) }),
          campoFigura({ valor: estado.figura, opcoes: ctx.figurasDaIlha, dataTeste: 'ce-ed-figura-' + i,
            escolherFigura: ctx.escolherFigura, aoMudar: v => alterarEstado(i, 'figura', v) }),
          campo({ rotulo: 'Cor', tipo: 'opcao', valor: estado.cor, dataTeste: 'ce-ed-cor-' + i,
            opcoes: [['nenhuma', 'Nenhuma'], ['azul', 'Azul'], ['verde', 'Verde'], ['amarelo', 'Amarelo'], ['vermelho', 'Vermelho']],
            aoMudar: v => alterarEstado(i, 'cor', v) }),
          campoDeVoz(estado, 'ce-ed-voz-' + i, AJUDA_VOZ, v => mudarVozDoEstado(estado.id, v)),
          el('div', { class: 'linha-botoes' },
            botao('Subir', () => guardar(c => { [c.estados[i - 1], c.estados[i]] = [c.estados[i], c.estados[i - 1]]; }),
              { dataTeste: 'ce-ed-subir-' + i, desligado: i === 0 }),
            botao('Tirar', () => guardar(c => {
              const id = c.estados[i].id;
              c.estados.splice(i, 1);
              c.estrategias.forEach(s => { s.estados = s.estados.filter(x => x !== id); });
            }), { dataTeste: 'ce-ed-tirar-' + i, desligado: cfg.estados.length <= 2 })))),
        botao('Acrescentar estado', () => guardar(c => {
          c.estados.push(sanear(ESQ_ESTADO, { id: novoId('e'), palavra: 'Estado novo', figura: null, cor: 'nenhuma' }));
        }), { dataTeste: 'ce-ed-novo-estado', desligado: cfg.estados.length >= 8 }),
        el('h3', {}, 'Estratégias'),
        cfg.estrategias.map((estrategia, i) => el('div', { class: 'cartao-editor' },
          campo({ rotulo: 'Texto', tipo: 'texto', valor: estrategia.texto, maximo: 40, dataTeste: 'ce-ed-estr-texto-' + i,
            aoMudar: v => alterarEstrategia(i, 'texto', v) }),
          campoFigura({ valor: estrategia.figura, opcoes: ctx.figurasDaIlha, dataTeste: 'ce-ed-estr-figura-' + i,
            escolherFigura: ctx.escolherFigura, aoMudar: v => alterarEstrategia(i, 'figura', v) }),
          campoDeVoz(estrategia, 'ce-ed-estr-voz-' + i, AJUDA_VOZ_ESTRATEGIA, v => mudarVozDaEstrategia(estrategia.id, v)),
          el('strong', {}, 'Para quais estados'),
          el('p', { class: 'ajuda' }, 'Nenhuma marcada significa que vale para todos os estados.'),
          el('div', { class: 'ce-estados-estrategia' }, cfg.estados.map(estado =>
            campo({ rotulo: estado.palavra, tipo: 'interruptor', valor: estrategia.estados.includes(estado.id),
              dataTeste: 'ce-ed-estr-' + i + '-estado-' + estado.id, aoMudar: v => alterarEstrategia(i, 'estados',
                v ? [...new Set([...estrategia.estados, estado.id])] : estrategia.estados.filter(x => x !== estado.id)) }))),
          el('div', { class: 'linha-botoes' },
            botao('Tirar', () => guardar(c => { c.estrategias.splice(i, 1); }), { dataTeste: 'ce-ed-estr-tirar-' + i }),
            ctx.botaoGuardarModelo({ modelos: ctx.modelos, tipo: 'estrategia', valor: () => structuredClone(cfg.estrategias[i]),
              dataTeste: 'ce-ed-estr-modelo-' + i })))),
        el('div', { class: 'linha-botoes' },
          botao('Acrescentar estratégia', () => guardar(c => {
            c.estrategias.push(sanear(ESQ_ESTRATEGIA, { id: novoId('s'), texto: 'Estratégia nova', figura: null, estados: [] }));
          }), { dataTeste: 'ce-ed-nova-estrategia', desligado: cfg.estrategias.length >= 12 }),
          botao('Pôr um modelo', async () => {
            const modelo = await ctx.modelos.escolher('estrategia');
            if (modelo && cfg.estrategias.length < 12) guardar(c => { c.estrategias.push(modelo); });
          }, { dataTeste: 'ce-ed-por-modelo', desligado: cfg.estrategias.length >= 12 })),
        el('h3', {}, 'Só para o adulto'),
        campo({ rotulo: 'Co-regulação', tipo: 'texto', valor: cfg.coregulacao, maximo: 500, dataTeste: 'ce-ed-coregulacao',
          ajuda: 'Como o adulto ajuda a criança a se acalmar. A família lê na área dela; nunca aparece na tela da criança.',
          aoMudar: v => guardar(c => { c.coregulacao = v; }) }));
      raiz.replaceChildren(conteudo);
    }

    desenhar();
    return raiz;
  },
  tela(ctx) {
    const { el, figura, botao } = ctx.ui;
    let escolhido = null;
    // Etapa 6, E4: as opções motoras do perfil valem aqui (um gesto por tela: o toque repetido vale entre os cartões)
    const gesto = gestoDeToque(ctx.perfil && ctx.perfil.aparencia && ctx.perfil.aparencia.motor, { agora: ctx.agora });
    const raiz = el('div', { class: 'comoestou', 'data-teste': 'tela-comoestou' });
    const cartao = (dataTeste, ref, texto, aoTocar, classe) => el('button', { type: 'button', class: ['cartao-comunicar', classe], 'data-teste': dataTeste, ...gesto.props(aoTocar) },
      figura(ref, texto), el('span', { class: 'rotulo' }, texto));
    const escolher = e => {
      escolhido = e;
      const fala = falaComVoz(fraseDoEstado(e), e.voz);
      if (fala) ctx.falar(fala);
      marcar(ctx.perfilId, 'crianca', e.id);
      if (ctx.atualizarFaixa) ctx.atualizarFaixa();
      desenhar();
    };
    const ajudar = s => {
      const fala = falaComVoz(s.texto, s.voz);
      if (fala) ctx.falar(fala);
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
      // o replaceChildren do navegador escreveria "null": só os nós que existem
      raiz.replaceChildren(...[
        el('div', { class: ['comoestou-escolhido', escolhido.cor !== 'nenhuma' && 'cor-' + escolhido.cor], 'data-teste': 'comoestou-escolhido' }, figura(escolhido.figura, escolhido.palavra), el('span', { class: 'rotulo' }, escolhido.palavra)),
        lista.length ? el('h2', { class: 'pergunta' }, 'O que pode me ajudar?') : null,
        lista.length ? el('div', { class: 'grade-cartoes', 'data-teste': 'comoestou-estrategias' }, lista.map(s => cartao('comoestou-estrategia-' + s.id, s.figura, s.texto, () => ajudar(s)))) : null,
        el('div', { class: 'linha-botoes centro' }, botao('Voltar', () => { escolhido = null; desenhar(); }, { dataTeste: 'comoestou-voltar' })),
      ].filter(Boolean));
    }
    desenhar();
    return { raiz, desmontar: () => { gesto.cancelar(); esquecerMarcas(ctx.perfilId); } };
  },
});
