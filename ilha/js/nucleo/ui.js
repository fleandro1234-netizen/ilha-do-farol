// Construção de tela. Texto de usuário entra SEMPRE como nó de texto (el); nada de HTML montado por texto.
// Este é o único arquivo de ilha/js que pode usar DOMParser, e só para os SVGs de reserva fixos do arte.js.
import { arquivoDaArte, svgDeReserva } from './arte.js';

const ATRIBUTOS = new Set(['id', 'type', 'role', 'tabindex', 'title', 'alt', 'src', 'for', 'name', 'value', 'placeholder',
  'min', 'max', 'step', 'maxlength', 'autocomplete', 'inputmode', 'lang', 'accept', 'draggable', 'rows', 'colspan',
  'width', 'height', 'viewBox', 'pattern', 'enterkeyhint', 'spellcheck', 'scope', 'datetime']);
const BOOLEANOS = new Set(['hidden', 'inert', 'disabled', 'checked', 'selected', 'required', 'readonly', 'multiple', 'open']);

export function el(tag, props = {}, ...filhos) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v === undefined || v === null || v === false) continue;
    if (k === 'class') n.className = Array.isArray(v) ? v.filter(Boolean).join(' ') : String(v);
    else if (k.startsWith('on') && typeof v === 'function') n.addEventListener(k.slice(2).toLowerCase(), v);
    else if (k.startsWith('aria-') || k.startsWith('data-')) n.setAttribute(k, String(v));
    else if (BOOLEANOS.has(k)) { if (k === 'inert') n.inert = true; else n[k] = true; n.setAttribute(k, ''); }
    else if (k === 'src') { if (/^(blob:|img\/|simbolos\/|icones\/|data:image\/)/.test(String(v))) n.setAttribute('src', String(v)); }
    else if (ATRIBUTOS.has(k)) n.setAttribute(k, String(v));
    else throw new Error('propriedade-recusada: ' + k);
  }
  juntar(n, filhos);
  return n;
}
function juntar(n, filhos) {
  for (const f of filhos.flat(Infinity)) {
    if (f === null || f === undefined || f === false) continue;
    n.append(f instanceof Node ? f : document.createTextNode(String(f)));
  }
}

/* ---------- Figuras ---------- */
let leitorDeMidia = null;   // (id) -> Promise<Blob|null>, ligado pela tela ao perfil ativo
let indiceSimbolos = {};    // id -> arquivo, carregado da pasta simbolos
const urlsDeMidia = new Set();
export function definirLeitorDeMidia(fn) { leitorDeMidia = fn; }
export function definirSimbolos(mapa) { indiceSimbolos = mapa || {}; }
export function soltarMidias() { for (const u of urlsDeMidia) URL.revokeObjectURL(u); urlsDeMidia.clear(); }

function reservaGenerica(rotulo) {
  const texto = String(rotulo || '').trim();
  return el('span', { class: 'figura reserva', role: 'img', 'aria-label': texto || 'figura' },
    el('span', { class: 'reserva-letra', 'aria-hidden': 'true' }, texto ? [...texto][0].toUpperCase() : '?'));
}
function reservaDaArte(chave, rotulo) {
  const svg = svgDeReserva(chave);
  if (!svg) return reservaGenerica(rotulo);
  const doc = new DOMParser().parseFromString(svg, 'image/svg+xml');
  const no = doc.documentElement;
  if (!no || no.nodeName !== 'svg') return reservaGenerica(rotulo);
  const s = document.importNode(no, true);
  s.setAttribute('class', 'figura svg');
  s.setAttribute('role', 'img');
  s.setAttribute('aria-label', String(rotulo || chave));
  return s;
}
function imagem(src, rotulo, reserva) {
  const i = el('img', { class: 'figura foto', src, alt: String(rotulo || ''), draggable: 'false' });
  i.addEventListener('error', () => { if (i.isConnected) i.replaceWith(reserva()); }, { once: true });
  return i;
}

// ref: 'arte:<chave>', 'simbolo:<id>' ou 'midia:<id>'. Prefixo desconhecido ou nada: o reserva genérico.
export function figura(ref, rotulo = '') {
  const m = typeof ref === 'string' ? ref.match(/^(arte|simbolo|midia):([A-Za-z0-9_-]{1,64})$/) : null;
  if (!m) return reservaGenerica(rotulo);
  const [, tipo, id] = m;
  if (tipo === 'arte') {
    const arq = arquivoDaArte(id);
    return arq ? imagem(arq, rotulo, () => reservaDaArte(id, rotulo)) : reservaDaArte(id, rotulo);
  }
  if (tipo === 'simbolo') {
    const arq = indiceSimbolos[id];
    return arq ? imagem('simbolos/' + arq, rotulo, () => reservaGenerica(rotulo)) : reservaGenerica(rotulo);
  }
  // mídia do perfil: lida da loja pelo dono; outro perfil recebe null e fica o reserva
  const lugar = reservaGenerica(rotulo);
  if (leitorDeMidia) {
    leitorDeMidia(id).then(blob => {
      if (!blob || !lugar.isConnected) return;
      const u = URL.createObjectURL(blob);
      urlsDeMidia.add(u);
      lugar.replaceWith(imagem(u, rotulo, () => reservaGenerica(rotulo)));
    }).catch(() => {});
  }
  return lugar;
}

/* ---------- Botões ---------- */
export function botaoGrande({ rotulo, figura: ref = null, dataTeste, aoTocar, classe = '', ariaLabel, desligado = false }) {
  return el('button', {
    type: 'button', class: ['botao-grande', classe], 'data-teste': dataTeste, 'aria-label': ariaLabel, disabled: desligado,
    onclick: e => { e.preventDefault(); if (aoTocar) aoTocar(e); },
  }, ref ? figura(ref, rotulo) : null, el('span', { class: 'rotulo' }, rotulo));
}

// gesto (Etapa 6, E4): o gestoDeToque da tela da criança; com as opções motoras ligadas, o botão vale por ele
export function botao(rotulo, aoTocar, { classe = 'botao-p', dataTeste, tipo = 'button', desligado = false, ariaLabel, gesto = null } = {}) {
  const valer = e => { if (aoTocar) aoTocar(e); };
  const eventos = gesto && gesto.ligado ? gesto.props(valer)
    : { onclick: e => { if (tipo === 'button') e.preventDefault(); valer(e); } };
  return el('button', { type: tipo, class: classe, 'data-teste': dataTeste, disabled: desligado, 'aria-label': ariaLabel, ...eventos }, rotulo);
}

// Controle que só vale segurado: um anel se completa enquanto o dedo está em cima; soltar antes não faz nada.
// Toque rápido (o click sozinho) não faz nada. Teclado: segurar Enter ou Espaço.
export function segurarParaValer(botaoEl, ms, aoValer) {
  botaoEl.classList.add('segurar');
  botaoEl.style.setProperty('--segurar-ms', ms + 'ms');
  if (!botaoEl.querySelector('.anel')) botaoEl.append(el('span', { class: 'anel', 'aria-hidden': 'true' }));
  let relogio = null;
  const soltar = () => { if (relogio) { clearTimeout(relogio); relogio = null; } botaoEl.classList.remove('segurando'); };
  const comecar = e => {
    if (relogio || botaoEl.disabled) return;
    if (e && e.preventDefault && e.type === 'pointerdown') e.preventDefault();
    botaoEl.classList.add('segurando');
    relogio = setTimeout(() => { relogio = null; botaoEl.classList.remove('segurando'); aoValer(); }, ms);
  };
  botaoEl.addEventListener('pointerdown', comecar);
  for (const ev of ['pointerup', 'pointerleave', 'pointercancel', 'blur']) botaoEl.addEventListener(ev, soltar);
  botaoEl.addEventListener('keydown', e => { if ((e.key === 'Enter' || e.key === ' ') && !e.repeat) { e.preventDefault(); comecar(e); } });
  botaoEl.addEventListener('keyup', e => { if (e.key === 'Enter' || e.key === ' ') soltar(); });
  botaoEl.addEventListener('click', e => e.preventDefault());
  botaoEl.addEventListener('contextmenu', e => e.preventDefault());
  return botaoEl;
}

export function limpar(no) { while (no.firstChild) no.firstChild.remove(); return no; }
