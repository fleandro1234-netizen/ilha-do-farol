// Tarefa 8: chave da fala (a mesma da 0.4.2), catálogo de frases fixas e as gravações copiadas para ilha/audio.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chaveFala, audioDaFala, falaComVoz } from '../ilha/js/nucleo/voz-chave.js';
import { FALAS, fala, MOLDES, ITENS_DE_ROTINA } from '../ilha/js/nucleo/falas.js';
import { catalogoCompleto } from '../ferramentas/frases_de_fabrica.mjs';

const AUDIO = fileURLToPath(new URL('../ilha/audio/', import.meta.url));
const ANTIGO = JSON.parse(readFileSync(fileURLToPath(new URL('../docs/jogo/audio/falas.json', import.meta.url)), 'utf8'));

test('chaveFala dá as chaves do docs/jogo/audio/falas.json', () => {
  assert.equal(chaveFala({ quem: 'tuca', texto: 'Tudo bem!' }), 'd1dc0fa4b5b83635');
  assert.equal(chaveFala({ texto: 'Isso!' }), '5a5215286727a495');
  assert.ok(ANTIGO['d1dc0fa4b5b83635'] && ANTIGO['5a5215286727a495']);
});

test('audioDaFala só devolve a gravação quando texto e falante conferem', () => {
  const k = chaveFala({ texto: 'Isso!' });
  const falas = { [k]: { f: 'v/x.mp3', t: 'Isso!', q: 'lume', d: 1 } };
  assert.equal(audioDaFala(falas, { texto: 'Isso!' }).f, 'v/x.mp3');
  assert.equal(audioDaFala({ [k]: { f: 'v/x.mp3', t: 'Isso.', q: 'lume', d: 1 } }, { texto: 'Isso!' }), null);
  assert.equal(audioDaFala({ [k]: { f: 'v/x.mp3', t: 'Isso!', q: 'tuca', d: 1 } }, { texto: 'Isso!' }), null);
  assert.equal(audioDaFala(falas, { texto: 'Outra frase.' }), null);
  assert.equal(audioDaFala(null, { texto: 'Isso!' }), null);
});

test('catálogo: sem travessão, até 200 caracteres, ids sem repetição', () => {
  const ids = new Set();
  for (const f of FALAS) {
    assert.ok(!/[–—]/.test(f.texto), f.id);
    assert.ok(f.texto.length > 0 && f.texto.length <= 200, f.id);
    assert.ok(!ids.has(f.id), 'repetido: ' + f.id);
    ids.add(f.id);
  }
  assert.equal(fala('cartao.naoQuero').texto, 'Não quero');
  assert.equal(MOLDES.primeiro('Tomar café'), 'Primeiro: tomar café.');
  assert.throws(() => fala('nao.existe'), /fala-desconhecida/);
  assert.equal(ITENS_DE_ROTINA.length, 10);
});

test('todo arquivo de ilha/audio/v é usado pelo falas.json, e toda entrada aponta para arquivo que existe', () => {
  const falas = JSON.parse(readFileSync(join(AUDIO, 'falas.json'), 'utf8'));
  const usados = new Set(Object.values(falas).map(a => a.f));
  for (const n of readdirSync(join(AUDIO, 'v'))) assert.ok(usados.has('v/' + n), 'sobrando: ' + n);
  for (const a of Object.values(falas)) assert.ok(existsSync(join(AUDIO, a.f)), 'faltando: ' + a.f);
});

test('cada gravação é de uma fala do catálogo (mesmo texto e falante); as 18 copiadas da 0.4.2 são iguais às de lá', () => {
  // Tarefa 33: as gravações novas da V2 (frases fixas e de fábrica) são conferidas em falas.test.mjs
  const falas = JSON.parse(readFileSync(join(AUDIO, 'falas.json'), 'utf8'));
  const doCatalogo = new Map(catalogoCompleto().map(f => [f.chave, f]));
  let daAntiga = 0;
  for (const [k, a] of Object.entries(falas)) {
    const f = doCatalogo.get(k);
    assert.ok(f && f.texto === a.t && f.quem === a.q, 'fora do catálogo: ' + a.t);
    if (!ANTIGO[k]) continue;
    daAntiga++;
    assert.deepEqual(a, ANTIGO[k]);
    assert.deepEqual(readFileSync(join(AUDIO, a.f)), readFileSync(fileURLToPath(new URL('../docs/jogo/audio/' + a.f, import.meta.url))));
  }
  assert.equal(daAntiga, 18);
});

test('fala de cartão, página ou etapa: a gravação do adulto vai junto; "calado" e texto vazio não falam; id estranho fica fora', () => {
  assert.deepEqual(falaComVoz('Me ajuda', 'padrao'), { texto: 'Me ajuda', quem: 'lume' });
  assert.deepEqual(falaComVoz('Me ajuda', 'midia:m-teste1'), { texto: 'Me ajuda', quem: 'lume', gravacao: 'midia:m-teste1' });
  assert.equal(falaComVoz('Me ajuda', 'calado'), null);
  assert.equal(falaComVoz('  ', 'padrao'), null);
  assert.deepEqual(falaComVoz('Me ajuda', 'midia:../x'), { texto: 'Me ajuda', quem: 'lume' });
  // a chave da gravação do catálogo não muda por causa da gravação do adulto
  assert.equal(chaveFala(falaComVoz('Me ajuda', 'midia:m-teste1')), chaveFala({ texto: 'Me ajuda', quem: 'lume' }));
});
