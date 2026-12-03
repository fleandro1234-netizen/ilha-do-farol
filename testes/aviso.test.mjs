// Tarefa 34: o endereço antigo (docs/jogo, GitHub Pages) vira um aviso com o endereço da V2, e o service worker da
// 0.4.2 é trocado por um que apaga só as cópias dela e se desliga.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const JOGO = new URL('../docs/jogo/', import.meta.url);
const HTML = readFileSync(new URL('index.html', JOGO), 'utf8');
const SW = readFileSync(new URL('sw.js', JOGO), 'utf8');

test('a página antiga é só o aviso: endereço da V2, sem script, sem manifesto, sem travessão', () => {
  assert.ok(HTML.includes('href="https://ilha-do-farol.pages.dev/"'));
  assert.ok(HTML.includes('A Ilha do Farol mudou de endereço'));
  assert.doesNotMatch(HTML, /<script/i);
  assert.doesNotMatch(HTML, /rel="manifest"/);
  assert.doesNotMatch(HTML, /fonts\.googleapis|[–—]/);
});

test('o service worker novo apaga só os caches "ilha-farol" e se desliga, sem atender pedido', async () => {
  const ouvintes = {}, apagados = [];
  let desligou = 0, pulou = 0;
  const self = {
    addEventListener: (tipo, fn) => { ouvintes[tipo] = fn; },
    skipWaiting: async () => { pulou++; },
    registration: { unregister: async () => { desligou++; return true; } },
  };
  const caches = {
    keys: async () => ['ilha-farol-0.4.2', 'ilha-farol-0.4.1', 'outro-site-v1', 'workbox-precache-v2'],
    delete: async k => { apagados.push(k); return true; },
  };
  vm.runInNewContext(SW, { self, caches });
  assert.deepEqual(Object.keys(ouvintes).sort(), ['activate', 'install']);
  const esperas = [];
  ouvintes.install({ waitUntil: p => esperas.push(p) });
  ouvintes.activate({ waitUntil: p => esperas.push(p) });
  await Promise.all(esperas);
  assert.equal(pulou, 1);
  assert.deepEqual(apagados.sort(), ['ilha-farol-0.4.1', 'ilha-farol-0.4.2']);
  assert.equal(desligou, 1);
});
