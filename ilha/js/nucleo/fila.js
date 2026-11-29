// Fila por chave: o que mexe na mesma chave roda um de cada vez, na ordem em que chegou. Assim duas mudanças
// seguidas (dois toques, duas edições) nunca leem o mesmo valor velho e uma não apaga a outra.
const filas = new WeakMap();

export function naFila(loja, chave, fn) {
  let mapa = filas.get(loja);
  if (!mapa) { mapa = new Map(); filas.set(loja, mapa); }
  const anterior = mapa.get(chave) || Promise.resolve();
  const atual = anterior.catch(() => {}).then(fn);
  mapa.set(chave, atual);
  atual.catch(() => {}).finally(() => { if (mapa.get(chave) === atual) mapa.delete(chave); });
  return atual;
}
