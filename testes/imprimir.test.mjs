// Tarefa 25: impressão das pranchas e dos cartões (regra da página, nó de impressão e CSS de impressão).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { paginar, porPagina, montarImpressao, CREDITO_ARASAAC, ipadInstalado } from '../ilha/js/adulto/imprimir.js';

const cartoes = n => Array.from({ length: n }, (_, i) => ({ id: 'c' + i, texto: 'Teste ' + i, figura: 'simbolo:agua' }));

// el() de mentira: árvore de objetos com a lista de atributos, para ler sem DOM
const el = (tag, props = {}, ...filhos) => ({ tag, props: props || {}, filhos: filhos.flat(Infinity).filter(f => f !== null && f !== undefined && f !== false) });
const figura = (ref, rotulo) => el('img', { alt: rotulo, 'data-ref': ref });
const textoDe = n => (typeof n === 'string' ? n : n.filhos.map(textoDe).join(' '));
const todos = (n, f, saida = []) => { if (typeof n !== 'string') { if (f(n)) saida.push(n); n.filhos.forEach(x => todos(x, f, saida)); } return saida; };

test('12 cartões de 4 cm: 3 colunas, 4 linhas, 1 página; 13 cartões dão 2 páginas', () => {
  const a = paginar(cartoes(12), 4);
  assert.deepEqual([a.colunas, a.linhas, a.paginas.length], [3, 4, 1]);
  const b = paginar(cartoes(13), 4);
  assert.deepEqual(b.paginas.map(p => p.length), [12, 1]);
});

test('3 cm cabem 4 colunas; 5 cm cabem 3; outro tamanho é recusado', () => {
  assert.equal(porPagina(3).colunas, 4);
  assert.equal(porPagina(5).colunas, 3);
  assert.deepEqual(porPagina(3), { colunas: 4, linhas: 5 });
  assert.deepEqual(porPagina(5), { colunas: 3, linhas: 3 });
  assert.throws(() => paginar(cartoes(1), 6), /tamanho-invalido/);
});

test('casa vazia e cartão sem texto nem figura não vão para o papel', () => {
  assert.equal(paginar([null, { texto: ' ', figura: null }, ...cartoes(2)], 4).paginas[0].length, 2);
});

test('o nó de impressão tem o crédito do ARASAAC em toda página e nenhum style=', () => {
  const no = montarImpressao({ titulo: 'Prancha de Teste A', cartoes: cartoes(30), tamanhoCm: 4 }, { el, figura });
  const paginas = todos(no, n => n.props['data-teste'] === 'impressao-pagina');
  assert.equal(paginas.length, 3);
  for (const p of paginas) assert.ok(textoDe(p).includes(CREDITO_ARASAAC), 'crédito na página');
  assert.equal(todos(no, n => 'style' in n.props).length, 0);
  assert.deepEqual(no.props.class, ['impressao', 'cartao-4cm']);
  assert.match(textoDe(paginas[1]), /Prancha de Teste A \(2 de 3\)/);
});

test('estilo.css: o @media print esconde a moldura e mostra só o nó de impressão; tamanhos por classe', () => {
  const css = readFileSync(new URL('../ilha/estilo.css', import.meta.url), 'utf8');
  const bloco = css.slice(css.indexOf('@media print'));
  assert.ok(css.includes('@media print'), 'tem @media print');
  assert.match(bloco, /\.moldura[^{]*\{[^}]*display:\s*none/, 'esconde a moldura');
  assert.match(bloco, /\.impressao[^{]*\{[^}]*display:\s*block/, 'mostra o nó de impressão');
  for (const t of [3, 4, 5]) assert.ok(css.includes('.cartao-' + t + 'cm'), 'classe .cartao-' + t + 'cm');
  assert.match(css, /\.impressao\s*\{[^}]*display:\s*none/, 'fora da impressão, o nó não aparece na tela');
});

test('iPad com a Ilha instalada: aviso para abrir no Safari; no Safari ou em outro aparelho, não', () => {
  const mm = m => () => ({ matches: m });
  assert.equal(ipadInstalado({ userAgent: 'iPad', standalone: true }, mm(false)), true);
  assert.equal(ipadInstalado({ userAgent: 'Macintosh', platform: 'MacIntel', maxTouchPoints: 5 }, mm(true)), true);
  assert.equal(ipadInstalado({ userAgent: 'iPad', standalone: false }, mm(false)), false);
  assert.equal(ipadInstalado({ userAgent: 'Android', standalone: false }, mm(true)), false);
});
