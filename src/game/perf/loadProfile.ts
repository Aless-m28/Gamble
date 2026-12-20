import type { BuildTimings } from '../../three/scenes/rooms/types';

/** Phase 28 — profil de chargement (mesures pures, affichées avec ?perf=1). */
export interface LoadProfile {
  domContentLoadedMs: number;
  loadEventMs: number | null;
  buildTotalMs: number;
  shellMs: number;
  roomsMsTotal: number;
  slowestRoom: { id: string; ms: number } | null;
  finalizeMs: number;
}

export function buildLoadProfile(nav: { domContentLoaded: number; loadEvent: number | null }, timings: BuildTimings | null): LoadProfile {
  const roomsMs = timings?.roomsMs ?? {};
  let slowestRoom: { id: string; ms: number } | null = null;
  let roomsMsTotal = 0;
  for (const [id, ms] of Object.entries(roomsMs)) {
    roomsMsTotal += Number.isFinite(ms) ? ms : 0;
    if (!slowestRoom || ms > slowestRoom.ms) slowestRoom = { id, ms };
  }
  const dom = Math.max(0, Number.isFinite(nav.domContentLoaded) ? nav.domContentLoaded : 0);
  return {
    domContentLoadedMs: Math.round(dom),
    loadEventMs: nav.loadEvent !== null && Number.isFinite(nav.loadEvent) ? Math.round(nav.loadEvent) : null,
    buildTotalMs: Math.round(timings?.totalMs ?? 0),
    shellMs: Math.round(timings?.shellMs ?? 0),
    roomsMsTotal: Math.round(roomsMsTotal),
    slowestRoom: slowestRoom ? { id: slowestRoom.id, ms: Math.round(slowestRoom.ms) } : null,
    finalizeMs: Math.round(timings?.finalizeMs ?? 0),
  };
}

/** Lit les temps de navigation du navigateur (0 si indisponible). */
export function readNavigationTimes(): { domContentLoaded: number; loadEvent: number | null } {
  if (typeof performance === 'undefined' || typeof performance.getEntriesByType !== 'function') {
    return { domContentLoaded: 0, loadEvent: null };
  }
  const entries = performance.getEntriesByType('navigation') as PerformanceNavigationTiming[];
  const nav = entries[0];
  if (!nav) return { domContentLoaded: 0, loadEvent: null };
  return {
    domContentLoaded: nav.domContentLoadedEventEnd || 0,
    loadEvent: nav.loadEventEnd > 0 ? nav.loadEventEnd : null,
  };
}

export function formatLoadProfile(p: LoadProfile | null): string {
  if (!p) return 'Profil de chargement : en cours…';
  const slow = p.slowestRoom ? ` · plus lente ${p.slowestRoom.id} ${p.slowestRoom.ms} ms` : '';
  return `Chargement : DOM ${p.domContentLoadedMs} ms · scène ${p.buildTotalMs} ms (coque ${p.shellMs} · salles ${p.roomsMsTotal}${slow} · final ${p.finalizeMs})`;
}
