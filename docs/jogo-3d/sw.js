/* Ilha do Farol: funciona sem internet depois da primeira abertura.
   Estratégia: rede primeiro (a homologação recebe a versão nova na hora); sem rede, usa a cópia guardada. */
const CACHE = 'jogo3d-0.5.0-3d.3-922cb690';
const ARQUIVOS = [
  './', './index.html', './estilo.css', './arte.js', './app.js', './lugares.js', './manifest.webmanifest',
  '../jogo/icones/icone-192.png', '../jogo/icones/icone-512.png', '../jogo/icones/icone-180.png',
  '../jogo/audio/falas.json', '../jogo/img/arte.json',
  './cena3d/amigos.js',
  './cena3d/cena3d.css',
  './cena3d/coisas.js',
  './cena3d/contas.js',
  './cena3d/elenco.js',
  './cena3d/encaixe.js',
  './cena3d/lib/three-0.186.1.min.js',
  './cena3d/lugares3d.js',
  './cena3d/lume.js',
  './cena3d/massa.js',
  './cena3d/motor.js',
  './cena3d/mundo.js',
  './cena3d/pintura.js',
  './cena3d/rosto.js',
  './cena3d/vila.js',
];

// ao instalar, pede cada arquivo à rede: o áudio mudou sem mudar de nome, e a cópia de até 10 min do navegador traria a voz velha
const daRede = lista => lista.map(u => new Request(u, { cache: 'reload' }));

self.addEventListener('install', ev => {
  // guarda também todas as imagens listadas em img/arte.json, para o jogo abrir inteiro sem internet
  ev.waitUntil((async () => {
    const c = await caches.open(CACHE);
    await c.addAll(daRede(ARQUIVOS));
    try {
      const mapa = await (await fetch('../jogo/img/arte.json', { cache: 'no-cache' })).json();
      await c.addAll(daRede(Object.values(mapa).map(f => '../jogo/img/' + f)));
      // as falas gravadas também, para a voz funcionar sem internet
      const falas = await (await fetch('../jogo/audio/falas.json', { cache: 'no-cache' })).json();
      await c.addAll(daRede([...new Set(Object.values(falas).map(a => '../jogo/audio/' + a.f))]));
    } catch (e) {
      // faltou um arquivo. Com uma versão já funcionando no aparelho, a nova não entra: a anterior segue completa e ele
      // tenta de novo na próxima abertura. Em aparelho novo, entra assim mesmo e guarda cada arquivo quando for usado.
      if (self.registration.active) throw e;
    }
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', ev => {
  ev.waitUntil(
    caches.keys()
      .then(chaves => Promise.all(chaves.filter(k => k.startsWith('jogo3d-') && k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

const prazo = ms => new Promise((_, reject) => setTimeout(() => reject(new Error('prazo')), ms));
const boa = r => r && (r.ok || r.type === 'opaque');

self.addEventListener('fetch', ev => {
  const req = ev.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  const fonte = url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com';
  if (url.origin !== self.location.origin && !fonte) return;
  const guardar = caches.open(CACHE);
  // a resposta da rede entra no cache mesmo quando chega depois do prazo: rede lenta não trava a versão nova
  const rede = fetch(req).then(async r => { if (boa(r)) await (await guardar).put(req, r.clone()); return r; });
  ev.waitUntil(rede.catch(() => {}));
  ev.respondWith((async () => {
    const cache = await guardar;
    let resp = null;
    try { resp = await Promise.race([rede, prazo(fonte ? 6000 : 4000)]); } catch (erro) { /* sem rede ou lenta: vai para a cópia */ }
    if (boa(resp)) return resp;
    // erro do servidor (404, 503) ou sem rede: a cópia guardada vale mais que a página de erro
    const guardado = await cache.match(req, { ignoreSearch: true });
    if (guardado) return guardado;
    if (req.mode === 'navigate') {
      const pagina = await cache.match('./index.html');
      if (pagina) return pagina;
    }
    if (resp) return resp;
    return rede;
  })());
});
