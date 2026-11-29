// Tarefa 15: service worker simulado no Node (como na 0.4.2), recursos.json em dia e cobrindo o app inteiro.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync, readdirSync, statSync, existsSync, mkdtempSync, writeFileSync, mkdirSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { montarRecursos, textoDosRecursos, ILHA } from '../ferramentas/lista_recursos.mjs';
import { chavesUsadas } from '../ferramentas/copiar_arte.mjs';

const BASE = 'http://ilha.test/ilha/';
const CODIGO_SW = readFileSync(join(ILHA, 'sw.js'), 'utf8');
const RECURSOS = JSON.parse(readFileSync(join(ILHA, 'recursos.json'), 'utf8'));

/* ---------- Ambiente falso do service worker ---------- */
function criarCaches() {
  const nomes = new Map();
  const chave = (req, ignoreSearch) => { const u = new URL(typeof req === 'string' ? req : req.url, BASE); if (ignoreSearch) u.search = ''; return u.href; };
  const abrir = nome => {
    if (!nomes.has(nome)) nomes.set(nome, new Map());
    const m = nomes.get(nome);
    return {
      async put(req, resp) { m.set(chave(req), { corpo: Buffer.from(await resp.arrayBuffer()), tipo: resp.headers.get('content-type') }); },
      async match(req, { ignoreSearch = false } = {}) {
        const k = chave(req, ignoreSearch);
        for (const [kk, v] of m) if ((ignoreSearch ? chave(kk, true) : kk) === k) return new Response(v.corpo, { headers: { 'content-type': v.tipo || '' } });
        return undefined;
      },
    };
  };
  return { nomes, api: { open: async n => abrir(n), keys: async () => [...nomes.keys()], delete: async n => nomes.delete(n), has: async n => nomes.has(n) } };
}

function criarServidor(arquivos) {
  const s = { ligado: true, arquivos, pedidos: [] };
  s.fetch = async (req, _op) => {
    const url = new URL(typeof req === 'string' ? req : req.url, BASE);
    s.pedidos.push(url.pathname);
    if (!s.ligado) throw new TypeError('Failed to fetch');
    const caminho = decodeURIComponent(url.pathname.replace(/^\/ilha\//, '')) || 'index.html';
    if (!s.arquivos.has(caminho)) return new Response('nao achei', { status: 404 });
    return new Response(s.arquivos.get(caminho), { status: 200 });
  };
  return s;
}

function carregarSw(codigo, caches, servidor) {
  const ouvintes = {};
  const estado = { pulou: false, mensagens: [] };
  const self = {
    location: new URL('sw.js', BASE),
    addEventListener: (t, f) => { ouvintes[t] = f; },
    clients: { matchAll: async () => [{ postMessage: m => estado.mensagens.push(m) }], claim: async () => {} },
    skipWaiting: () => { estado.pulou = true; },
  };
  const ctx = vm.createContext({ self, caches: caches.api, fetch: servidor.fetch, Response, URL, console });
  vm.runInContext(codigo, ctx);
  const evento = async (tipo, dados = {}) => {
    const promessas = [];
    let resposta = null;
    ouvintes[tipo]({ ...dados, waitUntil: p => promessas.push(p), respondWith: p => { resposta = p; } });
    await Promise.all(promessas);
    return resposta;
  };
  return {
    estado,
    instalar: () => evento('install'),
    ativar: () => evento('activate'),
    pedir: async (caminho, { navegacao = false } = {}) => {
      const r = await evento('fetch', { request: { method: 'GET', url: new URL(caminho, BASE).href, mode: navegacao ? 'navigate' : 'cors' } });
      return r ? r : null;
    },
    mensagem: dados => evento('message', { data: dados }),
  };
}

function arquivosDoApp() {
  const m = new Map();
  for (const a of RECURSOS.arquivos) m.set(a.caminho, readFileSync(join(ILHA, a.caminho)));
  m.set('recursos.json', readFileSync(join(ILHA, 'recursos.json')));
  return m;
}

/* ---------- Testes ---------- */
test('sem rede, toda entrada do recursos.json sai do cache; navegação sem rede devolve o index.html guardado', async () => {
  const caches = criarCaches();
  const servidor = criarServidor(arquivosDoApp());
  const sw = carregarSw(CODIGO_SW, caches, servidor);
  await sw.instalar();
  await sw.ativar();
  assert.ok(sw.estado.mensagens.some(m => m.tipo === 'guardado'), 'avisa a página que guardou');
  assert.ok(sw.estado.mensagens.some(m => m.tipo === 'guardando' && m.feito === m.total), 'progresso até o fim');
  servidor.ligado = false;
  for (const a of RECURSOS.arquivos) {
    const r = await sw.pedir(a.caminho);
    assert.ok(r, 'sem resposta: ' + a.caminho);
    assert.deepEqual(Buffer.from(await r.arrayBuffer()), servidor.arquivos.get(a.caminho), a.caminho);
  }
  const nav = await sw.pedir('./?teste=1', { navegacao: true });
  assert.deepEqual(Buffer.from(await nav.arrayBuffer()), servidor.arquivos.get('index.html'));
});

test('versão nova instalando: os pedidos seguem no cache velho até o skipWaiting; depois o velho sai', async () => {
  const caches = criarCaches();
  const servidor = criarServidor(arquivosDoApp());
  const velho = carregarSw(CODIGO_SW, caches, servidor);
  await velho.instalar();
  await velho.ativar();
  // versão nova: um módulo mudou e a lista e o sw.js mudaram junto
  const novos = new Map(servidor.arquivos);
  novos.set('js/versao.js', Buffer.from("export const VERSAO = '9.9.9';\n"));
  const lista = { versao: 'abcdefabcdef', arquivos: RECURSOS.arquivos.map(a => (a.caminho === 'js/versao.js' ? { ...a, hash: 'novo' } : a)) };
  novos.set('recursos.json', Buffer.from(JSON.stringify(lista)));
  servidor.arquivos = novos;
  const codigoNovo = CODIGO_SW.replace(/const VERSAO = '[0-9a-f]*';/, "const VERSAO = 'abcdefabcdef';");
  const novo = carregarSw(codigoNovo, caches, servidor);
  await novo.instalar();
  // a rede está ligada e já serve a versão nova: o velho tem que responder do cache dele
  const antes = await velho.pedir('js/versao.js');
  assert.match(Buffer.from(await antes.arrayBuffer()).toString(), /2\.0\.0|VERSAO = '\d/, 'o velho ainda responde');
  assert.doesNotMatch(Buffer.from(await (await velho.pedir('js/versao.js')).arrayBuffer()).toString(), /9\.9\.9/);
  assert.equal(novo.estado.pulou, false, 'o novo espera');
  await novo.mensagem({ tipo: 'pular' });
  assert.equal(novo.estado.pulou, true, '"Atualizar agora" manda pular a espera');
  await novo.ativar();
  servidor.ligado = false;
  assert.deepEqual([...caches.nomes.keys()], ['ilha-v2-abcdefabcdef'], 'o cache velho saiu');
  assert.match(Buffer.from(await (await novo.pedir('js/versao.js')).arrayBuffer()).toString(), /9\.9\.9/);
});

test('auditoria: o index.html que veio redirecionado (o Cloudflare manda /index.html para /) é guardado limpo', async () => {
  const caches = criarCaches();
  const servidor = criarServidor(arquivosDoApp());
  const fetchOriginal = servidor.fetch;
  servidor.fetch = async (req, op) => {
    const r = await fetchOriginal(req, op);
    if (String(typeof req === 'string' ? req : req.url).endsWith('index.html')) Object.defineProperty(r, 'redirected', { value: true });
    return r;
  };
  const sw = carregarSw(CODIGO_SW, caches, servidor);
  await sw.instalar();
  servidor.ligado = false;
  const nav = await sw.pedir('./', { navegacao: true });
  assert.equal(nav.redirected, false);
  assert.deepEqual(Buffer.from(await nav.arrayBuffer()), servidor.arquivos.get('index.html'));
});

test('instalação com um arquivo faltando falha inteira e não deixa cache pela metade', async () => {
  const caches = criarCaches();
  const arquivos = arquivosDoApp();
  arquivos.delete(RECURSOS.arquivos.at(-1).caminho);
  const sw = carregarSw(CODIGO_SW, caches, criarServidor(arquivos));
  await assert.rejects(sw.instalar());
  assert.deepEqual([...caches.nomes.keys()], []);
});

test('recursos.json e sw.js em dia (rodar o gerador de novo dá o mesmo)', () => {
  const r = montarRecursos();
  assert.equal(readFileSync(join(ILHA, 'recursos.json'), 'utf8').replace(/\r\n/g, '\n'), textoDosRecursos(r), 'rode node ferramentas/lista_recursos.mjs');
  assert.match(CODIGO_SW, new RegExp(`const VERSAO = '${r.versao}';`));
});

test('mudar 1 byte de um módulo muda a versão; fim de linha CRLF não muda', () => {
  const pasta = mkdtempSync(join(tmpdir(), 'ilha-rec-'));
  mkdirSync(join(pasta, 'js'));
  writeFileSync(join(pasta, 'index.html'), '<p>a</p>\n');
  writeFileSync(join(pasta, 'js', 'a.js'), 'export const a = 1;\n');
  const v1 = montarRecursos(pasta).versao;
  writeFileSync(join(pasta, 'js', 'a.js'), 'export const a = 2;\n');
  const v2 = montarRecursos(pasta).versao;
  writeFileSync(join(pasta, 'js', 'a.js'), 'export const a = 2;\r\n');
  const v3 = montarRecursos(pasta).versao;
  assert.notEqual(v1, v2);
  assert.equal(v2, v3);
});

test('mudar só o código do sw.js muda a versão (cache novo; o velho nunca é apagado por uma troca que falhou); a linha VERSAO não conta', () => {
  const pasta = mkdtempSync(join(tmpdir(), 'ilha-rec-'));
  writeFileSync(join(pasta, 'index.html'), '<p>a</p>\n');
  writeFileSync(join(pasta, 'sw.js'), "const VERSAO = '';\nconst A = 1;\n");
  const v1 = montarRecursos(pasta).versao;
  writeFileSync(join(pasta, 'sw.js'), "const VERSAO = 'abc123';\nconst A = 1;\r\n");
  const v2 = montarRecursos(pasta).versao;
  writeFileSync(join(pasta, 'sw.js'), "const VERSAO = 'abc123';\nconst A = 2;\n");
  const v3 = montarRecursos(pasta).versao;
  assert.equal(v1, v2, 'a linha VERSAO e o fim de linha não mudam a versão');
  assert.notEqual(v2, v3, 'o código do sw.js muda a versão');
  assert.ok(!montarRecursos(pasta).arquivos.some(a => a.caminho === 'sw.js'), 'o sw.js continua fora da lista que ele mesmo guarda');
});

test('recursos.json cobre todo arquivo do app (js, arte usada, falas, símbolos) e nada que não existe', () => {
  const listados = new Set(RECURSOS.arquivos.map(a => a.caminho));
  const todos = p => readdirSync(p).flatMap(n => { const c = join(p, n); return statSync(c).isDirectory() ? todos(c) : [c]; });
  for (const c of todos(ILHA)) {
    const r = relative(ILHA, c).split(sep).join('/');
    if (['sw.js', 'recursos.json', '_headers'].includes(r)) continue;
    assert.ok(listados.has(r), 'fora do recursos.json: ' + r);
  }
  for (const a of RECURSOS.arquivos) assert.ok(existsSync(join(ILHA, a.caminho)), 'não existe: ' + a.caminho);
  const mapa = JSON.parse(readFileSync(join(ILHA, 'img', 'arte.json'), 'utf8'));
  for (const k of chavesUsadas()) if (mapa[k]) assert.ok(listados.has('img/' + mapa[k]), 'arte usada fora: ' + k);
  const falas = JSON.parse(readFileSync(join(ILHA, 'audio', 'falas.json'), 'utf8'));
  for (const a of Object.values(falas)) assert.ok(listados.has('audio/' + a.f), 'fala fora: ' + a.f);
  for (const c of ['index.html', 'estilo.css', 'js/principal.js', 'manifest.webmanifest']) assert.ok(listados.has(c), c);
});
