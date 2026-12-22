// Tarefa 1: a casca da V2 (index.html, _headers, padrões proibidos, endereços de fora, travessões, 0.4.2 intocada).
import { createHash } from 'node:crypto';
import { APP_DA_VERSAO, semOSom, swDoJogo } from './sw-do-jogo.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';

const RAIZ = fileURLToPath(new URL('..', import.meta.url));
const ILHA = join(RAIZ, 'ilha');
const TEXTO = /\.(html|css|js|mjs|json|webmanifest|md|txt)$|_headers$/;
const PROIBIDOS = ['innerHTML', 'outerHTML =', 'outerHTML=', 'insertAdjacentHTML', 'DOMParser', 'createContextualFragment',
  'eval(', 'new Function', "setAttribute('style'", 'setAttribute("style"'];
const LIVRES_DE_ENDERECO = ['LICENCA.md', 'OFL.txt'];
const ENDERECOS_PERMITIDOS = ['http://www.w3.org/2000/svg', 'https://creativecommons.org/licenses/',
  'https://openfontlicense.org', 'https://arasaac.org'];

function arquivos(pasta) {
  if (!existsSync(pasta)) return [];
  return readdirSync(pasta).flatMap(n => {
    const c = join(pasta, n);
    return statSync(c).isDirectory() ? arquivos(c) : [c];
  });
}
const rel = c => relative(RAIZ, c).split(sep).join('/');
const nome = c => c.split(sep).pop();
const ler = c => readFileSync(c, 'utf8');

const CSP_HEADERS = () => {
  const h = ler(join(ILHA, '_headers'));
  const linha = h.split(/\r?\n/).find(l => l.trim().startsWith('Content-Security-Policy:'));
  return linha.split('Content-Security-Policy:')[1].trim();
};

test('index.html tem a meta CSP igual à do _headers, sem o frame-ancestors', () => {
  const html = ler(join(ILHA, 'index.html'));
  const m = html.match(/<meta http-equiv="Content-Security-Policy" content="([^"]+)">/);
  assert.ok(m, 'meta CSP ausente');
  const doCabecalho = CSP_HEADERS().split(';').map(s => s.trim()).filter(s => s && !s.startsWith('frame-ancestors')).join('; ');
  assert.equal(m[1], doCabecalho);
  assert.ok(CSP_HEADERS().includes("frame-ancestors 'none'"));
});

test('index.html sem Google Fonts, sem unsafe-inline, sem script embutido e sem style=', () => {
  const html = ler(join(ILHA, 'index.html'));
  assert.ok(!html.includes('fonts.googleapis'), 'Google Fonts');
  assert.ok(!html.includes('fonts.gstatic'), 'Google Fonts');
  assert.ok(!html.includes('unsafe-inline'), 'unsafe-inline');
  assert.ok(!/style=/.test(html), 'style=');
  const scripts = [...html.matchAll(/<script\b([^>]*)>/g)];
  assert.ok(scripts.length >= 1);
  for (const s of scripts) assert.match(s[1], /\bsrc="/, 'script sem src');
});

test('_headers tem as 7 linhas para /* e no-cache para sw.js e recursos.json', () => {
  const h = ler(join(ILHA, '_headers'));
  const blocos = {};
  let atual = null;
  for (const l of h.split(/\r?\n/)) {
    if (!l.trim() || l.trim().startsWith('#')) continue;
    if (!/^\s/.test(l)) { atual = l.trim(); blocos[atual] = []; } else blocos[atual].push(l.trim());
  }
  const tudo = blocos['/*'] || [];
  const esperado = [
    /^Content-Security-Policy: default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' blob: data:; media-src 'self' blob:; connect-src 'self'; font-src 'self'; worker-src 'self'; manifest-src 'self'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'$/,
    /^X-Frame-Options: DENY$/,
    /^X-Content-Type-Options: nosniff$/,
    /^Referrer-Policy: no-referrer$/,
    /^Permissions-Policy: camera=\(\), microphone=\(self\), geolocation=\(\), payment=\(\), usb=\(\)$/, // microfone desde a T32
    /^Strict-Transport-Security: max-age=31536000$/,
    /^Cross-Origin-Opener-Policy: same-origin$/,
  ];
  assert.equal(tudo.length, 7, 'linhas de /*: ' + tudo.length);
  for (const re of esperado) assert.ok(tudo.some(l => re.test(l)), 'falta ' + re);
  assert.deepEqual(blocos['/sw.js'], ['Cache-Control: no-cache']);
  assert.deepEqual(blocos['/recursos.json'], ['Cache-Control: no-cache']);
});

test('nenhum módulo de ilha/js fora do ui.js usa padrão proibido', () => {
  const achados = [];
  for (const c of arquivos(join(ILHA, 'js')).filter(c => c.endsWith('.js'))) {
    if (nome(c) === 'ui.js') continue;
    const t = ler(c);
    for (const p of PROIBIDOS) if (t.includes(p)) achados.push(rel(c) + ': ' + p);
  }
  assert.deepEqual(achados, []);
});

test('nenhum arquivo de ilha/ aponta para fora (fora o SVG e as licenças)', () => {
  const achados = [];
  for (const c of arquivos(ILHA).filter(c => TEXTO.test(c))) {
    if (LIVRES_DE_ENDERECO.includes(nome(c))) continue;
    for (const m of ler(c).matchAll(/https?:\/\/[^\s"'`)<>]+/g)) {
      if (!ENDERECOS_PERMITIDOS.some(p => m[0].startsWith(p))) achados.push(rel(c) + ': ' + m[0]);
    }
  }
  assert.deepEqual(achados, []);
});

test('nenhum arquivo de ilha/ tem travessão ou meia-risca (fora OFL.txt e LICENCA.md)', () => {
  const achados = [];
  for (const c of arquivos(ILHA).filter(c => TEXTO.test(c))) {
    if (LIVRES_DE_ENDERECO.includes(nome(c))) continue;
    const t = ler(c);
    if (t.includes('—') || t.includes('–')) achados.push(rel(c));
  }
  assert.deepEqual(achados, []);
});

test('docs/jogo é a 0.4.2 (807e413) com as falas regravadas e o conserto do som: fora isso e o número da versão, nada mudou nem sobrou', () => {
  // Tarefa 34 trocou index.html e sw.js por um aviso; em 11/12/2026 (36b52f5) o jogo voltou ao endereço antigo
  // (detalhes em aviso.test.mjs). Em 21/12/2026 a voz mudou (0.4.5): só os MP3, o falas.json (as durações) e a linha
  // da versão. Em 22/12/2026 (0.4.6) entrou o conserto do som no app.js. Arquivo novo sem commit também conta: o GitHub Pages serviria o que fosse enviado.
  const git = (...a) => execFileSync('git', a, { cwd: RAIZ, encoding: 'utf8', maxBuffer: 1 << 26 });
  const lf = t => t.replace(/\r\n/g, '\n');
  const eraAssim = arq => lf(git('show', '807e413:docs/jogo/' + arq));
  const eAssim = arq => lf(readFileSync(join(RAIZ, 'docs/jogo', arq), 'utf8'));
  const mudados = git('diff', '--name-status', '--no-renames', '807e413', '--', 'docs/jogo').split('\n').filter(Boolean).sort();
  const outros = mudados.filter(l => !/^M\tdocs\/jogo\/audio\/v\/[0-9a-f]{16}\.mp3$/.test(l));
  assert.deepEqual(outros, ['M\tdocs/jogo/app.js', 'M\tdocs/jogo/audio/falas.json', 'M\tdocs/jogo/sw.js']);
  assert.equal(mudados.length - outros.length, 346, 'as 346 falas foram regravadas');
  assert.equal(semOSom(eAssim('app.js')), semOSom(eraAssim('app.js')), 'no app.js só o som mudou');
  assert.equal(createHash('sha256').update(eAssim('app.js')).digest('hex'), APP_DA_VERSAO, 'o app.js é o conferido desta versão');
  assert.match(eAssim('app.js'), /const VERSAO = '0\.4\.6';/);
  assert.match(eAssim('sw.js'), /const CACHE = 'ilha-farol-0\.4\.6';/, 'o cache tem o mesmo número da versão');
  assert.equal(eAssim('sw.js'), swDoJogo(eraAssim('sw.js')));
  const semDuracao = t => Object.fromEntries(Object.entries(JSON.parse(t)).map(([k, a]) => [k, { f: a.f, t: a.t, q: a.q }]));
  assert.deepEqual(semDuracao(eAssim('audio/falas.json')), semDuracao(eraAssim('audio/falas.json')));
  const soltos = git('ls-files', '--others', '--exclude-standard', '--', 'docs/jogo').split('\n').filter(Boolean);
  assert.deepEqual(soltos, []);
});
