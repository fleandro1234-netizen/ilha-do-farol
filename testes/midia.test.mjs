// Tarefa 6: mídia com dono, tipo pelos bytes, isolamento entre perfis, limpeza e espaço cheio.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { adaptadorMemoria, criarLoja } from '../ilha/js/nucleo/loja.js';
import { tipoPelosBytes, guardarMidia, lerMidia, referenciasDoPerfil, limparMidiasSemUso } from '../ilha/js/nucleo/midia.js';
import { criarPerfil, editarRascunho, publicar } from '../ilha/js/nucleo/perfis.js';
import { registrarFerramenta } from '../ilha/js/ferramentas/indice.js';
import { FERRAMENTA as FALSA } from './ajuda/ferramenta-falsa.mjs';

registrarFerramenta(FALSA);
const bytes = (...b) => new Uint8Array(b);
const blobDe = (...b) => new Blob([bytes(...b)]);

test('tipo pelos bytes, nunca pelo nome', () => {
  assert.equal(tipoPelosBytes(bytes(0x3C, 0x68, 0x74, 0x6D, 0x6C)), null, 'HTML com nome foto.png');
  assert.equal(tipoPelosBytes(bytes(0xFF, 0xD8, 0xFF, 0xE0)), 'jpeg');
  assert.equal(tipoPelosBytes(bytes(0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A, 0)), 'png');
  assert.equal(tipoPelosBytes(bytes(0x52, 0x49, 0x46, 0x46, 1, 2, 3, 4, 0x57, 0x45, 0x42, 0x50)), 'webp');
  assert.equal(tipoPelosBytes(bytes(0x52, 0x49, 0x46, 0x46, 1, 2, 3, 4, 0x57, 0x41, 0x56, 0x45)), null, 'WAV não é foto');
  assert.equal(tipoPelosBytes(bytes(0xFF, 0xD8)), null, 'curto demais');
  assert.equal(tipoPelosBytes(new Uint8Array(0)), null);
});

test('lerMidia: a de A não sai para B; a do aparelho sai para os dois (trava 9)', async () => {
  const loja = criarLoja(adaptadorMemoria());
  const idA = await guardarMidia(loja, { dono: 'A', tipo: 'jpeg', blob: blobDe(0xFF, 0xD8, 0xFF), identifica: true });
  const idX = await guardarMidia(loja, { dono: 'aparelho', tipo: 'png', blob: blobDe(1, 2) });
  assert.equal(await lerMidia(loja, idA, 'B'), null);
  assert.ok((await lerMidia(loja, idA, 'A')) instanceof Blob);
  assert.ok((await lerMidia(loja, idX, 'A')) instanceof Blob);
  assert.ok((await lerMidia(loja, idX, 'B')) instanceof Blob);
  assert.equal(await lerMidia(loja, 'naoexiste', 'A'), null);
});

test('foto que identifica não pode ter dono aparelho', async () => {
  const loja = criarLoja(adaptadorMemoria());
  await assert.rejects(guardarMidia(loja, { dono: 'aparelho', tipo: 'jpeg', blob: blobDe(1), identifica: true }), /foto-identifica/);
  assert.deepEqual(await loja.listar('midia'), []);
  await assert.rejects(guardarMidia(loja, { dono: 'A', tipo: 'gif', blob: blobDe(1) }), /tipo-invalido/);
});

test('referenciasDoPerfil acha midia:<id> em qualquer lugar do perfil', () => {
  const p = { cfg: { a: { figura: 'midia:m1', lista: [{ figura: 'midia:m2' }, { figura: 'arte:bau' }] } }, comunicar: { cartoesRapidos: [{ figura: 'simbolo:agua' }] } };
  assert.deepEqual([...referenciasDoPerfil(p)].sort(), ['m1', 'm2']);
});

test('foto usada só na versão 3 fica; depois que a versão 3 sai das 30, sai também', async () => {
  const loja = criarLoja(adaptadorMemoria());
  const id = await criarPerfil(loja, { apelido: 'Teste A', personagem: 'lume', partida: 'rotinaFichas' });
  const m = await guardarMidia(loja, { dono: id, tipo: 'jpeg', blob: blobDe(0xFF, 0xD8, 0xFF) });
  await publicar(loja, id, {});
  await publicar(loja, id, {});
  await editarRascunho(loja, id, r => { r.cfg['teste-contador'].figura = 'midia:' + m; });
  await publicar(loja, id, {}); // versão 3 com a foto
  await editarRascunho(loja, id, r => { r.cfg['teste-contador'].figura = null; });
  await publicar(loja, id, {}); // versão 4 sem a foto; rascunho e publicado também sem
  assert.equal(await limparMidiasSemUso(loja), 0);
  assert.ok(await loja.ler('midia', m), 'a versão 3 ainda usa');
  for (let i = 0; i < 29; i++) await publicar(loja, id, {}); // versões 5 a 33: a 3 sai
  assert.equal(await limparMidiasSemUso(loja), 1);
  assert.equal(await loja.ler('midia', m), undefined);
});

test('mídia sem uso de nenhum perfil sai; a de outro perfil que usa fica', async () => {
  const loja = criarLoja(adaptadorMemoria());
  const a = await criarPerfil(loja, { apelido: 'Teste A', personagem: 'lume', partida: 'rotinaFichas' });
  const b = await criarPerfil(loja, { apelido: 'Teste B', personagem: 'tuca', partida: 'rotinaFichas' });
  const x = await guardarMidia(loja, { dono: 'aparelho', tipo: 'png', blob: blobDe(1) });
  const solta = await guardarMidia(loja, { dono: a, tipo: 'png', blob: blobDe(2) });
  await editarRascunho(loja, b, r => { r.comunicar.cartoesRapidos[0].figura = 'midia:' + x; });
  assert.equal(await limparMidiasSemUso(loja), 1);
  assert.ok(await loja.ler('midia', x));
  assert.equal(await loja.ler('midia', solta), undefined);
});

test('espaço cheio: sem-espaco e nada gravado pela metade', async () => {
  const quota = Object.assign(new Error('cheio'), { name: 'QuotaExceededError' });
  const ad = adaptadorMemoria({ falha: op => (op.colecao === 'midia' && op.chave !== 'm0' ? quota : null) });
  const loja = criarLoja(ad);
  await ad.put('midia', 'm0', { id: 'm0', dono: 'A' });
  const antes = await ad.todos('midia');
  await assert.rejects(guardarMidia(loja, { dono: 'A', tipo: 'jpeg', blob: blobDe(0xFF, 0xD8, 0xFF) }), /sem-espaco/);
  assert.deepEqual(await ad.todos('midia'), antes);
});
