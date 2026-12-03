// Frases fixas faladas pelo padrão de fábrica das ferramentas das Etapas 3 e 4 (Como Estou, Minha Voz, Minhas
// Escolhas, Minhas Histórias e Passo a Passo). Saem do próprio padrão de cada ferramenta: se o padrão mudar, o
// catálogo muda junto. A voz gravada é achada pelo texto (voz-chave.js); texto que o adulto muda cai na voz do aparelho.
import { FALAS } from '../ilha/js/nucleo/falas.js';
import { chaveFala } from '../ilha/js/nucleo/voz-chave.js';
import { FERRAMENTA as comoEstou, fraseDoEstado } from '../ilha/js/ferramentas/comoestou.js';
import { FERRAMENTA as minhaVoz } from '../ilha/js/ferramentas/voz.js';
import { FERRAMENTA as escolhas, fraseDaEscolha, FRASE_NAO_QUERO, FRASE_OUTRO } from '../ilha/js/ferramentas/escolhas.js';
import { FERRAMENTA as historias } from '../ilha/js/ferramentas/historias.js';
import { FERRAMENTA as passos } from '../ilha/js/ferramentas/passos.js';

const L = 'lume';

// Ficaram fora do padrão na conferência de 02/12/2026 (em 3 tentativas o transcritor ouviu outra coisa: "e para o
// cantinho", "bye", "a chocolatado"...): sem gravação aprovada, caem na voz do aparelho até ele ouvir os brutos e decidir.
export const SEM_GRAVACAO = ['Achocolatado', 'Ir para o cantinho', 'Pai', 'Pé', 'Tchau'];

// palavras da Minha Voz: todo cartão (objeto com texto) da grade, da principal e das pastas
function palavrasDe(cfg) {
  const achadas = [];
  const andar = v => {
    if (Array.isArray(v)) v.forEach(andar);
    else if (v && typeof v === 'object') { if (typeof v.texto === 'string') achadas.push(v.texto); Object.values(v).forEach(andar); }
  };
  andar(cfg);
  return achadas;
}

// O padrão de fábrica das cinco ferramentas (o robô de aceite toca as telas a partir dele).
export function padroesDeFabrica() {
  return { comoestou: comoEstou.padrao(), voz: minhaVoz.padrao(), escolhas: escolhas.padrao(), historias: historias.padrao(),
    passos: passos.padrao() };
}

export function frasesDeFabrica() {
  const lista = [];
  const pega = (origem, texto) => { if (typeof texto === 'string' && texto.trim()) lista.push({ id: 'fabrica.' + origem + '.' + lista.length, texto, quem: L }); };
  const p = padroesDeFabrica();
  for (const e of p.comoestou.estados || []) pega('comoestou', fraseDoEstado(e));
  for (const s of p.comoestou.estrategias || []) pega('comoestou', s.texto);
  for (const t of palavrasDe(p.voz)) pega('voz', t);
  for (const q of p.escolhas.quadros || []) for (const o of q.opcoes || []) pega('escolhas', fraseDaEscolha(o.texto));
  pega('escolhas', FRASE_NAO_QUERO);
  pega('escolhas', FRASE_OUTRO);
  for (const h of p.historias.historias || []) for (const pg of h.paginas || []) pega('historias', pg.texto);
  for (const s of p.passos.sequencias || []) for (const t of s.etapas || []) pega('passos', t.texto);
  return lista;
}

// O catálogo que a esteira de voz grava: as frases fixas do FALAS e as de fábrica, sem repetir (mesma chave).
export function catalogoCompleto() {
  const vistas = new Set();
  const saida = [];
  for (const f of [...FALAS, ...frasesDeFabrica()]) {
    const chave = chaveFala(f);
    if (vistas.has(chave)) continue;
    vistas.add(chave);
    saida.push({ id: f.id, chave, quem: f.quem || L, texto: f.texto });
  }
  return saida;
}
