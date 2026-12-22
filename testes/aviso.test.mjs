// O endereço antigo (docs/jogo, GitHub Pages). Na Tarefa 34 (a6ed80e) ele virou um aviso com o endereço da V2; em
// 11/12/2026 (36b52f5) o jogo 0.4.2 voltou, porque a psicóloga usa o jogo com sessão guiada nas consultas. A V2 segue
// em ilha-do-farol.pages.dev. Para voltar ao aviso: index.html e sw.js de docs/jogo como no 7117fd5, e este arquivo e
// o teste de docs/jogo do casca.test.mjs como estavam antes do commit que os mudou. Desde a 0.4.5 (21/12/2026, voz nova)
// o sw.js difere da 0.4.2 só no que está em sw-do-jogo.mjs, para o aparelho guardar as falas novas.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { swDoJogo } from './sw-do-jogo.mjs';
import { execFileSync } from 'node:child_process';

const RAIZ = new URL('..', import.meta.url);
const JOGO = new URL('../docs/jogo/', import.meta.url);
const lf = s => s.replace(/\r\n/g, '\n');
const daEtiqueta = arq => lf(execFileSync('git', ['show', '807e413:docs/jogo/' + arq], { cwd: RAIZ, encoding: 'utf8' }));

test('o endereço antigo serve o jogo: página igual à da etiqueta ilha-0.4.2 e service worker igual, fora o cache dos arquivos novos', () => {
  for (const arq of ['index.html', 'sw.js']) {
    const esperado = arq === 'sw.js' ? swDoJogo(daEtiqueta(arq)) : daEtiqueta(arq);
    assert.equal(lf(readFileSync(new URL(arq, JOGO), 'utf8')), esperado, arq + ' igual ao da 0.4.2');
  }
  const html = readFileSync(new URL('index.html', JOGO), 'utf8');
  assert.doesNotMatch(html, /mudou de endereço/, 'o aviso saiu');
  assert.match(html, /<script/i, 'o jogo roda');
});
