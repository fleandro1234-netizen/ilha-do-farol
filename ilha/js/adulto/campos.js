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
