/**
 * Phase 40 — version publiée : `version.json` est écrit à chaque build avec un
 * identifiant unique, et l'application embarque le sien (`__BUILD_ID__`).
 * La comparaison des deux détecte une nouvelle version même si le HTML ou les
 * anciens fichiers sont encore en cache.
 */
export const VERSION_PATH = './version.json';
export const UPDATE_BUST_PARAM = '_v';

declare const __BUILD_ID__: string | undefined;

/** Identifiant de build de l'application en cours d'exécution. */
export function runningBuildId(): string {
  try {
    return typeof __BUILD_ID__ === 'string' && __BUILD_ID__.length > 0 ? __BUILD_ID__ : 'dev';
  } catch {
    return 'dev';
  }
}

/** Vrai si la version publiée diffère de la version en cours (nouvelle version disponible). */
export function isNewerBuild(remote: string | null | undefined, current: string): boolean {
  return typeof remote === 'string' && remote.trim().length > 0 && remote.trim() !== current;
}

/** Ajoute un paramètre anti-cache à l'URL de rechargement (contourne aussi un ancien service worker). */
export function withUpdateBust(href: string, stamp: number = Date.now()): string {
  try {
    const url = new URL(href);
    url.searchParams.set(UPDATE_BUST_PARAM, String(stamp));
    return url.toString();
  } catch {
    return href;
  }
}

/** Retire le paramètre anti-cache de l'URL après chargement ; null s'il est absent. */
export function stripUpdateBust(href: string): string | null {
  try {
    const url = new URL(href);
    if (!url.searchParams.has(UPDATE_BUST_PARAM)) return null;
    url.searchParams.delete(UPDATE_BUST_PARAM);
    return url.toString();
  } catch {
    return null;
  }
}

export type VersionFetch = (input: string, init?: { cache?: string }) => Promise<{ ok: boolean; json: () => Promise<unknown> }>;

/** Lit la version publiée sur le réseau, sans cache HTTP ni cache du service worker. */
export async function fetchRemoteBuild(
  fetchImpl: VersionFetch = fetch as unknown as VersionFetch,
  now: number = Date.now(),
): Promise<string | null> {
  try {
    const res = await fetchImpl(`${VERSION_PATH}?t=${now}`, { cache: 'no-store' });
    if (!res.ok) return null;
    const data = (await res.json()) as { id?: unknown } | null;
    const id = data && typeof data.id === 'string' ? data.id.trim() : '';
    return id.length > 0 ? id : null;
  } catch {
    return null;
  }
}
