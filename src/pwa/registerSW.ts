/** Phase bonus 11 — PWA : enregistrement du service worker, invitation d'installation et infos de cache. */
export interface InstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}
export interface CacheInfo { version: string; names: string[]; entries: number; bytes: number }

type Listener = () => void;
let promptEvent: InstallPromptEvent | null = null;
let swReady = false;
let swControlled = false;
let offline = typeof navigator !== 'undefined' ? !navigator.onLine : false;
const listeners = new Set<Listener>();
const emit = () => listeners.forEach((l) => l());

export function subscribePwa(fn: Listener): () => void {
  listeners.add(fn);
  return () => { listeners.delete(fn); };
}
export function getPwaState(): { canInstall: boolean; swReady: boolean; swControlled: boolean; offline: boolean } {
  return { canInstall: promptEvent !== null, swReady, swControlled, offline };
}
export async function promptInstall(): Promise<'accepted' | 'dismissed' | 'unavailable'> {
  const ev = promptEvent;
  if (!ev) return 'unavailable';
  try {
    await ev.prompt();
    const choice = await ev.userChoice;
    promptEvent = null;
    emit();
    return choice.outcome;
  } catch {
    return 'unavailable';
  }
}
/** Infos de cache : demande au service worker (ou lecture directe des caches). */
export async function getCacheInfo(): Promise<CacheInfo> {
  if (typeof caches === 'undefined' || typeof navigator === 'undefined' || !('serviceWorker' in navigator)) {
    return { version: '', names: [], entries: 0, bytes: 0 };
  }
  const direct = async (): Promise<CacheInfo> => {
    const names = (await caches.keys()).filter((k) => k.startsWith('royale-casino-'));
    let entries = 0; let bytes = 0;
    for (const n of names) {
      const c = await caches.open(n);
      const reqs = await c.keys();
      entries += reqs.length;
      for (const r of reqs) { const res = await c.match(r); if (res) bytes += (await res.clone().blob()).size; }
    }
    return { version: names[0] ?? '', names, entries, bytes };
  };
  return new Promise((resolve) => {
    const sw = navigator.serviceWorker;
    const onMsg = (ev: MessageEvent) => {
      const d = ev.data as { type?: string; version?: string; names?: string[]; entries?: number; bytes?: number } | null;
      if (d && d.type === 'CACHE_INFO') {
        navigator.serviceWorker.removeEventListener('message', onMsg);
        resolve({ version: d.version ?? '', names: d.names ?? [], entries: d.entries ?? 0, bytes: d.bytes ?? 0 });
      }
    };
    navigator.serviceWorker.addEventListener('message', onMsg);
    sw?.controller?.postMessage('CACHE_INFO');
    window.setTimeout(() => { navigator.serviceWorker.removeEventListener('message', onMsg); void direct().then(resolve); }, 600);
  });
}

/** À appeler une fois au démarrage (production) : enregistre ./sw.js et écoute les événements PWA. */
export function registerSW(): void {
  if (typeof window === 'undefined') return;
  const onPrompt = (e: Event) => { e.preventDefault(); promptEvent = e as InstallPromptEvent; emit(); };
  window.addEventListener('beforeinstallprompt', onPrompt);
  window.addEventListener('appinstalled', () => { promptEvent = null; emit(); });
  window.addEventListener('online', () => { offline = false; emit(); });
  window.addEventListener('offline', () => { offline = true; emit(); });
  if (!('serviceWorker' in navigator)) return;
  navigator.serviceWorker.addEventListener('controllerchange', () => { swControlled = true; emit(); });
  window.addEventListener('load', () => {
    // Le SW n'est enregistré qu'en production (le build sert ./sw.js à côté d'index.html).
    if (!import.meta.env.PROD) return;
    navigator.serviceWorker.register('./sw.js', { scope: './' }).then((reg) => {
      swReady = true; swControlled = !!navigator.serviceWorker.controller; emit();
      void reg.update().catch(() => {});
    }).catch(() => { swReady = false; emit(); });
  });
}
