/*
 * Service worker do CRM (app instalável).
 *
 * - Páginas: sempre da rede (o CRM depende de dados ao vivo). Sem internet,
 *   mostra a página offline.
 * - Arquivos do build (/assets/*, com hash no nome): cache primeiro; nunca
 *   ficam velhos porque cada versão nova tem outro nome.
 * - Ícones e manifesto: cache, atualizado em segundo plano.
 * - Dados (Supabase) e qualquer outra coisa: direto da rede, nunca em cache.
 *
 * Ao mudar este arquivo, troque VERSAO para limpar os caches antigos.
 */
const VERSAO = "jt-crm-v1";
const OFFLINE = "/offline.html";
const PRE_CACHE = [OFFLINE, "/icons/icon-192.png", "/icons/apple-touch-icon.png"];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(VERSAO)
      .then((cache) => cache.addAll(PRE_CACHE))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((chaves) =>
        Promise.all(chaves.filter((c) => c !== VERSAO).map((c) => caches.delete(c))),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  if (req.mode === "navigate") {
    event.respondWith(fetch(req).catch(() => caches.match(OFFLINE)));
    return;
  }

  if (url.pathname.startsWith("/assets/")) {
    event.respondWith(
      caches.match(req).then(
        (cache) =>
          cache ||
          fetch(req).then((resp) => {
            if (resp.ok) {
              const copia = resp.clone();
              caches.open(VERSAO).then((c) => c.put(req, copia));
            }
            return resp;
          }),
      ),
    );
    return;
  }

  if (url.pathname.startsWith("/icons/") || url.pathname === "/manifest.webmanifest") {
    event.respondWith(
      caches.match(req).then((cache) => {
        const rede = fetch(req)
          .then((resp) => {
            if (resp.ok) {
              const copia = resp.clone();
              caches.open(VERSAO).then((c) => c.put(req, copia));
            }
            return resp;
          })
          .catch(() => cache);
        return cache || rede;
      }),
    );
  }
});
