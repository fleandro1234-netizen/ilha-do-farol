// Catálogo das frases fixas da V2.
//   node ferramentas/catalogo_falas.mjs [saida.json]   grava o catálogo que a esteira de voz lê
//   node ferramentas/catalogo_falas.mjs --copiar        copia de docs/jogo/audio para ilha/audio só os MP3 das falas
//                                                       que o catálogo repete (mesmo texto e mesmo falante) e grava
//                                                       ilha/audio/falas.json filtrado
import { readFileSync, writeFileSync, mkdirSync, copyFileSync, readdirSync, unlinkSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { FALAS } from '../ilha/js/nucleo/falas.js';
import { chaveFala } from '../ilha/js/nucleo/voz-chave.js';

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);

if (args.includes('--copiar')) {
  const origem = join(RAIZ, 'docs', 'jogo', 'audio');
  const destino = join(RAIZ, 'ilha', 'audio');
  const antigas = JSON.parse(readFileSync(join(origem, 'falas.json'), 'utf8'));
  const novas = {};
  for (const f of FALAS) {
    const k = chaveFala(f);
    const a = antigas[k];
    if (a && a.t === f.texto && a.q === (f.quem || 'lume')) novas[k] = a;
  }
  mkdirSync(join(destino, 'v'), { recursive: true });
  const usados = new Set(Object.values(novas).map(a => a.f.split('/').pop()));
  for (const n of readdirSync(join(destino, 'v'))) if (!usados.has(n)) unlinkSync(join(destino, 'v', n));
  for (const a of Object.values(novas)) {
    const alvo = join(destino, a.f);
    if (!existsSync(alvo)) copyFileSync(join(origem, a.f), alvo);
  }
  const ordenado = Object.fromEntries(Object.entries(novas).sort(([x], [y]) => (x < y ? -1 : 1)));
  writeFileSync(join(destino, 'falas.json'), JSON.stringify(ordenado, null, 1) + '\n');
  console.log(`${Object.keys(novas).length} de ${FALAS.length} falas do catálogo já têm gravação; copiadas para ilha/audio/v`);
} else {
  const saida = args[0] || join(RAIZ, 'ferramentas', 'falas-v2.json');
  const lista = FALAS.map(f => ({ id: f.id, chave: chaveFala(f), quem: f.quem || 'lume', texto: f.texto }));
  writeFileSync(saida, JSON.stringify(lista, null, 1) + '\n');
  console.log(`${lista.length} falas gravadas em ${saida}`);
}
