// Registro das nove ferramentas e das únicas ligações permitidas entre elas.
import { definirFerramenta } from './base.js';
import { FERRAMENTA as preciso } from './preciso.js';
import { FERRAMENTA as tempo } from './tempo.js';
import { FERRAMENTA as tesouro } from './tesouro.js';

const vazia = (id, nome, arte, guardaEstado, aoSair = 'manter') => definirFerramenta({ id, nome, arte, guardaEstado, aoSair });

// Ordem canônica do painel de um perfil novo.
const LISTA = [
  tesouro,
  vazia('rotina', 'Minha Rotina', 'arte:rotina-acordar', true),
  preciso,
  vazia('voz', 'Minha Voz', 'arte:ferr-voz', false),
  vazia('comoestou', 'Como Estou', 'arte:lume-calmo', false, 'desmontar'),
  tempo,
  vazia('historias', 'Minhas Histórias', 'arte:ferr-historias', true),
  vazia('passos', 'Passo a Passo', 'arte:passo-maos-1', true),
  vazia('escolhas', 'Minhas Escolhas', 'arte:ferr-escolhas', false),
];

export const IDS = LISTA.map(f => f.id);
const FERRAMENTAS = new Map(LISTA.map(f => [f.id, f]));

// [de, para]: Tesouro e Rotina começam o Meu Tempo; Escolhas muda o "Escolhi" do Tesouro.
export const LIGACOES = [['tesouro', 'tempo'], ['rotina', 'tempo'], ['escolhas', 'tesouro']];
export const ligacaoPermitida = (de, para) => LIGACOES.some(([a, b]) => a === de && b === para);

export function ferramenta(id) { return FERRAMENTAS.get(id) || null; }
export function idsRegistrados() { return [...FERRAMENTAS.keys()]; }
export function todasAsFerramentas() { return [...FERRAMENTAS.values()]; }

// Troca o rascunho de uma ferramenta pela de verdade, ou registra a ferramenta falsa dos testes.
export function registrarFerramenta(f) { FERRAMENTAS.set(f.id, f); }
