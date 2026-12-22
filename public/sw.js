/* Royale Casino — service worker (Phase bonus 11, refonte cache Phase 40).
 * Garanties Phase 40 :
 *  - navigation (index.html) toujours réseau d'abord, avec `cache: 'no-store'`
 *    pour ne jamais resservir un vieil index.html depuis le cache HTTP ;
 *  - `version.json` n'est jamais intercepté ni mis en cache par le SW ;
 *  - assets hachés (`/assets/*.js`, `/assets/*.css`) : cache d'abord sans danger
 *    car leur nom change à chaque build ;
 *  - un nouveau SW attend (`SKIP_WAITING`) et n'efface les anciens caches qu'à
 *    l'activation ; l'application affiche « nouvelle version disponible » ;
 *  - hors ligne : index en cache sinon page HTML lisible (pas d'écran noir).
 */
const VERSION = 'royale-casino-v15-0';
const SHELL_CACHE = VERSION + '-shell';
const ASSET_CACHE = VERSION + '-assets';
const SHELL = ['./', './index.html', './manifest.webmanifest', './favicon.svg', './icons/icon-192.png', './icons/icon-512.png'];
const MODELS = ["./models/armchair.glb", "./models/astral_bonus_wheel.glb", "./models/astral_cascade_slot.glb", "./models/astral_holo_table.glb", "./models/astral_lamp.glb", "./models/astral_pod.glb", "./models/baccarat_table.glb", "./models/bar_counter.glb", "./models/bar_stool.glb", "./models/blackjack_table.glb", "./models/bottle.glb", "./models/card.glb", "./models/chandelier.glb", "./models/chips_black.glb", "./models/chips_blue.glb", "./models/chips_gold.glb", "./models/chips_green.glb", "./models/chips_red.glb", "./models/column.glb", "./models/craps_puck.glb", "./models/craps_table.glb", "./models/croupier.glb", "./models/entrance_arch.glb", "./models/fountain.glb", "./models/glass.glb", "./models/patron.glb", "./models/pendant_lamp.glb", "./models/pirate_barrel.glb", "./models/pirate_cannon.glb", "./models/pirate_table.glb", "./models/planter.glb", "./models/poker_table.glb", "./models/prize_wheel.glb", "./models/reception_desk.glb", "./models/roulette_table.glb", "./models/slot_ancient-egypt.glb", "./models/slot_classic-slots.glb", "./models/slot_cosmic-jackpot.glb", "./models/slot_dragon-treasure.glb", "./models/slot_golden-fortune.glb", "./models/slot_lucky-seven.glb", "./models/slot_mythic-legends.glb", "./models/slot_neon-nights.glb", "./models/slot_pirate-gold.glb", "./models/slot_royal-diamonds.glb", "./models/sofa.glb", "./models/statue.glb", "./models/vitrine.glb"];
const DRACO = ["./draco/draco_decoder.js", "./draco/draco_decoder.wasm", "./draco/draco_wasm_wrapper.js"];

const OFFLINE_HTML = '<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Royale Casino — hors ligne</title></head><body style="margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;padding:24px;box-sizing:border-box;background:radial-gradient(circle at 50% 25%,#2a1320,#07060b 70%);color:#f7efe2;font-family:Georgia,Times New Roman,serif;text-align:center"><div style="max-width:520px;padding:28px 24px;border-radius:18px;border:1px solid rgba(246,196,83,.55);background:rgba(14,10,18,.94)"><h1 style="margin:0 0 12px;font-size:26px;color:#ffe3a6">Royale Casino — hors ligne</h1><p style="margin:0 0 10px;font-size:16px;line-height:1.5;font-family:system-ui,Segoe UI,Arial,sans-serif;color:#efe3cf">Vous êtes hors ligne et cette page n’est pas encore en cache.</p><p style="margin:0 0 18px;font-size:13px;line-height:1.5;font-family:system-ui,Segoe UI,Arial,sans-serif;color:#cfc4b6">Reconnectez-vous à internet puis rechargez la page.</p><button type="button" onclick="location.reload()" style="cursor:pointer;padding:12px 24px;border-radius:999px;border:1px solid #ffe39a;background:linear-gradient(135deg,#f6c453,#d49a2a);color:#211406;font-weight:800;font-size:15px">Recharger la page</button></div></body></html>';

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    // Première installation (aucun SW actif) : on prend la main tout de suite.
    // Mise à jour (un SW actif existe) : on attend le feu vert de l'utilisateur (SKIP_WAITING).
    const firstInstall = !self.registration.active;
    const shell = await caches.open(SHELL_CACHE);
    await shell.addAll(SHELL.map((u) => new Request(u, { cache: 'reload' }))).catch(() => {});
    const assets = await caches.open(ASSET_CACHE);
    // Les GLB et Draco (~5,6 Mo) sont mis en cache dès l'installation pour jouer hors ligne.
    const all = [...MODELS, ...DRACO];
    for (let i = 0; i < all.length; i += 6) {
      await Promise.all(all.slice(i, i + 6).map(async (name) => {
        const url = name; // chemins déjà préfixés ./models/... ou ./draco/...
        try { const res = await fetch(url, { cache: 'reload' }); if (res.ok) await assets.put(url, res); } catch { /* hors ligne pendant l'installation */ }
      }));
    }
    if (firstInstall) await self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((k) => !k.startsWith(VERSION)).map((k) => caches.delete(k)));
    await self.clients.claim();
    const clients = await self.clients.matchAll({ type: 'window' });
    for (const client of clients) {
      try { client.postMessage({ type: 'SW_ACTIVATED', version: VERSION }); } catch { /* client parti */ }
    }
  })());
});

async function clearOldCaches() {
  const keys = await caches.keys();
  await Promise.all(keys.filter((k) => !k.startsWith(VERSION)).map((k) => caches.delete(k)));
}

self.addEventListener('message', (event) => {
  const data = event.data;
  const type = typeof data === 'string' ? data : data && data.type;
  if (type === 'SKIP_WAITING') {
    // Le nouveau SW prend la main immédiatement (l'utilisateur a accepté le rechargement).
    event.waitUntil(self.skipWaiting());
    return;
  }
  if (type === 'CLEAR_OLD_CACHES') {
    event.waitUntil(clearOldCaches());
    return;
  }
  if (type === 'CACHE_INFO' && event.source) {
    event.waitUntil((async () => {
      const names = (await caches.keys()).filter((k) => k.startsWith(VERSION));
      let entries = 0; let bytes = 0;
      for (const n of names) {
        const c = await caches.open(n);
        const reqs = await c.keys();
        entries += reqs.length;
        for (const r of reqs) { const res = await c.match(r); if (res) { const b = await res.clone().blob(); bytes += b.size; } }
      }
      event.source.postMessage({ type: 'CACHE_INFO', version: VERSION, names, entries, bytes });
    })());
  }
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return; // polices Google : réseau uniquement

  // Phase 40 — version.json : jamais intercepté, jamais mis en cache (réseau direct, no-store côté client).
  if (url.pathname.endsWith('/version.json')) return;

  const isHtmlRequest = req.mode === 'navigate' || url.pathname.endsWith('/') || url.pathname.endsWith('/index.html');
  if (isHtmlRequest) {
    // Réseau d'abord, sans cache HTTP : une nouvelle version d'index.html est toujours prise.
    event.respondWith((async () => {
      try {
        const fresh = await fetch(new Request(req.url, { cache: 'no-store', credentials: 'same-origin', redirect: 'follow' }));
        if (fresh && fresh.ok) {
          const copy = fresh.clone();
          caches.open(SHELL_CACHE).then((c) => c.put('./index.html', copy)).catch(() => {});
        }
        return fresh;
      } catch {
        const cached = (await caches.match('./index.html')) || (await caches.match('./'));
        if (cached) return cached;
        return new Response(OFFLINE_HTML, { status: 503, headers: { 'Content-Type': 'text/html; charset=utf-8' } });
      }
    })());
    return;
  }

  event.respondWith((async () => {
    const cached = await caches.match(req, { ignoreSearch: true });
    if (cached) return cached;
    try {
      const res = await fetch(req);
      const cacheable = res && res.ok && res.type === 'basic'
        && (url.pathname.includes('/assets/') || url.pathname.includes('/models/') || url.pathname.includes('/draco/') || url.pathname.includes('/icons/'));
      if (cacheable) {
        const copy = res.clone();
        caches.open(ASSET_CACHE).then((c) => c.put(req, copy)).catch(() => {});
      }
      return res;
    } catch {
      // Ressource manquante hors ligne : erreur réseau franche (le navigateur déclenche l'erreur de chargement).
      return new Response('', { status: 504, statusText: 'Offline' });
    }
  })());
});
