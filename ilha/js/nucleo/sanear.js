// Saneamento por esquema: lista branca de campos, tipo, faixa e tamanho; o que falta vem do padrão.
// O mesmo esquema diz quais campos são só do adulto (adulto: true): paraCrianca tira esses campos.
//
// Tipos: bool, int (min, max), num (min, max), texto (max), opcao (v: valores), conjunto (v: valores),
// ref (figura com prefixo arte:, simbolo: ou midia:), id, lista (item, max), obj (campos), fn (sanear: função).
// p = padrão.

const REF = /^(arte|simbolo|midia):[A-Za-z0-9_-]{1,64}$/;
const ID = /^[A-Za-z0-9_-]{1,40}$/;
const RESERVADOS = new Set(['__proto__', 'constructor', 'prototype', 'toString', 'valueOf', 'hasOwnProperty']);

export function ehRef(v) { return typeof v === 'string' && REF.test(v); }

function aleatorio() {
  const n = new Uint32Array(2);
  globalThis.crypto.getRandomValues(n);
  return n[0].toString(36) + n[1].toString(36);
}
export function novoId(prefixo = '') { return prefixo + aleatorio().slice(0, 12); }

const copiar = v => (v === undefined ? undefined : structuredClone(v));

export function padraoDe(esq) {
  if (esq.t === 'obj') {
    const o = {};
    for (const [k, e] of Object.entries(esq.campos)) o[k] = padraoDe(e);
    return o;
  }
  if (typeof esq.p === 'function') return esq.p();
  if (esq.p !== undefined) return copiar(esq.p);
  switch (esq.t) {
    case 'bool': return false;
    case 'int': case 'num': return esq.min ?? 0;
    case 'texto': return '';
    case 'opcao': return esq.v[0];
    case 'conjunto': case 'lista': return [];
    case 'ref': return null;
    case 'id': return novoId(esq.prefixo || '');
    default: return null;
  }
}

function cortar(s, max) {
  // corta por ponto de código (não parte emoji ao meio) e tira caracteres de controle
  const limpo = [...s.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F‪-‮⁦-⁩]/g, '')];
  return max ? limpo.slice(0, max).join('') : limpo.join('');
}

export function sanear(esq, v) {
  switch (esq.t) {
    case 'bool': return typeof v === 'boolean' ? v : padraoDe(esq);
    case 'int': {
      if (typeof v !== 'number' || !Number.isFinite(v)) return padraoDe(esq);
      return Math.min(esq.max ?? Infinity, Math.max(esq.min ?? -Infinity, Math.round(v)));
    }
    case 'num': {
      if (typeof v !== 'number' || !Number.isFinite(v)) return padraoDe(esq);
      return Math.min(esq.max ?? Infinity, Math.max(esq.min ?? -Infinity, v));
    }
    case 'texto': return typeof v === 'string' ? cortar(v, esq.max) : padraoDe(esq);
    case 'opcao': return esq.v.includes(v) ? v : padraoDe(esq);
    case 'conjunto': return Array.isArray(v) ? [...new Set(v.filter(x => esq.v.includes(x)))] : padraoDe(esq);
    case 'ref': return v === null ? null : ehRef(v) ? v : padraoDe(esq);
    case 'id': return typeof v === 'string' && ID.test(v) && !RESERVADOS.has(v) ? v : padraoDe(esq);
    case 'lista': {
      if (!Array.isArray(v)) return padraoDe(esq);
      // para no máximo: lista gigante num arquivo forjado não é saneada inteira
      const itens = [];
      for (const x of v) {
        if (esq.max && itens.length >= esq.max) break;
        const s = sanear(esq.item, x);
        if (s !== null && s !== undefined) itens.push(s);
      }
      return itens;
    }
    case 'obj': {
      const o = {};
      const fonte = v && typeof v === 'object' && !Array.isArray(v) ? v : {};
      for (const [k, e] of Object.entries(esq.campos)) o[k] = k in fonte ? sanear(e, fonte[k]) : padraoDe(e);
      return o;
    }
    case 'fn': return esq.sanear(v);
    default: throw new Error('tipo-de-esquema-desconhecido');
  }
}

// Tira todo campo marcado adulto: true, em qualquer nível.
export function paraCrianca(esq, v) {
  if (esq.t === 'obj' && v && typeof v === 'object') {
    const o = {};
    for (const [k, e] of Object.entries(esq.campos)) if (!e.adulto && k in v) o[k] = paraCrianca(e, v[k]);
    return o;
  }
  if (esq.t === 'lista' && Array.isArray(v)) return v.map(x => paraCrianca(esq.item, x));
  return copiar(v);
}
