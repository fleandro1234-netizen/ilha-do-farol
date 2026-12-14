// O endereço antigo (docs/jogo, GitHub Pages). Na Tarefa 34 (a6ed80e) ele virou um aviso com o endereço da V2; em
// 11/12/2026 (36b52f5) o jogo 0.4.2 voltou, porque a psicóloga usa o jogo com sessão guiada nas consultas. A V2 segue
// em ilha-do-farol.pages.dev. Para voltar ao aviso: index.html e sw.js de docs/jogo como no 7117fd5, e este arquivo e
// o teste de docs/jogo do casca.test.mjs como estavam antes do commit que os mudou.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';

const RAIZ = new URL('..', import.meta.url);
const JOGO = new URL('../docs/jogo/', import.meta.url);
const lf = s => s.replace(/\r\n/g, '\n');
const daEtiqueta = arq => lf(execFileSync('git', ['show', '807e413:docs/jogo/' + arq], { cwd: RAIZ, encoding: 'utf8' }));

test('o endereço antigo serve o jogo 0.4.2 de novo: página e service worker iguais aos da etiqueta ilha-0.4.2', () => {
  for (const arq of ['index.html', 'sw.js']) {
    assert.equal(lf(readFileSync(new URL(arq, JOGO), 'utf8')), daEtiqueta(arq), arq + ' igual ao da 0.4.2');
  }
  const html = readFileSync(new URL('index.html', JOGO), 'utf8');
  assert.doesNotMatch(html, /mudou de endereço/, 'o aviso saiu');
  assert.match(html, /<script/i, 'o jogo roda');
});
