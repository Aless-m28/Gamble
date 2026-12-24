/**
 * Sons du multi « entre amis » (Phase 55) : cartes, jetons et ambiance de salle.
 * Synthèse Web Audio locale, sans fichier externe et sans aucun import du solo.
 */
import { currentChannelGain, onAudioMixChange } from '../../audio/mix';

type AudioCtxCtor = typeof AudioContext;

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
/** Lot 25 — gain de la catégorie « Effets des tables » (et muet global), appliqué au volume de table. */
let categoryGain = 1;
try {
  onAudioMixChange(() => {
    categoryGain = currentChannelGain('tables');
    if (master) master.gain.value = currentVolume * categoryGain;
  });
} catch {
  categoryGain = 1;
}
let noiseBuf: AudioBuffer | null = null;
let ambTimer: number | null = null;
let ambNodes: Array<{ stop?: () => void; disconnect: () => void }> = [];
let currentVolume = 0.7;

function ctor(): AudioCtxCtor | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as { AudioContext?: AudioCtxCtor; webkitAudioContext?: AudioCtxCtor };
  return w.AudioContext ?? w.webkitAudioContext ?? null;
}

function ensure(): AudioContext | null {
  if (ctx) return ctx;
  const C = ctor();
  if (!C) return null;
  try {
    ctx = new C();
    master = ctx.createGain();
    master.gain.value = currentVolume * categoryGain;
    master.connect(ctx.destination);
    const len = Math.floor(ctx.sampleRate * 1.0);
    noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = noiseBuf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    return ctx;
  } catch {
    ctx = null;
    master = null;
    return null;
  }
}

/** Lot 22 — volume global des sons de table (0 à 1), réglé depuis « Réglages de table ». */
export function setTableVolume(volume: number): void {
  if (!Number.isFinite(volume)) return;
  const v = Math.max(0, Math.min(1, volume));
  currentVolume = v;
  const c = ensure();
  if (!c || !master) return;
  master.gain.value = v * categoryGain;
}

/** À appeler sur un geste utilisateur (clic, touche) pour autoriser le son. */
export function unlockTableAudio(): void {
  const c = ensure();
  if (!c) return;
  if (c.state === 'suspended') void c.resume().catch(() => undefined);
}

function tone(freq: number, duration: number, gain: number, type: OscillatorType = 'sine', when = 0, slideTo?: number): void {
  const c = ensure();
  if (!c || !master || c.state !== 'running') return;
  const t0 = c.currentTime + when;
  const osc = c.createOscillator();
  const env = c.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slideTo !== undefined) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + duration);
  env.gain.setValueAtTime(0.0001, t0);
  env.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), t0 + Math.min(0.02, duration * 0.3));
  env.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
  osc.connect(env);
  env.connect(master);
  osc.start(t0);
  osc.stop(t0 + duration + 0.03);
}

function noise(duration: number, gain: number, freq: number, q = 1, when = 0): void {
  const c = ensure();
  if (!c || !master || !noiseBuf || c.state !== 'running') return;
  const t0 = c.currentTime + when;
  const src = c.createBufferSource();
  src.buffer = noiseBuf;
  const filter = c.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.value = freq;
  filter.Q.value = q;
  const env = c.createGain();
  env.gain.setValueAtTime(gain, t0);
  env.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
  src.connect(filter);
  filter.connect(env);
  env.connect(master);
  src.start(t0);
  src.stop(t0 + duration + 0.03);
}

export type TableSfx = 'deal' | 'flip' | 'shuffle' | 'chip' | 'pot' | 'win' | 'lose' | 'check' | 'bet' | 'raise' | 'allin';

/** Lot 22 — sons d'action de la table entre amis : parole, mise, relance, tapis, victoire de pot. */
export function tableActionSfx(kind: 'check' | 'bet' | 'raise' | 'allin' | 'win' | 'lose'): void {
  switch (kind) {
    case 'check':
      // Deux petits coups secs sur la table : « parole ».
      tone(190, 0.06, 0.07, 'triangle', 0, 140);
      tone(170, 0.06, 0.06, 'triangle', 0.09, 120);
      break;
    case 'bet':
      tableSfx('chip');
      break;
    case 'raise':
      tableSfx('chip');
      tableSfx('chip');
      break;
    case 'allin':
      tableSfx('pot');
      [0, 0.06, 0.12, 0.18].forEach((w, i) => tone(1500 + i * 220, 0.09, 0.06, 'triangle', w));
      break;
    case 'win':
      tableSfx('win');
      break;
    case 'lose':
      tableSfx('lose');
      break;
  }
}

/**
 * Lot 23 — bouton « Tester le son » : joue 3 sons courts (carte distribuée, jetons poussés, gain)
 * au volume courant. Renvoie « blocked » si l'appareil bloque l'audio (pas de AudioContext ou
 * contexte suspendu malgré le clic).
 */
export async function playTableSoundTest(volumePct: number): Promise<'played' | 'blocked'> {
  setTableVolume(volumePct / 100);
  const c = ensure();
  if (!c) return 'blocked';
  try {
    if (c.state === 'suspended') await c.resume();
  } catch {
    return 'blocked';
  }
  if (c.state !== 'running') return 'blocked';
  tableSfx('deal');
  window.setTimeout(() => tableSfx('chip'), 260);
  window.setTimeout(() => tableSfx('win'), 560);
  return 'played';
}

/** Joue un son court de table (carte, jeton, gain). Silencieux avant le premier geste. */
export function tableSfx(kind: TableSfx): void {
  switch (kind) {
    case 'deal':
      noise(0.09, 0.09, 2500, 1.2);
      noise(0.05, 0.05, 1300, 0.8, 0.035);
      break;
    case 'flip':
      noise(0.06, 0.1, 1900, 1.5);
      tone(320, 0.05, 0.05, 'sine', 0, 180);
      break;
    case 'shuffle':
      for (let i = 0; i < 6; i++) noise(0.05, 0.065, 2200 + i * 180, 1.4, i * 0.055);
      break;
    case 'chip':
      noise(0.04, 0.075, 3300, 3);
      tone(1760, 0.07, 0.055, 'triangle', 0, 1320);
      tone(2637, 0.05, 0.035, 'sine', 0.02);
      break;
    case 'pot':
      for (let i = 0; i < 5; i++) {
        noise(0.035, 0.055, 3000 + i * 160, 3, i * 0.05);
        tone(1500 + i * 160, 0.06, 0.04, 'triangle', i * 0.05);
      }
      break;
    case 'win':
      [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => tone(f, 0.28, 0.06, 'triangle', i * 0.09));
      break;
    case 'lose':
      tone(246.94, 0.2, 0.05, 'sine', 0, 196);
      break;
  }
}

/** Ambiance douce de salle de table : souffle, cliquetis lointains et nappe chaude. */
export function startTableAmbience(game: 'poker' | 'blackjack' | 'roulette'): void {
  const c = ensure();
  if (!c || !master) return;
  stopTableAmbience();
  try {
    if (noiseBuf) {
      const src = c.createBufferSource();
      src.buffer = noiseBuf;
      src.loop = true;
      const filter = c.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 520;
      const g = c.createGain();
      g.gain.value = 0.035;
      src.connect(filter);
      filter.connect(g);
      g.connect(master);
      src.start();
      ambNodes.push({ stop: () => src.stop(), disconnect: () => { src.disconnect(); filter.disconnect(); g.disconnect(); } });
    }
    let step = 0;
    const base = game === 'poker' ? 110 : game === 'roulette' ? 123 : 98;
    const loop = () => {
      if (!ctx || !master || ctx.state !== 'running') return;
      if (step % 4 === 0) {
        tone(base, 2.6, 0.014, 'sine', 0.02);
        tone(base * 1.5, 2.2, 0.009, 'sine', 0.12);
      }
      if (step % 3 === 1) {
        noise(0.035, 0.018 + Math.random() * 0.014, 2600 + Math.random() * 1400, 3, 0.35 + Math.random() * 0.9);
      }
      if (step % 5 === 2) tone(1400 + Math.random() * 700, 0.08, 0.012, 'triangle', 0.5 + Math.random() * 0.5);
      step += 1;
    };
    loop();
    ambTimer = window.setInterval(loop, 2400);
  } catch {
    stopTableAmbience();
  }
}

export function stopTableAmbience(): void {
  if (ambTimer !== null) {
    window.clearInterval(ambTimer);
    ambTimer = null;
  }
  for (const n of ambNodes) {
    try {
      n.stop?.();
    } catch {
      // déjà arrêté
    }
    try {
      n.disconnect();
    } catch {
      // rien
    }
  }
  ambNodes = [];
}
