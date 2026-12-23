// Quem aparece em 3D: o nome da figura do jogo e a peça que entra no lugar dela. `onde` limita a peça a um pedaço da tela; `recorte` é o
// vazio em cima e embaixo na figura; `apoio` põe a coisa em cima de um caixote. O que não está aqui, ou está em EM_2D, segue em 2D.
import { fazerLume, CARAS } from './lume.js';
import { fazerFarol, fazerConcha } from './coisas.js';
import { AMIGOS, fazerAmigo } from './amigos.js';
import { fazerCoisa, fazerBarraca, fazerBancada, fazerCaixote } from './vila.js';

/** Caras que ficam no desenho de sempre até a profissional aprovar o 3D delas. */
export const EM_2D = [];

const NA_CENA = '.vila .objeto,.aquecer .objeto', coisa = (criar, recorte = [0, 0]) => ({ criar, recorte, onde: NA_CENA, apoio: '.lado-morador' });
export const PECAS = {
  ...Object.fromEntries(Object.keys(CARAS).map(c => ['lume-' + c, { criar: () => fazerLume(c), recorte: [0.028, 0.028] }])),
  farol: { criar: fazerFarol, recorte: [0.024, 0.025] },
  ...Object.fromEntries(Object.keys(AMIGOS).map(p => [p, { criar: () => fazerAmigo(p), recorte: AMIGOS[p].recorte }])),
  barraca: { criar: fazerBarraca, recorte: [0.033, 0.033], onde: '.barraca-fundo' },
  'lugar-oficina': { criar: fazerBancada, recorte: [0.003, 0.003], onde: '.barraca-fundo' },
  ...Object.fromEntries(['azul', 'rosa', 'amarela'].map(c => ['concha-' + c, coisa(() => fazerConcha(c, true))])),
  peixe: coisa(() => fazerCoisa('peixe'), [0.03, 0.027]),
  bola: coisa(() => fazerCoisa('bola'), [0.024, 0.024]),
  estrela: coisa(() => fazerCoisa('estrela'), [0.024, 0.024]),
  bau: coisa(() => fazerCoisa('bau'), [0.026, 0.026]),
  'bau-aberto': coisa(() => fazerCoisa('bau-aberto'), [0.002, 0.002]),
  alga: { criar: () => fazerCoisa('alga'), onde: NA_CENA },
  caixote: { criar: fazerCaixote },
};

/** O que cada lugar do jogo mostra, na ordem em que costuma aparecer. Lugar sem amigo em cena (histórias, barco, museu) não entra. */
export const DO_LUGAR = {
  farol: ['fifi'],
  vila: ['caco', 'tuca', 'gigi-alto', 'gigi', 'barraca', 'caixote', 'peixe', 'bau'],
  praia: ['tuca', 'caco-bravo', 'gigi-feliz', 'tuca-triste', 'gigi-triste', 'caco-medo', 'caco', 'gigi'],
  oficina: ['caco', 'tuca', 'lugar-oficina'],
  enseada: ['bolota-inchado', 'bolota'],
};
/** A fila do preparo: a primeira peça de cada lugar aberto, depois a segunda de cada um, sem repetir. */
export function aPreparar(abertos) {
  const listas = abertos.map(l => DO_LUGAR[l] || []), fila = [];
  for (let i = 0; i < Math.max(0, ...listas.map(l => l.length)); i++) for (const l of listas) if (l[i] && !fila.includes(l[i])) fila.push(l[i]);
  return fila;
}
