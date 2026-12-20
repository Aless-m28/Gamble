import type * as THREE from 'three';
import type { BuildTimings } from '../../three/scenes/rooms/types';
import { buildLoadProfile, readNavigationTimes, type LoadProfile } from './loadProfile';

export interface RoomPerfStat {
  room: string;
  calls: number;
  triangles: number;
  meshes: number;
}

export interface PerfSnapshot {
  fps: number;
  frameAvgMs: number;
  frameMaxMs: number;
  frameP95Ms: number;
  spikes50: number;
  spikes100: number;
  longTasks: number;
  lastLongTaskMs: number;
  calls: number;
  triangles: number;
  points: number;
  lines: number;
  geometries: number;
  textures: number;
  programs: number;
  memoryGeometries: number;
  memoryTextures: number;
  heapMB: number | null;
  updateMs: number;
  postMs: number;
  room: string;
  meshesInRoom: number;
  roomStats: RoomPerfStat[];
  quality: string;
  elapsedSec: number;
  /** Phase 25 : dernière préparation bloquante de salle (ms) et durée du fondu (ms). */
  roomPrepMs: number;
  roomFadeMs: number;
  roomSwitchCount: number;
  /** Phase 28 — profil de chargement (DOM + construction de la scène). */
  loadProfile: LoadProfile | null;
}

const WINDOW = 120;

/**
 * Collecteur de mesures de performance. Toujours actif (coût négligeable :
 * quelques lectures de `renderer.info` et un anneau de temps de frame).
 * Utilisé par le panneau `?perf=1`, par la qualité Auto et par les tests.
 */
export class PerfMonitor {
  private readonly times = new Float32Array(WINDOW);
  private head = 0;
  private count = 0;
  /** Les premières secondes (chargement, compilation des shaders) sont ignorées. */
  private warmupUntil = 0;
  private startTime = 0;

  spikes50 = 0;
  spikes100 = 0;
  longTasks = 0;
  lastLongTaskMs = 0;

  calls = 0;
  triangles = 0;
  points = 0;
  lines = 0;
  geometries = 0;
  textures = 0;
  programs = 0;
  memoryGeometries = 0;
  memoryTextures = 0;

  updateMs = 0;
  postMs = 0;

  room = '—';
  meshesInRoom = 0;
  roomPrepMs = 0;
  roomFadeMs = 0;
  roomSwitchCount = 0;
  quality = '—';
  loadProfile: LoadProfile | null = null;
  private readonly roomStats = new Map<string, RoomPerfStat>();

  private longTaskObserver: PerformanceObserver | null = null;

  constructor() {
    this.startTime = typeof performance !== 'undefined' ? performance.now() : 0;
    this.warmupUntil = this.startTime + 3000;
    if (typeof PerformanceObserver !== 'undefined') {
      try {
        this.longTaskObserver = new PerformanceObserver((list) => {
          for (const entry of list.getEntries()) {
            this.longTasks += 1;
            this.lastLongTaskMs = entry.duration;
          }
        });
        this.longTaskObserver.observe({ entryTypes: ['longtask'] });
      } catch {
        this.longTaskObserver = null;
      }
    }
  }

  /** Phase 25 : enregistre le coût bloquant d'un changement de salle (ms). */
  recordRoomSwitch(prepMs: number, fadeMs: number): void {
    this.roomPrepMs = Math.max(0, prepMs);
    this.roomFadeMs = Math.max(0, fadeMs);
    this.roomSwitchCount += 1;
  }

  /** Efface les statistiques par salle (mesures ciblées, outil de développement). */
  resetRoomStats(): void {
    this.roomStats.clear();
  }

  /** À appeler une fois par image, juste après le rendu. */
  recordFrame(frameMs: number, renderer: THREE.WebGLRenderer | null): void {
    const now = typeof performance !== 'undefined' ? performance.now() : 0;
    this.times[this.head] = frameMs;
    this.head = (this.head + 1) % WINDOW;
    if (this.count < WINDOW) this.count += 1;
    if (now > this.warmupUntil) {
      if (frameMs > 50) this.spikes50 += 1;
      if (frameMs > 100) this.spikes100 += 1;
    }
    if (!renderer) return;
    const info = renderer.info;
    this.calls = info.render.calls;
    this.triangles = info.render.triangles;
    this.points = info.render.points;
    this.lines = info.render.lines;
    this.memoryGeometries = info.memory.geometries;
    this.memoryTextures = info.memory.textures;
    this.programs = info.programs?.length ?? 0;
    this.geometries = info.memory.geometries;
    this.textures = info.memory.textures;

    // Statistiques par salle : le pic observé pour la salle courante.
    const key = this.room || '—';
    const prev = this.roomStats.get(key);
    const calls = info.render.calls;
    const triangles = info.render.triangles;
    if (!prev || calls > prev.calls) {
      this.roomStats.set(key, { room: key, calls, triangles, meshes: Math.max(prev?.meshes ?? 0, this.meshesInRoom) });
    }
  }

  private avg(): number {
    if (this.count === 0) return 16.67;
    let sum = 0;
    for (let i = 0; i < this.count; i++) sum += this.times[i] ?? 0;
    return sum / this.count;
  }

  private percentile(p: number): number {
    if (this.count === 0) return 0;
    const arr: number[] = [];
    for (let i = 0; i < this.count; i++) arr.push(this.times[i] ?? 0);
    arr.sort((a, b) => a - b);
    const idx = Math.min(arr.length - 1, Math.max(0, Math.floor(arr.length * p)));
    return arr[idx] ?? 0;
  }

  private max(): number {
    let m = 0;
    for (let i = 0; i < this.count; i++) m = Math.max(m, this.times[i] ?? 0);
    return m;
  }

  /** Temps de frame moyen lissé (ms) sur la fenêtre courante. */
  avgFrameMs(): number {
    return this.avg();
  }

  resetCounters(): void {
    this.spikes50 = 0;
    this.spikes100 = 0;
    this.longTasks = 0;
    this.lastLongTaskMs = 0;
    this.roomStats.clear();
  }

  snapshot(): PerfSnapshot {
    const avgMs = this.avg();
    const nav = typeof navigator !== 'undefined' ? (navigator as Navigator & { deviceMemory?: number }) : null;
    const perfMem = typeof performance !== 'undefined' ? (performance as Performance & { memory?: { usedJSHeapSize: number } }).memory : undefined;
    void nav;
    return {
      fps: avgMs > 0 ? 1000 / avgMs : 0,
      frameAvgMs: avgMs,
      frameMaxMs: this.max(),
      frameP95Ms: this.percentile(0.95),
      spikes50: this.spikes50,
      spikes100: this.spikes100,
      longTasks: this.longTasks,
      lastLongTaskMs: this.lastLongTaskMs,
      calls: this.calls,
      triangles: this.triangles,
      points: this.points,
      lines: this.lines,
      geometries: this.geometries,
      textures: this.textures,
      programs: this.programs,
      memoryGeometries: this.memoryGeometries,
      memoryTextures: this.memoryTextures,
      heapMB: perfMem ? perfMem.usedJSHeapSize / (1024 * 1024) : null,
      updateMs: this.updateMs,
      postMs: this.postMs,
      room: this.room,
      meshesInRoom: this.meshesInRoom,
      roomStats: Array.from(this.roomStats.values()),
      quality: this.quality,
      elapsedSec: (typeof performance !== 'undefined' ? performance.now() : 0) / 1000,
      roomPrepMs: this.roomPrepMs,
      roomFadeMs: this.roomFadeMs,
      roomSwitchCount: this.roomSwitchCount,
      loadProfile: this.loadProfile,
    };
  }

  /** Phase 28 — enregistre les temps de construction pour le profil de chargement. */
  setBuildTimings(timings: BuildTimings): void {
    this.loadProfile = buildLoadProfile(readNavigationTimes(), timings);
  }

  dispose(): void {
    this.longTaskObserver?.disconnect();
    this.longTaskObserver = null;
  }
}

export const perf = new PerfMonitor();

declare global {
  interface Window {
    __royalePerf?: PerfMonitor;
  }
}

if (typeof window !== 'undefined') {
  window.__royalePerf = perf;
}
