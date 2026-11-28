// A voz gravada é achada pelo TEXTO e por quem fala (mesmo algoritmo da 0.4.2). Frase mudada não acha gravação
// e cai na voz do aparelho, em vez de tocar o áudio de outra frase. Sem tela: roda no Node.
export function chaveFala({ quem = 'lume', texto }) {
  const s = (quem || 'lume') + '|' + texto;
  let h1 = 0xdeadbeef, h2 = 0x41c6ce57;
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 2654435761);
    h2 = Math.imul(h2 ^ c, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (h2 >>> 0).toString(16).padStart(8, '0') + (h1 >>> 0).toString(16).padStart(8, '0');
}

// falas = conteúdo do audio/falas.json: { chave: { f, t, q, d } }. Só vale se texto e falante conferem.
export function audioDaFala(falas, fala) {
  if (!falas || !fala || typeof fala.texto !== 'string') return null;
  const a = falas[chaveFala(fala)];
  return a && a.t === fala.texto && a.q === (fala.quem || 'lume') ? a : null;
}
