/* Ilha do Farol 0.4.2: o jogo mudou para https://ilha-do-farol.pages.dev/ e este endereço virou um aviso.
   Este service worker substitui o da 0.4.2: apaga só as cópias guardadas por ela (caches "ilha-farol...", porque a
   origem github.io é dividida com outras páginas) e se desliga. Não toca nos dados do aparelho. */
self.addEventListener('install', ev => { ev.waitUntil(self.skipWaiting()); });

self.addEventListener('activate', ev => {
  ev.waitUntil((async () => {
    const chaves = await caches.keys();
    await Promise.all(chaves.filter(k => k.startsWith('ilha-farol')).map(k => caches.delete(k)));
    await self.registration.unregister();
  })());
});
