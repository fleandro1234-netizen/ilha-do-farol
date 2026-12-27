// Minha Rotina: modelos por ambiente e dia da semana; sem certo e errado. Item não feito não vira erro nem pendência.
// Mexer na rotina não reinicia o Meu Tempo (aceite 3): só o controle "Começar o tempo" fala com ele.
import { definirFerramenta } from './base.js';
import { novoId } from '../nucleo/sanear.js';
import { ITENS_DE_ROTINA, MOLDES, fala, falaDeTexto } from '../nucleo/falas.js';
import { hojeLocal } from '../nucleo/dia.js';

const ambientes = ['casa', 'escola', 'clinica', 'outro'];
const dias = [0, 1, 2, 3, 4, 5, 6];
const inicial = () => ({ dia: null, modelo: null, ordem: null, feitos: [], mudancas: {} });
const itensPadrao = () => ITENS_DE_ROTINA.slice(0, 5).map(([, texto, figura]) => ({ id: novoId('r'), texto, figura, horario: '', duracaoMin: 0 }));
const modeloPadrao = () => ({ id: novoId('m'), nome: 'Manhã em casa', ambiente: 'casa', dias: [...dias], aviso: '', itens: itensPadrao() });
const idsDo = modelo => new Set((modelo && modelo.itens || []).map(i => i.id));

const ESQ_ITEM = { t: 'obj', campos: { id: { t: 'id', prefixo: 'r' }, texto: { t: 'texto', max: 40, p: '' }, figura: { t: 'ref', p: null }, horario: { t: 'texto', max: 5, p: '' }, duracaoMin: { t: 'int', min: 0, max: 120, p: 0 } } };
export const ESQ_MODELO_ROTINA = { t: 'obj', campos: { id: { t: 'id', prefixo: 'm' }, nome: { t: 'texto', max: 60, p: '' }, ambiente: { t: 'opcao', v: ambientes, p: 'casa' }, dias: { t: 'conjunto', v: dias, p: dias }, aviso: { t: 'texto', max: 60, p: '' }, itens: { t: 'lista', item: ESQ_ITEM, max: 12, p: [] } } };

export function modeloDoDia(cfg, data) {
  const modelos = cfg && cfg.modelos || [];
  return modelos.find(m => m.dias.includes(data.getDay())) || modelos[0] || null;
}
function modeloDoEstado(estado, cfg, data = new Date()) {
  return (cfg.modelos || []).find(m => m.id === estado.modelo) || (estado.modelo ? null : modeloDoDia(cfg, data));
}
export function itensDoDia(estado, cfg, data = new Date()) {
  const modelo = modeloDoEstado(estado, cfg, data);
  if (!modelo) return [];
  const porId = new Map(modelo.itens.map(i => [i.id, i]));
  // item que entrou no modelo depois da primeira ação do dia vai para o fim, sem mudar o lugar dos outros
  const ordem = estado.ordem ? [...estado.ordem, ...modelo.itens.map(i => i.id).filter(id => !estado.ordem.includes(id))] : modelo.itens.map(i => i.id);
  return ordem.filter(id => porId.has(id)).map(id => {
    const base = porId.get(id), mudanca = estado.mudancas[id];
    return { ...base, ...(mudanca ? mudanca.novo : {}), feito: estado.feitos.includes(id), ...(mudanca ? { mudou: true, antigo: mudanca.antigo } : {}) };
  });
}
// As falas do toque no cartão Agora ou Depois: item que mudou diz "Mudou." antes da frase.
export function falasDoToque(molde, item) {
  if (!item) return [];
  const frase = falaDeTexto(molde(item.texto));
  return item.mudou ? [fala('rotina.mudou'), frase] : [frase];
}
export function agoraEDepois(itens) { const pendentes = itens.filter(i => !i.feito); return { agora: pendentes[0] || null, depois: pendentes[1] || null }; }
function preparar(estado, cfg, agora) {
  if (estado.ordem) return estado;
  const modelo = modeloDoEstado(estado, cfg, new Date(agora));
  if (!modelo) return estado;
  return { ...estado, dia: hojeLocal(new Date(agora)), modelo: modelo.id, ordem: modelo.itens.map(i => i.id) };
}
function comItem(estado, cfg, args, fn) {
  const e = preparar(estado, cfg, args.agora || 0), itens = itensDoDia(e, cfg, new Date(args.agora || 0));
  return fn(e, itens.find(i => i.id === args.id));
}

export const FERRAMENTA = definirFerramenta({
  id: 'rotina', nome: 'Minha Rotina', arte: 'arte:rotina-acordar', guardaEstado: true, aoSair: 'manter',
  esquema: { t: 'obj', campos: { modelos: { t: 'lista', item: ESQ_MODELO_ROTINA, max: 8, p: () => [modeloPadrao()] }, vista: { t: 'opcao', v: ['completa', 'agoraDepois', 'umPorVez'], p: 'completa' }, quemMarca: { t: 'conjunto', v: ['crianca', 'adulto'], p: ['adulto'] } } },
  estadoInicial: inicial,
  mensagens: { 'rotina-modelo-vazio': 'Há modelo da Minha Rotina sem item.', 'rotina-sem-modelo': 'A Minha Rotina precisa de pelo menos um modelo.' },
  problemas(cfg) { if (!cfg || !cfg.modelos.length) return ['rotina-sem-modelo']; return cfg.modelos.some(m => !m.itens.length) ? ['rotina-modelo-vazio'] : []; },
  acoes: {
    marcarFeito: (e, cfg, args) => comItem(e, cfg, args, (n, item) => item ? { ...n, feitos: n.feitos.includes(item.id) ? n.feitos : [...n.feitos, item.id] } : n),
    adiar: (e, cfg, args) => comItem(e, cfg, args, (n, item) => item ? { ...n, ordem: [...n.ordem.filter(id => id !== item.id), item.id] } : n),
    substituir: (e, cfg, args) => comItem(e, cfg, args, (n, item) => item ? { ...n, mudancas: { ...n.mudancas, [item.id]: { antigo: { texto: item.texto, figura: item.figura }, novo: { texto: args.item.texto, figura: args.item.figura } } } } : n),
    // põe o item args.id logo antes de args.antesDe
    mudarOrdem: (e, cfg, args) => { const n = preparar(e, cfg, args.agora || 0); if (!n.ordem || args.id === args.antesDe || !n.ordem.includes(args.id) || !n.ordem.includes(args.antesDe)) return n; const ordem = n.ordem.filter(id => id !== args.id); ordem.splice(ordem.indexOf(args.antesDe), 0, args.id); return { ...n, ordem }; },
    trocarModelo: (e, cfg, args) => (cfg.modelos || []).some(m => m.id === args.id) ? { dia: hojeLocal(new Date(args.agora || 0)), modelo: args.id, ordem: null, feitos: [], mudancas: {} } : e,
  },
  viraDia: () => inicial(),
  reconciliar(estado, cfg) {
    const modelo = modeloDoEstado(estado, cfg);
    if (!modelo) return { ...inicial(), dia: estado.dia };
    const ids = idsDo(modelo);
    return { ...estado, feitos: estado.feitos.filter(id => ids.has(id)), ordem: estado.ordem && estado.ordem.filter(id => ids.has(id)), mudancas: Object.fromEntries(Object.entries(estado.mudancas).filter(([id]) => ids.has(id))) };
  },
  controlesAdulto(ctx) {
    const itens = itensDoDia(ctx.estado, ctx.cfgAdulto, new Date(ctx.agora()));
    const { agora, depois } = agoraEDepois(itens);
    const abrir = tipo => document.dispatchEvent(new CustomEvent('rotina-escolha', { detail: { tipo } }));
    const trocarModelo = { id: 'trocar-modelo', rotulo: 'Trocar modelo', acesso: 'organizarRotina', fazer: () => abrir('modelo') };
    // tudo feito: sobra Trocar modelo, que zera o dia (escolher o mesmo modelo recomeça a rotina)
    if (!agora) return itens.length ? [trocarModelo] : [];
    const controles = [
      ...(ctx.cfgAdulto.quemMarca.includes('adulto') ? [{ id: 'feito', rotulo: 'Feito', acesso: 'marcarFeito', fazer: () => ctx.mudar('marcarFeito', { id: agora.id }) }] : []),
      { id: 'adiar', rotulo: 'Adiar', acesso: 'organizarRotina', fazer: () => ctx.mudar('adiar', { id: agora.id }) },
      ...(depois ? [{ id: 'depois-primeiro', rotulo: 'Depois primeiro', acesso: 'organizarRotina', fazer: () => ctx.mudar('mudarOrdem', { id: depois.id, antesDe: agora.id }) }] : []),
      { id: 'trocar-item', rotulo: 'Trocar item', acesso: 'organizarRotina', fazer: () => abrir('item') },
      trocarModelo,
    ];
    if (agora.duracaoMin > 0) controles.push({ id: 'comecar-tempo', rotulo: `Começar o tempo (${agora.duracaoMin} min)`, acesso: 'timer', fazer: async () => { if (ctx.consultarEm('tempo', 'correndo') !== null && !(await ctx.confirmar('Já tem um tempo correndo. Trocar?'))) return; await ctx.mudarEm('tempo', 'comecar', { ms: agora.duracaoMin * 60000, origem: { ferramenta: 'rotina', item: agora.texto, proximo: depois ? depois.texto : null } }); } });
    return controles;
  },
  tela(ctx) {
    const { el, figura, botao, limpar } = ctx.ui;
    const raiz = el('div', { class: 'rotina', 'data-teste': 'rotina' });
    let escolha = null;
    const adultoPode = () => !!(ctx.adultoPode && ctx.adultoPode('organizarRotina'));
    // item que mudou: "Mudou." e depois a frase; sem mudança, só a frase
    const falar = (molde, item) => { const falas = falasDoToque(molde, item); if (falas.length > 1) ctx.falarSequencia(falas); else if (falas.length) ctx.falar(falas[0]); };
    const desenhar = () => {
      limpar(raiz);
      const modelo = modeloDoEstado(ctx.estado, ctx.cfg, new Date(ctx.agora()));
      const itens = itensDoDia(ctx.estado, ctx.cfg, new Date(ctx.agora()));
      const { agora, depois } = agoraEDepois(itens);
      // horário só quando o adulto preencheu; item trocado mostra "Mudou" e o antigo riscado em todas as vistas
      const horario = (item, teste) => item.horario ? el('span', { class: 'rotina-horario', 'data-teste': teste }, item.horario) : null;
      const mudou = (item, teste) => item.mudou ? el('span', { class: 'rotina-mudou', 'data-teste': teste }, el('span', {}, 'Mudou'), ' ', el('s', {}, item.antigo.texto)) : null;
      const cartao = (titulo, item, teste, toque) => item ? el('button', { type: 'button', class: 'cartao-comunicar rotina-cartao', 'data-teste': teste, onclick: toque }, el('span', { class: 'rotulo-pequeno' }, titulo), horario(item, teste + '-horario'), figura(item.figura, item.texto), el('span', { class: 'rotulo' }, item.texto), mudou(item, teste + '-mudou')) : null;
      if (modelo && modelo.aviso) raiz.append(el('p', { class: 'tempo-recado', 'data-teste': 'rotina-aviso' }, modelo.aviso));
      if (ctx.cfg.vista === 'completa') raiz.append(el('div', { class: 'rotina-lista' }, itens.map((item, i) => el('div', { class: 'rotina-item' + (item.id === (agora && agora.id) ? ' agora' : '') + (item.feito ? ' feito' : ''), 'data-teste': 'rotina-item-' + i }, horario(item, 'rotina-horario-' + i), figura(item.figura, item.texto), el('span', { class: 'rotulo' }, item.texto), item.feito ? el('span', { class: 'rotina-feita' }, 'Feito') : null, mudou(item, 'rotina-mudou-' + i)))));
      if (ctx.cfg.vista === 'agoraDepois') raiz.append(el('div', { class: 'grade-cartoes' }, cartao('Agora', agora, 'rotina-agora', () => falar(MOLDES.primeiro, agora)), cartao('Depois', depois, 'rotina-depois', () => falar(MOLDES.depois, depois))));
      // sem item para agora, o cartão é null: o append do navegador escreveria a palavra "null" na tela
      if (ctx.cfg.vista === 'umPorVez' && agora) raiz.append(cartao('Agora', agora, 'rotina-agora', () => falar(MOLDES.primeiro, agora)));
      if (itens.length && !agora) raiz.append(el('p', { class: 'tempo-recado', 'data-teste': 'rotina-fim' }, 'Tudo feito por hoje.'));
      if (agora && ctx.cfg.quemMarca.includes('crianca') && ctx.pode('marcarFeito')) raiz.append(botao('Feito', () => { ctx.falar(fala('rotina.feito')); ctx.mudar('marcarFeito', { id: agora.id }); }, { classe: 'botao-grande', dataTeste: 'rotina-feito' }));
      if (escolha === 'item') { const usados = new Set(itens.map(i => i.texto)); const opcoes = [...(ctx.cfg.modelos || []).flatMap(m => m.itens), ...ITENS_DE_ROTINA.map(([, texto, figura]) => ({ texto, figura }))].filter(i => !usados.has(i.texto)); raiz.append(el('div', { class: 'grade-cartoes', 'data-teste': 'rotina-escolha' }, opcoes.map(item => ctx.ui.segurarParaValer(el('button', { type: 'button', class: 'cartao-comunicar', 'aria-label': item.texto + ' (adulto: segure)' }, figura(item.figura, item.texto), el('span', {}, item.texto)), 1000, () => { if (!adultoPode()) return; ctx.mudar('substituir', { id: agora.id, item: { texto: item.texto, figura: item.figura } }); escolha = null; })))); }
      if (escolha === 'modelo') raiz.append(el('div', { class: 'grade-cartoes', 'data-teste': 'rotina-modelos' }, (ctx.cfg.modelos || []).map(m => ctx.ui.segurarParaValer(botao(m.nome, null, { dataTeste: 'rotina-modelo-' + m.id }), 1000, () => { if (!adultoPode()) return; ctx.mudar('trocarModelo', { id: m.id }); escolha = null; }))));
    };
    let relogioEscolha = null;
    const ouvir = e => { escolha = e.detail.tipo; desenhar(); clearTimeout(relogioEscolha); relogioEscolha = setTimeout(() => { escolha = null; desenhar(); }, 60000); };
    document.addEventListener('rotina-escolha', ouvir);
    desenhar();
    // a faixa fechou (Sair ou fim do tempo): a escolha some na hora
    const aoTique = () => { if (escolha && !adultoPode()) { escolha = null; clearTimeout(relogioEscolha); desenhar(); } };
    return { raiz, atualizar: desenhar, aoTique, desmontar: () => { clearTimeout(relogioEscolha); document.removeEventListener('rotina-escolha', ouvir); } };
  },
  editor(ctx) {
    const { el, botao, limpar } = ctx.ui, { campo } = ctx.campos;
    const raiz = el('section', { class: 'bloco', 'data-teste': 'rotina-editor' }); let modelos = structuredClone(ctx.cfg.modelos);
    const mudar = fn => ctx.mudar(cfg => fn(cfg)); const figuras = [...ctx.figurasDaIlha, ...ITENS_DE_ROTINA.map(([, texto, figura]) => [figura, texto])];
    const { campoFigura } = ctx.campos; const salvar = () => mudar(c => { c.modelos = modelos; });
    const desenhar = () => { limpar(raiz); raiz.append(campo({ rotulo: 'Vista', tipo: 'opcao', valor: ctx.cfg.vista, opcoes: [['completa', 'Rotina completa'], ['agoraDepois', 'Só agora e depois'], ['umPorVez', 'Um item por vez']], dataTeste: 'rotina-vista', aoMudar: v => mudar(c => { c.vista = v; }) }), el('h3', {}, 'Quem marca feito'), ...['crianca', 'adulto'].map(k => campo({ rotulo: k === 'crianca' ? 'Criança' : 'Adulto', tipo: 'interruptor', valor: ctx.cfg.quemMarca.includes(k), dataTeste: 'rotina-quem-' + k, aoMudar: v => mudar(c => { const outros = c.quemMarca.filter(x => x !== k); c.quemMarca = v ? [...outros, k] : (outros.length ? outros : [k]); }) })), el('h3', {}, 'Modelos'), el('p', { class: 'ajuda', 'data-teste': 'rotina-ajuda-ordem' }, 'Mudar a ordem aqui vale a partir do próximo dia. A rotina de hoje, se já foi mexida, muda pela faixa do adulto (Depois primeiro, Adiar).'));
      modelos.forEach((m, mi) => { const no = el('div', { class: 'cartao-editor', 'data-teste': 'rotina-modelo-' + mi }); const altera = (k, v) => { m[k] = v; mudar(c => { c.modelos = modelos; }); }; no.append(campo({ rotulo: 'Nome', tipo: 'texto', valor: m.nome, maximo: 60, dataTeste: 'rotina-modelo-' + mi + '-nome', aoMudar: v => altera('nome', v) }), campo({ rotulo: 'Ambiente', tipo: 'opcao', valor: m.ambiente, opcoes: ambientes.map(v => [v, v[0].toUpperCase() + v.slice(1)]), dataTeste: 'rotina-modelo-' + mi + '-ambiente', aoMudar: v => altera('ambiente', v) }), el('div', {}, ...['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'].map((d, di) => campo({ rotulo: d, tipo: 'interruptor', valor: m.dias.includes(di), dataTeste: 'rotina-modelo-' + mi + '-dia-' + di, aoMudar: v => altera('dias', v ? [...new Set([...m.dias, di])] : m.dias.filter(x => x !== di)) }))), campo({ rotulo: 'Aviso', tipo: 'texto', valor: m.aviso, maximo: 60, dataTeste: 'rotina-modelo-' + mi + '-aviso', aoMudar: v => altera('aviso', v) }));
        m.itens.forEach((item, ii) => {
          const alterar = (k, v) => { item[k] = v; mudar(c => { c.modelos = modelos; }); };
          no.append(el('div', { class: 'cartao-editor', 'data-teste': 'rotina-item-' + mi + '-' + ii },
            campo({ rotulo: 'Texto', tipo: 'texto', valor: item.texto, maximo: 40, dataTeste: 'rotina-item-' + mi + '-' + ii + '-texto', aoMudar: v => alterar('texto', v) }),
            campoFigura({ valor: item.figura, opcoes: figuras, dataTeste: 'rotina-item-' + mi + '-' + ii + '-figura', escolherFigura: ctx.escolherFigura, aoMudar: v => alterar('figura', v) }),
            campo({ rotulo: 'Horário', tipo: 'texto', valor: item.horario, maximo: 5, dataTeste: 'rotina-item-' + mi + '-' + ii + '-horario', aoMudar: v => alterar('horario', v) }),
            campo({ rotulo: 'Duração', tipo: 'numero', valor: item.duracaoMin, min: 0, max: 120, passo: 1, dataTeste: 'rotina-item-' + mi + '-' + ii + '-duracao', aoMudar: v => alterar('duracaoMin', v) }),
            el('div', { class: 'linha-botoes' },
              botao('Subir', () => { if (ii) { [m.itens[ii - 1], m.itens[ii]] = [m.itens[ii], m.itens[ii - 1]]; salvar(); desenhar(); } }, { dataTeste: 'rotina-item-' + mi + '-' + ii + '-subir', desligado: ii === 0 }),
              botao('Descer', () => { if (ii < m.itens.length - 1) { [m.itens[ii], m.itens[ii + 1]] = [m.itens[ii + 1], m.itens[ii]]; salvar(); desenhar(); } }, { dataTeste: 'rotina-item-' + mi + '-' + ii + '-descer', desligado: ii === m.itens.length - 1 }),
              botao('Remover item', () => { m.itens.splice(ii, 1); salvar(); desenhar(); }, { dataTeste: 'rotina-item-' + mi + '-' + ii + '-remover' }))));
        });
        if (m.itens.length < 12) no.append(botao('Adicionar item', () => { m.itens.push({ id: novoId('r'), texto: 'Novo item', figura: null, horario: '', duracaoMin: 0 }); mudar(c => { c.modelos = modelos; }); desenhar(); }, { dataTeste: 'rotina-item-adicionar-' + mi })); if (modelos.length > 1) no.append(botao('Remover modelo', () => { modelos.splice(mi, 1); mudar(c => { c.modelos = modelos; }); desenhar(); }, { dataTeste: 'rotina-modelo-' + mi + '-remover' }));
        if (ctx.botaoGuardarModelo) no.append(ctx.botaoGuardarModelo({ modelos: ctx.modelos, tipo: 'rotina', valor: () => m, dataTeste: 'rotina-modelo-' + mi + '-guardar-modelo' }));
        raiz.append(no); });
      if (modelos.length < 8) raiz.append(el('div', { class: 'linha-botoes' },
        botao('Adicionar modelo', () => { modelos.push(modeloPadrao()); salvar(); desenhar(); }, { dataTeste: 'rotina-modelo-adicionar' }),
        ctx.modelos ? botao('Pôr um modelo', async () => { const novo = await ctx.modelos.escolher('rotina'); if (novo && modelos.length < 8) { modelos.push(novo); salvar(); desenhar(); } }, { dataTeste: 'rotina-modelo-por-modelo' }) : null)); };
    desenhar(); return raiz;
  },
});
