// Tarefa 16: Eu Preciso e Comunicar. Trava 1 lida no código-fonte; texto de adulto fora do cfg da criança.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { FERRAMENTA as PRECISO } from '../ilha/js/ferramentas/preciso.js';
import { ferramenta } from '../ilha/js/ferramentas/indice.js';
import { perfilPadrao } from '../ilha/js/nucleo/esquema.js';
import { validarParaPublicar } from '../ilha/js/nucleo/perfis.js';

const fonte = c => readFileSync(fileURLToPath(new URL('../ilha/js/' + c, import.meta.url)), 'utf8');
const semComentario = s => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1');
const USOS = /ctx\.estado|lerEstado|mudarEstado|mudarEm|consultar\(|onLine|saldo|timer|estados/;

test('o índice usa o Eu Preciso de verdade', () => {
  assert.equal(ferramenta('preciso'), PRECISO);
  assert.equal(PRECISO.guardaEstado, false);
  assert.equal(PRECISO.aoSair, 'desmontar');
});

test('cartões padrão: Me ajuda, Pausa, Mais tempo, Água, Banheiro, Dor, Não quero', () => {
  const cfg = PRECISO.padrao();
  assert.deepEqual(cfg.cartoes.map(c => c.texto), ['Me ajuda', 'Pausa', 'Mais tempo', 'Água', 'Banheiro', 'Dor', 'Não quero']);
  assert.deepEqual(cfg.cartoes.map(c => c.tipo), ['ajuda', 'pausa', 'outro', 'necessidade', 'necessidade', 'necessidade', 'recusa']);
  assert.deepEqual(PRECISO.problemas(cfg), []);
});

test('de 2 a 8 cartões; cartão sem texto não publica', () => {
  const cfg = PRECISO.padrao();
  assert.equal(PRECISO.sanear({ ...cfg, cartoes: [...cfg.cartoes, ...cfg.cartoes] }).cartoes.length, 8);
  assert.deepEqual(PRECISO.problemas(PRECISO.sanear({ ...cfg, cartoes: [cfg.cartoes[0]] })), ['preciso-poucos-cartoes']);
  const vazio = PRECISO.sanear({ ...cfg, cartoes: [cfg.cartoes[0], { ...cfg.cartoes[1], texto: '  ' }] });
  assert.deepEqual(PRECISO.problemas(vazio), ['preciso-cartao-sem-texto']);
});

test('cfgParaCrianca tira modalidades, orientação e código da agenda (trava 5)', () => {
  const cfg = PRECISO.sanear({ ...PRECISO.padrao(), orientacao: 'TESTE-ORIENTACAO-123', codigoAgenda: 'TESTE-AGENDA-123', modalidades: ['fala'] });
  const crianca = PRECISO.cfgParaCrianca(cfg);
  assert.deepEqual(Object.keys(crianca), ['cartoes']);
  assert.ok(!JSON.stringify(crianca).includes('TESTE-'));
});

test('o Comunicar pode abrir o Eu Preciso: o primeiro nível conta para a trava 8', () => {
  const p = perfilPadrao({ apelido: 'Teste A', personagem: 'lume', partida: 'rotinaFichas' });
  p.comunicar.abre = 'preciso';
  assert.deepEqual(validarParaPublicar(p), []);
  p.cfg.preciso.cartoes = p.cfg.preciso.cartoes.filter(c => c.tipo !== 'recusa');
  assert.deepEqual(validarParaPublicar(p), ['comunicar-sem-recusa']);
});

test('trava 1: Eu Preciso e o Comunicar não leem estado de outra ferramenta, saldo, timer nem a internet', () => {
  const preciso = fonte('ferramentas/preciso.js');
  const imports = [...preciso.matchAll(/^import .* from '([^']+)';$/gm)].map(m => m[1]);
  // voz-chave: regra pura (T32); toque: regra pura do gesto das opções motoras (Etapa 6, E4)
  assert.deepEqual(imports.sort(), ['../nucleo/cartao.js', '../nucleo/toque.js', '../nucleo/voz-chave.js', './base.js']);
  assert.equal((semComentario(preciso).match(USOS) || [null])[0], null, 'preciso.js lê estado ou internet');
  const toque = fonte('nucleo/toque.js');
  assert.deepEqual([...toque.matchAll(/^import .* from '([^']+)';$/gm)].map(m => m[1]).sort(), ['./prancha.js', './sanear.js'], 'toque.js segue regra pura');
  assert.equal((semComentario(toque).match(USOS) || [null])[0], null, 'toque.js lê estado ou internet');
  const telas = fonte('nucleo/telas.js');
  const inicio = telas.indexOf('/* ---------- Comunicar ---------- */');
  const fim = telas.indexOf('/* ----------', inicio + 10);
  assert.ok(inicio > 0 && fim > inicio, 'seção do Comunicar marcada no telas.js');
  const comunicar = semComentario(telas.slice(inicio, fim));
  assert.equal((comunicar.match(USOS) || [null])[0], null, 'o Comunicar lê estado ou internet');
  for (const proibido of ['mudar(', 'faixa.ativa', 'pode(']) assert.ok(!comunicar.includes(proibido), 'Comunicar: ' + proibido);
});
