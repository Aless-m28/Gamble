import { fetchRemoteBuild, isNewerBuild, runningBuildId, stripUpdateBust, withUpdateBust } from './version';

/** Phase bonus 11 — PWA : enregistrement du service worker, invitation d'installation et infos de cache. */
export interface InstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}
export interface CacheInfo { version: string; names: string[]; entries: number; bytes: number }
export interface PwaState {
  canInstall: boolean;
  swReady: boolean;
  swControlled: boolean;
  offline: boolean;
  /** Phase 40 : une version plus récente est publiée (version.json ou service worker en attente). */
  updateAvailable: boolean;
  runningBuild: string;
  remoteBuild: string;
}

type Listener = () => void;
let promptEvent: InstallPromptEvent | null = null;
let swReady = false;
let swControlled = false;
let offline = typeof navigator !== 'undefined' ? !navigator.onLine : false;
let updateAvailable = false;
let remoteBuild = '';
let applyingUpdate = false;
let swRegistration: ServiceWorkerRegistration | null = null;
let watchStarted = false;
let watchTimer: number | null = null;
const listeners = new Set<Listener>();
const emit = () => listeners.forEach((l) => l());

export function subscribePwa(fn: Listener): () => void {
  listeners.add(fn);
  return () => { listeners.delete(fn); };
}
export function getPwaState(): PwaState {
  return {
    canInstall: promptEvent !== null,
    swReady,
    swControlled,
    offline,
    updateAvailable,
    runningBuild: runningBuildId(),
    remoteBuild,
  };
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
    sw?.controller?.postMessage({ type: 'CACHE_INFO' });
    window.setTimeout(() => { navigator.serviceWorker.removeEventListener('message', onMsg); void direct().then(resolve); }, 600);
  });
}

/** Signale qu'une nouvelle version est publiée (sans écraser une alerte déjà affichée). */
function markUpdate(remote: string, reason: 'version' | 'sw-waiting' | 'sw-installed'): void {
  if (!updateAvailable) {
    // eslint-disable-next-line no-console
    console.info(`[Royale] Nouvelle version détectée (${reason})`, remote);
  }
  if (remote) remoteBuild = remote;
  if (updateAvailable) {
    emit();
    return;
  }
  updateAvailable = true;
  emit();
}

/**
 * Vérifie `version.json` (réseau, no-store, hors cache du service worker).
 * Renvoie true si une nouvelle version est disponible.
 */
export async function checkForUpdate(): Promise<boolean> {
  if (typeof window === 'undefined') return false;
  const remote = await fetchRemoteBuild();
  if (isNewerBuild(remote, runningBuildId())) {
    markUpdate(remote!, 'version');
    return true;
  }
  // Pas de différence de version.json : on demande quand même au navigateur de vérifier sw.js.
  if (swRegistration) void swRegistration.update().catch(() => {});
  return false;
}

/**
 * Recharge vers la nouvelle version : prévient le service worker en attente,
 * puis navigue avec un paramètre anti-cache (même un ancien service worker qui
 * ferait un fetch simple ne peut pas resservir l'ancien index.html).
 */
export function applyUpdate(): void {
  if (typeof window === 'undefined' || applyingUpdate) return;
  applyingUpdate = true;
  let reloaded = false;
  const reload = () => {
    if (reloaded) return;
    reloaded = true;
    window.location.replace(withUpdateBust(window.location.href));
  };
  try {
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.controller?.postMessage({ type: 'CLEAR_OLD_CACHES' });
      swRegistration?.waiting?.postMessage({ type: 'SKIP_WAITING' });
      navigator.serviceWorker.addEventListener('controllerchange', reload, { once: true });
    }
  } catch {
    /* le rechargement ci-dessous suffit */
  }
  window.setTimeout(reload, 400);
}

/** À appeler une fois au démarrage (production) : enregistre ./sw.js et écoute les événements PWA. */
export function registerSW(): void {
  if (typeof window === 'undefined') return;
  // Phase 40 : nettoie le paramètre anti-cache laissé par un rechargement de mise à jour.
  const clean = stripUpdateBust(window.location.href);
  if (clean) {
    try { window.history.replaceState(null, '', clean); } catch { /* URL inchangée */ }
  }
  const onPrompt = (e: Event) => { e.preventDefault(); promptEvent = e as InstallPromptEvent; emit(); };
  window.addEventListener('beforeinstallprompt', onPrompt);
  window.addEventListener('appinstalled', () => { promptEvent = null; emit(); });
  window.addEventListener('online', () => { offline = false; emit(); });
  window.addEventListener('offline', () => { offline = true; emit(); });

  // Phase 40 : surveillance de version (chargement, retour sur l'onglet, focus, toutes les 2 min).
  if (!watchStarted) {
    watchStarted = true;
    const check = () => { void checkForUpdate(); };
    window.addEventListener('focus', check);
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') check(); });
    window.addEventListener('load', () => { window.setTimeout(check, 900); });
    watchTimer = window.setInterval(check, 120_000);
  }

  if (!('serviceWorker' in navigator)) return;
  navigator.serviceWorker.addEventListener('controllerchange', () => { swControlled = true; emit(); });
  window.addEventListener('load', () => {
    // Le SW n'est enregistré qu'en production (le build sert ./sw.js à côté d'index.html).
    if (!import.meta.env.PROD) return;
    navigator.serviceWorker.register('./sw.js', { scope: './', updateViaCache: 'none' }).then((reg) => {
      swRegistration = reg;
      swReady = true;
      swControlled = !!navigator.serviceWorker.controller;
      emit();
      // Un nouveau service worker attend déjà : nouvelle version disponible.
      if (reg.waiting && navigator.serviceWorker.controller) markUpdate('', 'sw-waiting');
      reg.addEventListener('updatefound', () => {
        const installing = reg.installing;
        if (!installing) return;
        installing.addEventListener('statechange', () => {
          if (installing.state === 'installed' && navigator.serviceWorker.controller) markUpdate('', 'sw-installed');
        });
      });
      void reg.update().catch(() => {});
      void checkForUpdate();
    }).catch(() => { swReady = false; emit(); });
  });
}

/** Arrête la surveillance (tests). */
export function stopVersionWatchForTests(): void {
  if (watchTimer !== null) {
    window.clearInterval(watchTimer);
    watchTimer = null;
  }
  watchStarted = false;
  updateAvailable = false;
  remoteBuild = '';
  applyingUpdate = false;
  swRegistration = null;
}
