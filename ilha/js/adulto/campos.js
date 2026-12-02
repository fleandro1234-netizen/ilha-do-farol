// Campos reutilizáveis da área do adulto, montados somente por nós.
import { el, figura } from '../nucleo/ui.js';

let proximoId = 0;
const idDoCampo = () => 'campo-adulto-' + (++proximoId);

export function campo({ rotulo, tipo, valor, opcoes = [], min, max, passo, sufixo = '', maximo, ajuda, dataTeste, aoMudar }) {
  const id = idDoCampo();
  let controle;
  if (tipo === 'texto') {
    controle = el('input', { id, type: 'text', value: valor || '', maxlength: maximo, autocomplete: 'off', 'data-teste': dataTeste,
      oninput: e => aoMudar(e.target.value) });
  } else if (tipo === 'opcao') {
    controle = el('select', { id, 'data-teste': dataTeste, onchange: e => aoMudar(e.target.value) },
      opcoes.map(([v, texto]) => el('option', { value: v, selected: v === valor }, texto)));
  } else if (tipo === 'interruptor') {
    controle = el('label', { class: 'interruptor' },
      el('input', { id, type: 'checkbox', checked: !!valor, 'data-teste': dataTeste, onchange: e => aoMudar(e.target.checked) }), el('span', {}));
  } else if (tipo === 'faixa') {
    const saida = el('output', { for: id }, String(valor) + sufixo);
    controle = [el('input', { id, type: 'range', value: valor, min, max, step: passo, 'data-teste': dataTeste,
      oninput: e => { const n = Number(e.target.value); saida.value = String(n) + sufixo; aoMudar(n); } }), saida];
  } else if (tipo === 'numero') {
    controle = el('input', { id, type: 'number', value: valor, min, max, step: passo, 'data-teste': dataTeste,
      oninput: e => aoMudar(Number(e.target.value)) });
  } else throw new Error('tipo-de-campo-invalido');
  return el('div', { class: 'campo' }, el('label', { for: id }, rotulo), el('div', { class: 'controle' }, controle),
    ajuda ? el('p', { class: 'ajuda' }, ajuda) : null);
}

export function escolhaComFiguras({ opcoes, valor, nome, dataTeste, aoMudar }) {
  return el('div', { class: 'escolha-figuras', role: 'radiogroup', 'data-teste': dataTeste }, opcoes.map(opcao => {
    const marcada = opcao.valor === valor;
    return el('button', { type: 'button', class: 'escolha-figura', role: 'radio', 'aria-checked': String(marcada),
      'data-teste': dataTeste + '-' + opcao.valor, name,
      onclick: e => { for (const irmao of e.currentTarget.parentElement.children) irmao.setAttribute('aria-checked', String(irmao === e.currentTarget)); aoMudar(opcao.valor); } },
    opcao.figura ? figura(opcao.figura, opcao.rotulo) : null, el('span', {}, opcao.rotulo));
  }));
}

// Figura de um item: a arte da Ilha na lista e, com escolherFigura, o botão Biblioteca (símbolos ARASAAC, arte e as
// fotos do perfil). Mostra a figura escolhida ao lado.
export function campoFigura({ rotulo = 'Figura', valor, opcoes, dataTeste, escolherFigura, aoMudar }) {
  let atual = valor || null;
  const nomeDe = ref => (ref.startsWith('midia:') ? 'Foto' : ref.startsWith('simbolo:') ? 'Símbolo: ' + ref.slice(8) : ref);
  const lista = [['', 'Sem figura'], ...opcoes];
  if (atual && !lista.some(([v]) => v === atual)) lista.push([atual, nomeDe(atual)]);
  const previa = el('span', { class: 'figura-previa', 'data-teste': dataTeste + '-previa' });
  const mostrar = () => previa.replaceChildren(figura(atual, rotulo));
  const campoLista = campo({ rotulo, tipo: 'opcao', valor: atual || '', opcoes: lista, dataTeste, aoMudar: v => { atual = v || null; aoMudar(atual); mostrar(); } });
  const select = campoLista.querySelector('select');
  const botaoBiblioteca = escolherFigura ? el('button', { type: 'button', class: 'botao-p', 'data-teste': dataTeste + '-biblioteca', onclick: async () => {
    const referencia = await escolherFigura(atual || '');
    if (referencia === null) return;
    atual = referencia || null;
    if (atual && ![...select.options].some(o => o.value === atual)) select.append(el('option', { value: atual }, nomeDe(atual)));
    select.value = atual || '';
    aoMudar(atual);
    mostrar();
    botaoBiblioteca.focus();
  } }, 'Biblioteca') : null;
  mostrar();
  return el('div', { class: 'campo-figura' }, previa, campoLista, botaoBiblioteca);
}
