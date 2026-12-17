// Copia de docs/jogo/img para ilha/img só a arte que a V2 usa e grava ilha/img/arte.json filtrado.
// "Usada" = toda chave citada como 'arte:<chave>' em ilha/js e nos testes do app, mais as fixas da moldura.
// A arte feita para a V2 (DA_V2) mora só em ilha/img, como <chave>.webp: nunca é apagada nem copiada daqui.
//   node ferramentas/copiar_arte.mjs
import { readFileSync, writeFileSync, readdirSync, statSync, copyFileSync, mkdirSync, unlinkSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..');
const FIXAS = ['logo', 'farol', 'fundo', 'lume-feliz', 'tuca', 'gigi', 'caco', 'fifi', 'bolota'];
// Tarefa 31 (02/12/2026): figuras no estilo aprovado em 25/09, com o Lume de referência.
// Etapa 6, E6 (17/12/2026): cartao-agua, cartao-banheiro e cartao-dor, geradas no Kairogen com a folha de ferramentas
// de referência (C/ilha-do-farol-v2/arte-v2/originais/*-kairogen-2026-12-17.jpg).
export const DA_V2 = ['cartao-agua', 'cartao-banheiro', 'cartao-dor', 'comunicar', 'ferr-escolhas', 'ferr-historias',
  'ferr-tempo', 'ferr-voz', 'lume-agitado', 'lume-cansado', 'lume-naosei'];

function arquivos(p) { return readdirSync(p).flatMap(n => { const c = join(p, n); return statSync(c).isDirectory() ? arquivos(c) : [c]; }); }
export function chavesUsadas() {
  const chaves = new Set(FIXAS);
  for (const c of arquivos(join(RAIZ, 'ilha', 'js')).filter(c => c.endsWith('.js'))) {
    for (const m of readFileSync(c, 'utf8').matchAll(/arte:([a-z0-9-]+)/g)) chaves.add(m[1]);
  }
  return [...chaves].sort();
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const origem = JSON.parse(readFileSync(join(RAIZ, 'docs', 'jogo', 'img', 'arte.json'), 'utf8'));
  const destino = join(RAIZ, 'ilha', 'img');
  mkdirSync(destino, { recursive: true });
  const mapa = {};
  const semArte = [];
  for (const k of chavesUsadas()) {
    if (DA_V2.includes(k)) mapa[k] = k + '.webp';
    else if (origem[k]) mapa[k] = origem[k];
    else semArte.push(k);
  }
  const usados = new Set(Object.values(mapa));
  // a arte da V2 só existe aqui: confere antes de apagar qualquer coisa, e nunca a apaga (nem se deixar de ser citada)
  for (const k of DA_V2) if (!existsSync(join(destino, k + '.webp'))) throw new Error('falta a arte da V2: ilha/img/' + k + '.webp');
  const daV2 = new Set(DA_V2.map(k => k + '.webp'));
  // só apaga o que este roteiro copiou do jogo e deixou de ser usado; o resto de ilha/img (os SVG do redesenho visual,
  // por exemplo) não é dele e fica
  const doJogo = new Set(Object.values(origem));
  for (const n of readdirSync(destino)) if (doJogo.has(n) && !usados.has(n) && !daV2.has(n)) unlinkSync(join(destino, n));
  for (const f of usados) if (!existsSync(join(destino, f))) copyFileSync(join(RAIZ, 'docs', 'jogo', 'img', f), join(destino, f));
  writeFileSync(join(destino, 'arte.json'), JSON.stringify(mapa, null, 1) + '\n');
  console.log(`${Object.keys(mapa).length} imagens em ilha/img; sem arte ainda (desenho de reserva): ${semArte.join(', ')}`);
}
