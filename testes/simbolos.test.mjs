import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { adaptadorMemoria, criarLoja } from '../ilha/js/nucleo/loja.js';
import { guardarMidia } from '../ilha/js/nucleo/midia.js';
import { buscarSimbolos, imagensDaBiblioteca } from '../ilha/js/nucleo/simbolos.js';

const raiz = fileURLToPath(new URL('..', import.meta.url));
const simbolos = join(raiz, 'ilha', 'simbolos');
const andar = pasta => readdirSync(pasta, { withFileTypes: true }).flatMap(entrada => {
  const caminho = join(pasta, entrada.name);
  return entrada.isDirectory() ? andar(caminho) : [caminho];
});

test('índice lista todos os símbolos usados e todos os WebP', () => {
  const indiceArquivo = join(simbolos, 'indice.json');
  assert.ok(existsSync(indiceArquivo), 'rode ferramentas/baixar_simbolos.py antes deste teste');
  const indice = JSON.parse(readFileSync(indiceArquivo, 'utf8'));
  const ids = indice.map(item => item.id);
  assert.equal(new Set(ids).size, ids.length, 'ids repetidos no índice');
  const porId = new Map(indice.map(item => [item.id, item]));
  const citados = new Set();
  for (const arquivo of andar(join(raiz, 'ilha', 'js')).filter(nome => nome.endsWith('.js'))) {
    const texto = readFileSync(arquivo, 'utf8');
    for (const resultado of texto.matchAll(/simbolo:([a-z0-9-]+)/g)) citados.add(resultado[1]);
  }
  for (const id of citados) {
    const item = porId.get(id);
    assert.ok(item, 'símbolo ausente do índice: ' + id);
    assert.ok(existsSync(join(simbolos, item.arquivo)), 'arquivo ausente: ' + item.arquivo);
  }
  const arquivosDoIndice = new Set(indice.map(item => item.arquivo));
  for (const nome of readdirSync(simbolos).filter(nome => nome.endsWith('.webp'))) {
    assert.ok(arquivosDoIndice.has(nome), 'WebP fora do índice: ' + nome);
  }
});

test('busca símbolos sem depender de acento, maiúscula ou categoria', () => {
  const indice = [
    { id: 'agua', palavra: 'Água', categoria: 'beber' },
    { id: 'pegar', palavra: 'Pegar agora', categoria: 'essencial' },
    { id: 'agitar', palavra: 'Agitar', categoria: 'sentimentos' },
  ];
  assert.deepEqual(buscarSimbolos(indice, 'agua').map(item => item.palavra), ['Água']);
  assert.deepEqual(buscarSimbolos(indice, 'AGUA').map(item => item.palavra), ['Água']);
  const resultado = buscarSimbolos(indice, 'ag');
  assert.equal(resultado[0].palavra, 'Agitar');
  assert.ok(resultado.findIndex(item => item.palavra === 'Água') < resultado.findIndex(item => item.palavra === 'Pegar agora'));
  assert.deepEqual(buscarSimbolos(indice, '', { categoria: 'beber' }).map(item => item.id), ['agua']);
});

test('crédito do ARASAAC está na licença e nos créditos do aparelho', () => {
  const credito = 'Pictogramas: Sergio Palao. Origem: ARASAAC (Governo de Aragão). Licença: CC BY-NC-SA.';
  assert.ok(readFileSync(join(simbolos, 'LICENCA.md'), 'utf8').includes(credito));
  assert.ok(readFileSync(join(raiz, 'ilha', 'js', 'adulto', 'aparelho.js'), 'utf8').includes(credito));
});

test('biblioteca não mostra mídia de outro perfil e não devolve blob', async () => {
  const loja = criarLoja(adaptadorMemoria());
  await guardarMidia(loja, { dono: 'Teste A', tipo: 'jpeg', blob: new Blob(['A']), origem: 'foto do adulto', identifica: true });
  const comum = await guardarMidia(loja, { dono: 'aparelho', tipo: 'png', blob: new Blob(['B']), origem: 'foto do adulto' });
  const deA = await imagensDaBiblioteca(loja, 'Teste A');
  const deB = await imagensDaBiblioteca(loja, 'Teste B');
  assert.equal(deA.length, 2);
  assert.deepEqual(deB.map(item => item.id), [comum]);
  assert.ok(deA.every(item => !Object.hasOwn(item, 'blob')));
});

test('a gravação de voz (wav) não aparece em Minhas imagens da Biblioteca (Etapa 6, G4)', async () => {
  const loja = criarLoja(adaptadorMemoria());
  const foto = await guardarMidia(loja, { dono: 'Teste A', tipo: 'webp', blob: new Blob(['F']), origem: 'foto do adulto' });
  await guardarMidia(loja, { dono: 'Teste A', tipo: 'wav', blob: new Blob(['R']), origem: 'gravação do adulto' });
  await guardarMidia(loja, { dono: 'aparelho', tipo: 'wav', blob: new Blob(['S']), origem: 'gravação do adulto' });
  const lista = await imagensDaBiblioteca(loja, 'Teste A');
  assert.deepEqual(lista.map(item => item.id), [foto]);
  assert.deepEqual(lista.map(item => item.tipo), ['webp']);
});

test('o cartão Onde usa o ARASAAC 32872 com o X azul, não o X vermelho do 7764 (Etapa 6, E5)', () => {
  // o ARASAAC marca lugar com um X vermelho, que a criança lê como "errado"; o 32872 ("onde está?") tem a pessoa
  // procurando e o X foi pintado de azul aqui (a licença permite adaptar). Rodar o baixar_simbolos.py traz o vermelho
  // de volta: este teste pega isso pela impressão digital do arquivo.
  const indice = JSON.parse(readFileSync(join(simbolos, 'indice.json'), 'utf8'));
  assert.equal(indice.find(item => item.id === 'onde').arasaac, 32872);
  const digital = createHash('sha256').update(readFileSync(join(simbolos, 'onde.webp'))).digest('hex');
  assert.equal(digital, '524fd76136006e2b6b2d50e53094bb18dd8b144d57db90a52a6bc1a639464957');
  assert.match(readFileSync(join(simbolos, 'LICENCA.md'), 'utf8'), /32872.*X.*azul/s);
});
