/* Ilha do Farol V2: funciona sem internet depois da primeira abertura.
   Cache primeiro: abre sempre da cópia guardada (na hora, mesmo com Wi-Fi ruim). Cada versão é guardada inteira
   antes de valer, num cache só dela, então nunca há arquivos de versões diferentes misturados. A versão nova espera
   o "Atualizar agora" do adulto (ou a próxima abertura) e o cache velho sai depois da troca.
   A linha VERSAO é escrita por ferramentas/lista_recursos.mjs: muda sempre que muda algum arquivo do app. */
const VERSAO = '8c3cec8c9316';
const CACHE = 'ilha-v2-' + VERSAO;

async function avisar(msg) {
  const janelas = await self.clients.matchAll({ includeUncontrolled: true, type: 'window' });
  for (const j of janelas) j.postMessage(msg);
}

async function guardarTudo() {
  const resp = await fetch('recursos.json', { cache: 'reload' });
  if (!resp.ok) throw new Error('recursos ' + resp.status);
  const lista = await resp.json();
  if (lista.versao !== VERSAO) throw new Error('versao-misturada');
  const cache = await caches.open(CACHE);
  try {
    const total = lista.arquivos.length;
    let feito = 0;
    for (const a of lista.arquivos) {
      const r = await fetch(a.caminho, { cache: 'reload' });
      if (!r.ok) throw new Error('arquivo ' + a.caminho + ' ' + r.status);
      // o Cloudflare manda /index.html para /: resposta redirecionada não pode responder a uma navegação
      const limpa = r.redirected ? new Response(await r.blob(), { status: r.status, statusText: r.statusText, headers: r.headers }) : r;
      await cache.put(a.caminho, limpa);
      feito++;
      if (feito === total || feito % 10 === 0) await avisar({ tipo: 'guardando', feito, total });
    }
  } catch (e) {
    await caches.delete(CACHE); // nada pela metade
    throw e;
  }
  await avisar({ tipo: 'guardado', versao: VERSAO });
}

self.addEventListener('install', ev => { ev.waitUntil(guardarTudo()); });

self.addEventListener('activate', ev => {
  ev.waitUntil((async () => {
    for (const k of await caches.keys()) if (k.startsWith('ilha-v2-') && k !== CACHE) await caches.delete(k);
    await self.clients.claim();
  })());
});

self.addEventListener('message', ev => {
  if (ev.data && ev.data.tipo === 'pular') self.skipWaiting();
  if (ev.data && ev.data.tipo === 'versao' && ev.source) ev.source.postMessage({ tipo: 'versao', versao: VERSAO });
});

self.addEventListener('fetch', ev => {
  const req = ev.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  ev.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const navegacao = req.mode === 'navigate';
    let r = await cache.match(req, { ignoreSearch: navegacao });
    if (!r && navegacao) r = await cache.match('index.html');
    return r || fetch(req);
  })());
});
