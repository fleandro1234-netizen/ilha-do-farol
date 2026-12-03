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

// Voz de um cartão, página ou etapa: 'padrao', 'calado' ou 'midia:<id>' (gravação do adulto, Etapa 5).
export const ID_GRAVACAO = /^midia:([A-Za-z0-9_-]{1,64})$/;
// A fala de um cartão, página ou etapa: com a voz 'midia:<id>', leva a gravação junto; 'calado' não fala (null).
export function falaComVoz(texto, voz) {
  if (voz === 'calado' || typeof texto !== 'string' || !texto.trim()) return null;
  return { texto, quem: 'lume', ...(typeof voz === 'string' && ID_GRAVACAO.test(voz) ? { gravacao: voz } : {}) };
}

// O texto de um cartão, página ou etapa com gravação do adulto mudou: a gravação diz o texto antigo e sai (a voz
// volta à do perfil), como a gravação do catálogo, que só toca com o mesmo texto. Devolve a voz que fica.
export function vozComTextoNovo(voz, textoAntigo, textoNovo) {
  return textoAntigo !== textoNovo && typeof voz === 'string' && ID_GRAVACAO.test(voz) ? 'padrao' : voz;
}
export const AVISO_TEXTO_MUDOU = 'O texto mudou e a gravação saiu, porque dizia o texto antigo. Grave de novo se quiser.';

// falas = conteúdo do audio/falas.json: { chave: { f, t, q, d } }. Só vale se texto e falante conferem.
export function audioDaFala(falas, fala) {
  if (!falas || !fala || typeof fala.texto !== 'string') return null;
  const a = falas[chaveFala(fala)];
  return a && a.t === fala.texto && a.q === (fala.quem || 'lume') ? a : null;
}
