// Tarefa 6: mídia com dono, tipo pelos bytes, isolamento entre perfis, limpeza e espaço cheio.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { adaptadorMemoria, criarLoja } from '../ilha/js/nucleo/loja.js';
import { tipoPelosBytes, guardarMidia, lerMidia, referenciasDoPerfil, limparMidiasSemUso, apagarMidiaSeSemUso, gravacoesDoPerfil, ordemParaReusar } from '../ilha/js/nucleo/midia.js';
import { naFila } from '../ilha/js/nucleo/fila.js';
import { criarPerfil, editarRascunho, publicar, lerPerfil } from '../ilha/js/nucleo/perfis.js';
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

// Etapa 6, G5: 'Apagar gravação' tira o áudio do aparelho quando ninguém mais usa.
const wav = () => new Blob([bytes(0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x41, 0x56, 0x45)]);
const comVoz = (loja, id, n, voz) => editarRascunho(loja, id, r => { r.comunicar.cartoesRapidos[n].voz = voz; });

test('G5: gravação tirada do único cartão sai do aparelho, mesmo chamada sem esperar a edição', async () => {
  const loja = criarLoja(adaptadorMemoria());
  const id = await criarPerfil(loja, { apelido: 'Teste A', personagem: 'lume', partida: 'rotinaFichas' });
  const m = await guardarMidia(loja, { dono: id, tipo: 'wav', blob: wav() });
  await comVoz(loja, id, 0, 'midia:' + m);
  comVoz(loja, id, 0, 'padrao'); // sem await: a fila do perfil põe a limpeza depois da edição
  assert.equal(await apagarMidiaSeSemUso(loja, id, m), 'apagada');
  assert.equal(await loja.ler('midia', m), undefined);
});

test('G5: dois cartões com a mesma gravação: só sai quando o segundo também deixa de usar', async () => {
  const loja = criarLoja(adaptadorMemoria());
  const id = await criarPerfil(loja, { apelido: 'Teste A', personagem: 'lume', partida: 'rotinaFichas' });
  const m = await guardarMidia(loja, { dono: id, tipo: 'wav', blob: wav() });
  await comVoz(loja, id, 0, 'midia:' + m);
  await comVoz(loja, id, 1, 'midia:' + m);
  comVoz(loja, id, 0, 'padrao');
  assert.equal(await apagarMidiaSeSemUso(loja, id, m), 'em-uso');
  assert.ok(await loja.ler('midia', m), 'o cartão 1 ainda usa');
  comVoz(loja, id, 1, 'calado');
  assert.equal(await apagarMidiaSeSemUso(loja, id, m), 'apagada');
  assert.equal(await loja.ler('midia', m), undefined);
});

test('G5: gravação publicada fica enquanto o publicado ou uma versão usa', async () => {
  const loja = criarLoja(adaptadorMemoria());
  const id = await criarPerfil(loja, { apelido: 'Teste A', personagem: 'lume', partida: 'rotinaFichas' });
  const m = await guardarMidia(loja, { dono: id, tipo: 'wav', blob: wav() });
  await comVoz(loja, id, 0, 'midia:' + m);
  await publicar(loja, id, {});
  comVoz(loja, id, 0, 'padrao');
  assert.equal(await apagarMidiaSeSemUso(loja, id, m), 'publicada');
  assert.ok(await loja.ler('midia', m));
  await publicar(loja, id, {}); // publicado sem a gravação; a versão 1 ainda usa
  assert.equal(await apagarMidiaSeSemUso(loja, id, m), 'publicada', 'a versão 1 guarda');
  assert.ok(await loja.ler('midia', m));
});

test('G5: só apaga gravação (wav) do próprio perfil', async () => {
  const loja = criarLoja(adaptadorMemoria());
  const a = await criarPerfil(loja, { apelido: 'Teste A', personagem: 'lume', partida: 'rotinaFichas' });
  const b = await criarPerfil(loja, { apelido: 'Teste B', personagem: 'tuca', partida: 'rotinaFichas' });
  const foto = await guardarMidia(loja, { dono: a, tipo: 'jpeg', blob: blobDe(0xFF, 0xD8, 0xFF) });
  const deB = await guardarMidia(loja, { dono: b, tipo: 'wav', blob: wav() });
  assert.equal(await apagarMidiaSeSemUso(loja, a, foto), 'ausente', 'foto não é gravação');
  assert.ok(await loja.ler('midia', foto));
  assert.equal(await apagarMidiaSeSemUso(loja, a, deB), 'ausente', 'gravação de outro perfil');
  assert.ok(await loja.ler('midia', deB));
  assert.equal(await apagarMidiaSeSemUso(loja, a, 'mNaoExiste'), 'ausente');
});

test('G5: a limpeza espera a edição que está na frente da fila, mesmo lenta', async () => {
  const loja = criarLoja(adaptadorMemoria());
  const id = await criarPerfil(loja, { apelido: 'Teste A', personagem: 'lume', partida: 'rotinaFichas' });
  const m = await guardarMidia(loja, { dono: id, tipo: 'wav', blob: wav() });
  await comVoz(loja, id, 0, 'midia:' + m);
  naFila(loja, 'perfil:' + id, () => new Promise(r => setTimeout(r, 40))); // algo lento do perfil na frente
  comVoz(loja, id, 0, 'padrao');
  assert.equal(await apagarMidiaSeSemUso(loja, id, m), 'apagada');
});

// Etapa 6, G3: reaproveitar uma gravação já feita no mesmo perfil.
test('G3: a gravação guarda o texto que ela diz, até 40 letras; sem texto, nada', async () => {
  const loja = criarLoja(adaptadorMemoria());
  const a = await guardarMidia(loja, { dono: 'p1', tipo: 'wav', blob: wav(), texto: 'Água' });
  assert.equal((await loja.ler('midia', a)).texto, 'Água');
  const longa = await guardarMidia(loja, { dono: 'p1', tipo: 'wav', blob: wav(), texto: 'é'.repeat(60) });
  assert.equal((await loja.ler('midia', longa)).texto, 'é'.repeat(40));
  const sem = await guardarMidia(loja, { dono: 'p1', tipo: 'wav', blob: wav() });
  assert.equal('texto' in (await loja.ler('midia', sem)), false);
});

test('G3: gravações para reaproveitar: só as wav deste perfil que o rascunho usa, mais novas primeiro', async () => {
  const loja = criarLoja(adaptadorMemoria());
  const id = await criarPerfil(loja, { apelido: 'Teste A', personagem: 'lume', partida: 'rotinaFichas' });
  const outro = await criarPerfil(loja, { apelido: 'Teste B', personagem: 'tuca', partida: 'rotinaFichas' });
  const pcm = n => new Blob([new Uint8Array(44 + n)]);
  const por = (mid, dono, blob, extra) => loja.gravar('midia', mid, { id: mid, dono, tipo: 'wav', blob, origem: 'gravação do adulto', licenca: '', identifica: false, ...extra });
  await por('m1', id, pcm(32000), { texto: 'Água', criadoEm: 1000 });
  await por('m2', id, pcm(64000), { criadoEm: 2000 });
  await por('m3', id, pcm(32000), { texto: 'Solta', criadoEm: 3000 });
  await por('m9', outro, pcm(32000), { texto: 'De outro', criadoEm: 4000 });
  await loja.gravar('midia', 'f1', { id: 'f1', dono: id, tipo: 'jpeg', blob: blobDe(0xFF, 0xD8, 0xFF), criadoEm: 5000 });
  await editarRascunho(loja, id, r => {
    r.comunicar.cartoesRapidos[0].voz = 'midia:m1';
    r.comunicar.cartoesRapidos[1].voz = 'midia:m2';
    r.comunicar.cartoesRapidos[2].voz = 'midia:m9'; // modelo vindo de outro perfil: não é gravação deste
    r.comunicar.cartoesRapidos[3].figura = 'midia:f1';
  });
  await editarRascunho(loja, outro, r => { r.comunicar.cartoesRapidos[0].voz = 'midia:m9'; });
  const { rascunho } = await lerPerfil(loja, id);
  const lista = await gravacoesDoPerfil(loja, id, rascunho);
  assert.deepEqual(lista.map(g => [g.id, g.texto, g.segundos]), [['m2', '', 2], ['m1', 'Água', 1]]);
  assert.deepEqual(ordemParaReusar(lista, ' água ').map(g => g.id), ['m1', 'm2'], 'a do mesmo texto primeiro');
  assert.deepEqual(ordemParaReusar(lista, 'Banheiro').map(g => g.id), ['m2', 'm1'], 'sem texto igual: mais novas primeiro');
  assert.deepEqual(await gravacoesDoPerfil(loja, id, null), []);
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
