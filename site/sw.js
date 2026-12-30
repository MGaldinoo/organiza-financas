// Guarda uma cópia do site no aparelho, para abrir rápido e não dar tela branca sem internet.
// Sempre tenta a versão nova primeiro. Os dados (/api) nunca são guardados aqui.

const COPIA = 'organiza-v1';

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (evento) => evento.waitUntil(self.clients.claim()));

self.addEventListener('fetch', (evento) => {
  const { request: pedido } = evento;
  const endereco = new URL(pedido.url);
  const naoGuardar = pedido.method !== 'GET'
    || endereco.origin !== location.origin
    || endereco.pathname.startsWith('/api/');
  if (naoGuardar) return;

  evento.respondWith((async () => {
    const copia = await caches.open(COPIA);
    try {
      const resposta = await fetch(pedido);
      if (resposta.ok) await copia.put(pedido, resposta.clone());
      return resposta;
    } catch (erro) {
      const guardada = await copia.match(pedido);
      if (guardada) return guardada;
      throw erro;
    }
  })());
});
