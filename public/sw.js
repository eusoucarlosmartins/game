// sw.js — service worker do site de jogos (funciona offline)
// - Páginas: sempre a versão da internet; a guardada só entra sem rede (ou se a rede demorar)
// - Arquivos com código no nome (assets/): nunca mudam, saem direto do guardado
// - O resto: sai do guardado e se atualiza por trás
// IMPORTANTE: suba o número a cada publicação (é a versão que aparece no menu).
const CACHE = 'jogos-v79';
const APP_SHELL = ['./', './index.html', './manifest.webmanifest', './engarrafou.webmanifest', './engarrafou/icone-180.png', './trafego/', './futebol/', './fabrica/', './tampinha/', './taco/', './freada/', './chupao/', './tempestade/'];

/** Arquivos que não mudaram passam da versão anterior para esta, sem baixar de novo. @param {Cache} c @param {string} u */
async function reuse(c, u) {
  const page = await c.match(u);
  if (!page || !(page.headers.get('content-type') || '').includes('html')) return;
  const base = new URL(u, self.location.href), refs = [...(await page.text()).matchAll(/(?:src|href)="([^"]*assets\/[^"]+)"/g)];
  await Promise.all(refs.map(async ([, r]) => { const url = new URL(r, base).href, old = await caches.match(url); if (old) await c.put(url, old); }));
}

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches.open(CACHE).then((c) =>
      // Pre-cacheia somente o shell; assets com hash entram on-demand
      // 'reload': sem isso o navegador podia entregar (e a gente guardar) a página antiga
      Promise.all(APP_SHELL.map((u) => c.add(new Request(u, { cache: 'reload' })).then(() => reuse(c, u)).catch(() => {})))
    )
  );
  self.skipWaiting();
});

self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    const old = (await caches.keys()).filter((k) => k !== CACHE);
    await Promise.all(old.map((k) => caches.delete(k)));
    await self.clients.claim();
    // Atualização (havia cache de versão anterior): recarrega as abas abertas
    // para ninguém continuar rodando o código antigo servido do cache.
    if (old.length) {
      const wins = await self.clients.matchAll({ type: 'window' });
      wins.forEach((w) => w.navigate(w.url).catch(() => {}));
    }
  })());
});

/** Busca na internet e guarda a cópia. @param {Request} req @param {string} [key] */
async function fresh(req, key) {
  const resp = await fetch(req, { cache: 'no-cache' });
  if (resp.ok && !resp.redirected) {
    const copy = resp.clone();
    caches.open(CACHE).then((c) => c.put(key || req, copy)).catch(() => {});
  }
  return resp;
}

/** Arquivo do jogo: se a rede falhar ou o site responder erro, tenta mais duas vezes. @param {Request} req */
async function sure(req) {
  for (let n = 0; ; n++) {
    try { const r = await fresh(req); if (r.ok || n === 2) return r; } catch (err) { if (n === 2) throw err; }
    await new Promise((r) => setTimeout(r, 500 * (n + 1)));
  }
}

/** Página: internet primeiro; se falhar ou passar de 4 s, a guardada. @param {Request} req @param {URL} url */
async function page(req, url) {
  const key = url.origin + url.pathname; // ignora ?limpar e afins
  const net = fresh(req, key);
  const kept = await caches.match(key);
  if (!kept) return net.catch(async () => (await caches.match('./index.html')) || Response.error());
  const slow = new Promise((r) => setTimeout(() => r(kept), 4000));
  return Promise.race([net.then((r) => (r.status >= 500 ? kept : r)).catch(() => kept), slow]);
}

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (req.mode === 'navigate') { e.respondWith(page(req, url)); return; }
  e.respondWith((async () => {
    const kept = await caches.match(req);
    if (kept && url.pathname.includes('/assets/')) return kept;
    if (!kept) return url.pathname.includes('/assets/') ? sure(req) : fresh(req);
    const net = fresh(req);
    net.catch(() => {});
    return kept;
  })());
});
