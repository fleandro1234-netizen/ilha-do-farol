export function semAcento(texto) {
  return String(texto || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
}

export function buscarSimbolos(indice, termo, { categoria } = {}) {
  const procura = semAcento(termo).trim();
  const itens = (Array.isArray(indice) ? indice : []).filter(item => !categoria || item.categoria === categoria)
    .filter(item => !procura || semAcento(item.palavra).includes(procura));
  return itens.sort((a, b) => {
    const aComeca = semAcento(a.palavra).startsWith(procura);
    const bComeca = semAcento(b.palavra).startsWith(procura);
    if (aComeca !== bComeca) return aComeca ? -1 : 1;
    return String(a.palavra).localeCompare(String(b.palavra), 'pt-BR');
  });
}

export async function carregarSimbolos(url = 'simbolos/indice.json') {
  try {
    const resposta = await fetch(url);
    if (!resposta.ok) return [];
    const indice = await resposta.json();
    return Array.isArray(indice) ? indice : [];
  } catch (_) {
    return [];
  }
}

export function mapaDeArquivos(indice) {
  return Object.fromEntries((Array.isArray(indice) ? indice : [])
    .filter(item => item && typeof item.id === 'string' && typeof item.arquivo === 'string')
    .map(item => [item.id, item.arquivo]));
}

// Só imagem entra em "Minhas imagens": a lista é do que pode aparecer (não "tudo menos wav"), para qualquer áudio de um
// tipo futuro também ficar de fora. A gravação continua guardada e no perfil; só não é mostrada aqui.
const TIPOS_DE_IMAGEM = ['jpeg', 'png', 'webp'];

export async function imagensDaBiblioteca(loja, perfilId) {
  const itens = await loja.listar('midia');
  return itens.map(([, midia]) => midia)
    .filter(midia => midia && (midia.dono === perfilId || midia.dono === 'aparelho') && TIPOS_DE_IMAGEM.includes(midia.tipo))
    .map(({ id, dono, tipo, origem, identifica }) => ({ id, dono, tipo, origem, identifica }));
}
