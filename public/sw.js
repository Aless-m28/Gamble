/* Royale Casino — service worker (Phase bonus 11) : app shell, GLB et assets hors ligne. */
const VERSION = 'royale-casino-v14-0';
const SHELL_CACHE = VERSION + '-shell';
const ASSET_CACHE = VERSION + '-assets';
const SHELL = ['./', './index.html', './manifest.webmanifest', './favicon.svg', './icons/icon-192.png', './icons/icon-512.png'];
const MODELS = ["./models/armchair.glb", "./models/astral_bonus_wheel.glb", "./models/astral_cascade_slot.glb", "./models/astral_holo_table.glb", "./models/astral_lamp.glb", "./models/astral_pod.glb", "./models/baccarat_table.glb", "./models/bar_counter.glb", "./models/bar_stool.glb", "./models/blackjack_table.glb", "./models/bottle.glb", "./models/card.glb", "./models/chandelier.glb", "./models/chips_black.glb", "./models/chips_blue.glb", "./models/chips_gold.glb", "./models/chips_green.glb", "./models/chips_red.glb", "./models/column.glb", "./models/craps_puck.glb", "./models/craps_table.glb", "./models/croupier.glb", "./models/entrance_arch.glb", "./models/fountain.glb", "./models/glass.glb", "./models/patron.glb", "./models/pendant_lamp.glb", "./models/pirate_barrel.glb", "./models/pirate_cannon.glb", "./models/pirate_table.glb", "./models/planter.glb", "./models/poker_table.glb", "./models/prize_wheel.glb", "./models/reception_desk.glb", "./models/roulette_table.glb", "./models/slot_ancient-egypt.glb", "./models/slot_classic-slots.glb", "./models/slot_cosmic-jackpot.glb", "./models/slot_dragon-treasure.glb", "./models/slot_golden-fortune.glb", "./models/slot_lucky-seven.glb", "./models/slot_mythic-legends.glb", "./models/slot_neon-nights.glb", "./models/slot_pirate-gold.glb", "./models/slot_royal-diamonds.glb", "./models/sofa.glb", "./models/statue.glb", "./models/vitrine.glb"];
const DRACO = ["./draco/draco_decoder.js", "./draco/draco_decoder.wasm", "./draco/draco_wasm_wrapper.js"];

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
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
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((k) => !k.startsWith(VERSION)).map((k) => caches.delete(k)));
    await self.clients.claim();
  })());
});

self.addEventListener('message', (event) => {
  if (event.data === 'SKIP_WAITING') self.skipWaiting();
  if (event.data === 'CACHE_INFO' && event.source) {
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
  if (req.mode === 'navigate') {
    event.respondWith((async () => {
      try {
        const fresh = await fetch(req);
        const c = await caches.open(SHELL_CACHE);
        c.put('./index.html', fresh.clone()).catch(() => {});
        return fresh;
      } catch {
        return (await caches.match('./index.html')) || (await caches.match('./')) || new Response('Hors ligne', { status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
      }
    })());
    return;
  }
  event.respondWith((async () => {
    const cached = await caches.match(req, { ignoreSearch: true });
    if (cached) return cached;
    try {
      const res = await fetch(req);
      if (res.ok && (url.pathname.includes('/assets/') || url.pathname.includes('/models/') || url.pathname.includes('/draco/') || url.pathname.includes('/icons/'))) {
        const c = await caches.open(ASSET_CACHE);
        c.put(req, res.clone()).catch(() => {});
      }
      return res;
    } catch {
      return new Response('', { status: 504 });
    }
  })());
});
