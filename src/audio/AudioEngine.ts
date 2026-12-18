import type { SlotMusicDef } from '../slots/types';

/**
 * Synthétiseur Web Audio du casino : rouleaux, clics, gains, jackpot et musique
 * d'ambiance. Aucun fichier audio externe : tous les sons sont générés par code
 * (oscillateurs + bruit filtré), ce qui garde le site statique et léger.
 */

type AudioContextCtor = typeof AudioContext;

function audioContextCtor(): AudioContextCtor | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as { AudioContext?: AudioContextCtor; webkitAudioContext?: AudioContextCtor };
  return w.AudioContext ?? w.webkitAudioContext ?? null;
}

export class AudioEngine {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private muted: boolean;
  private musicTimer: number | null = null;
  private musicStep = 0;
  private musicNextTime = 0;
  private currentMusic: SlotMusicDef | null = null;
  private spinVoice: { source: AudioBufferSourceNode; gain: GainNode } | null = null;
  private masterVolume = 0.7;

  constructor(initialMuted = false) {
    this.muted = initialMuted;
  }

  /** Crée / réveille le contexte audio. À appeler sur un geste utilisateur (clic, touche). */
  unlock(): void {
    if (!audioContextCtor()) return;
    if (!this.ctx) {
      try {
        const Ctor = audioContextCtor();
        if (!Ctor) return;
        this.ctx = new Ctor();
        this.master = this.ctx.createGain();
        this.master.gain.value = this.muted ? 0 : this.masterVolume;
        this.master.connect(this.ctx.destination);
        this.musicGain = this.ctx.createGain();
        this.musicGain.gain.value = 0.55;
        this.musicGain.connect(this.master);
        // Buffer de bruit blanc réutilisé pour les rouleaux et les percussions.
        const length = Math.floor(this.ctx.sampleRate * 1.2);
        const buffer = this.ctx.createBuffer(1, length, this.ctx.sampleRate);
        const data = buffer.getChannelData(0);
        for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1;
        this.noiseBuffer = buffer;
      } catch {
        this.ctx = null;
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => undefined);
    }
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(muted ? 0 : this.masterVolume, this.ctx.currentTime, 0.02);
    }
  }

  isMuted(): boolean {
    return this.muted;
  }

  private get ready(): boolean {
    return this.ctx !== null && this.master !== null && !this.muted;
  }

  private tone(opts: {
    freq: number;
    duration: number;
    type?: OscillatorType;
    gain?: number;
    when?: number;
    slideTo?: number;
    attack?: number;
    dest?: AudioNode;
  }): void {
    if (!this.ctx || !this.master) return;
    const { freq, duration, type = 'sine', gain = 0.2, slideTo, attack = 0.01, dest } = opts;
    const start = this.ctx.currentTime + (opts.when ?? 0);
    const osc = this.ctx.createOscillator();
    const env = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, start);
    if (slideTo !== undefined) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), start + duration);
    env.gain.setValueAtTime(0.0001, start);
    env.gain.exponentialRampToValueAtTime(gain, start + Math.min(attack, duration * 0.4));
    env.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    osc.connect(env);
    env.connect(dest ?? this.master);
    osc.start(start);
    osc.stop(start + duration + 0.03);
  }

  private noise(opts: { duration: number; gain?: number; freq?: number; q?: number; when?: number; dest?: AudioNode }): void {
    if (!this.ctx || !this.master || !this.noiseBuffer) return;
    const { duration, gain = 0.15, freq = 1200, q = 1, when = 0 } = opts;
    const start = this.ctx.currentTime + when;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = freq;
    filter.Q.value = q;
    const env = this.ctx.createGain();
    env.gain.setValueAtTime(gain, start);
    env.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    src.connect(filter);
    filter.connect(env);
    env.connect(opts.dest ?? this.master);
    src.start(start);
    src.stop(start + duration + 0.03);
  }

  /** Petit clic d'interface (changement de mise, bouton). */
  click(): void {
    if (!this.ready) return;
    this.tone({ freq: 880, duration: 0.06, type: 'triangle', gain: 0.09, slideTo: 660 });
  }

  /** Signal sonore doux quand une action est refusée (solde insuffisant). */
  error(): void {
    if (!this.ready) return;
    this.tone({ freq: 220, duration: 0.16, type: 'square', gain: 0.06, slideTo: 180 });
    this.tone({ freq: 180, duration: 0.2, type: 'square', gain: 0.05, when: 0.12, slideTo: 140 });
  }

  /** Démarre le ronronnement des rouleaux. Ralentit quand chaque rouleau s'arrête. */
  spinStart(reelCount: number): void {
    if (!this.ready || !this.ctx || !this.master) return;
    this.spinStop();
    const src = this.ctx.createBufferSource();
    if (this.noiseBuffer) {
      src.buffer = this.noiseBuffer;
      src.loop = true;
    }
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 320;
    filter.Q.value = 0.8;
    const gain = this.ctx.createGain();
    const now = this.ctx.currentTime;
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.08, now + 0.08);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.master);
    src.start();
    this.spinVoice = { source: src, gain };
    // Léger tic-tac mécanique pendant la rotation.
    for (let i = 0; i < reelCount * 8; i++) {
      this.noise({ duration: 0.025, gain: 0.035, freq: 2400, q: 4, when: 0.06 + i * 0.07 });
    }
  }

  /** Arrêt d'un rouleau : choc sourd + clic métallique. */
  reelStop(index: number): void {
    if (!this.ready) return;
    const base = 150 - index * 18;
    this.tone({ freq: base, duration: 0.16, type: 'sine', gain: 0.32, slideTo: base * 0.45 });
    this.noise({ duration: 0.05, gain: 0.12, freq: 1700 });
    if (this.spinVoice && this.ctx) {
      const softer = Math.max(0.02, 0.08 - (index + 1) * 0.018);
      this.spinVoice.gain.gain.setTargetAtTime(softer, this.ctx.currentTime, 0.05);
    }
    if (index >= 2) this.spinStop();
  }

  private spinStop(): void {
    if (this.spinVoice && this.ctx) {
      const { source, gain } = this.spinVoice;
      const now = this.ctx.currentTime;
      gain.gain.setTargetAtTime(0.0001, now, 0.04);
      try {
        source.stop(now + 0.25);
      } catch {
        // Source déjà arrêtée.
      }
      this.spinVoice = null;
    }
  }

  /** Petit gain : arpège court et lumineux. */
  winSmall(): void {
    if (!this.ready) return;
    const notes = [523.25, 659.25, 783.99];
    notes.forEach((freq, i) => {
      this.tone({ freq, duration: 0.22, type: 'triangle', gain: 0.2, when: i * 0.085 });
      this.tone({ freq: freq * 2, duration: 0.16, type: 'sine', gain: 0.07, when: i * 0.085 });
    });
    this.coinShimmer(0.24, 3);
  }

  /** Gain moyen : arpège plus long, plus riche. */
  winBig(): void {
    if (!this.ready) return;
    const notes = [523.25, 659.25, 783.99, 1046.5, 1318.51];
    notes.forEach((freq, i) => {
      this.tone({ freq, duration: 0.3, type: 'triangle', gain: 0.22, when: i * 0.09 });
      this.tone({ freq: freq / 2, duration: 0.3, type: 'sine', gain: 0.1, when: i * 0.09 });
    });
    this.coinShimmer(0.4, 8);
  }

  /** Jackpot : fanfare montante et cascade de pièces. */
  jackpot(): void {
    if (!this.ready) return;
    const fanfare = [392.0, 523.25, 659.25, 783.99, 1046.5, 1318.51, 1567.98];
    fanfare.forEach((freq, i) => {
      this.tone({ freq, duration: 0.42, type: 'triangle', gain: 0.26, when: i * 0.11 });
      this.tone({ freq: freq * 1.5, duration: 0.3, type: 'sine', gain: 0.1, when: i * 0.11 });
      this.tone({ freq: freq / 2, duration: 0.42, type: 'sine', gain: 0.12, when: i * 0.11 });
    });
    // Accord final tenu.
    for (const freq of [523.25, 659.25, 783.99, 1046.5]) {
      this.tone({ freq, duration: 1.4, type: 'triangle', gain: 0.16, when: 0.85 });
    }
    this.coinShimmer(1.1, 16);
  }

  /** Tour perdant : deux notes descendantes, discrètes. */
  lose(): void {
    if (!this.ready) return;
    this.tone({ freq: 246.94, duration: 0.2, type: 'sine', gain: 0.1, slideTo: 207.65 });
    this.tone({ freq: 185.0, duration: 0.32, type: 'sine', gain: 0.09, when: 0.16, slideTo: 146.83 });
  }

  private coinShimmer(when: number, count: number): void {
    for (let i = 0; i < count; i++) {
      const freq = 2200 + Math.random() * 2600;
      this.tone({ freq, duration: 0.09, type: 'triangle', gain: 0.06, when: when + i * 0.045 });
    }
  }

  /** Jeton posé sur le tapis : petit claquement cristallin. */
  chip(): void {
    if (!this.ready) return;
    this.noise({ duration: 0.04, gain: 0.1, freq: 3200, q: 3 });
    this.tone({ freq: 1760, duration: 0.08, type: 'triangle', gain: 0.08, slideTo: 1320 });
    this.tone({ freq: 2637, duration: 0.06, type: 'sine', gain: 0.05, when: 0.02 });
  }

  /** Carte distribuée : froissement bref. */
  cardDeal(): void {
    if (!this.ready) return;
    this.noise({ duration: 0.09, gain: 0.12, freq: 2600, q: 1.2 });
    this.noise({ duration: 0.05, gain: 0.07, freq: 1400, q: 0.8, when: 0.035 });
  }

  /** Carte retournée : claquement plus net. */
  cardFlip(): void {
    if (!this.ready) return;
    this.noise({ duration: 0.06, gain: 0.14, freq: 1900, q: 1.5 });
    this.tone({ freq: 320, duration: 0.05, type: 'sine', gain: 0.07, slideTo: 180 });
  }

  /** Roue de la roulette : cliquetis de bille qui ralentit et ronronnement de la roue. */
  rouletteSpin(durationSec = 5): void {
    if (!this.ready || !this.ctx || !this.master) return;
    const now = this.ctx.currentTime;
    const ticks = Math.floor(durationSec * 14);
    let when = 0;
    for (let i = 0; i < ticks; i++) {
      const progress = i / ticks;
      const interval = 0.055 + progress * progress * 0.22;
      this.noise({ duration: 0.025, gain: 0.045 * (1 - progress * 0.5), freq: 2400 + (1 - progress) * 1200, q: 5, when });
      when += interval;
    }
    if (!this.noiseBuffer) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    src.loop = true;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(260, now);
    filter.frequency.exponentialRampToValueAtTime(120, now + durationSec);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.06, now + 0.15);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.master);
    src.start(now);
    src.stop(now + durationSec + 0.05);
  }

  /** La bille tombe dans une case : deux rebonds puis un clic final. */
  rouletteDrop(): void {
    if (!this.ready) return;
    this.tone({ freq: 900, duration: 0.06, type: 'triangle', gain: 0.12, slideTo: 600 });
    this.noise({ duration: 0.04, gain: 0.08, freq: 2800, q: 4 });
    this.tone({ freq: 1100, duration: 0.05, type: 'triangle', gain: 0.09, when: 0.12, slideTo: 700 });
    this.tone({ freq: 1320, duration: 0.08, type: 'triangle', gain: 0.1, when: 0.22, slideTo: 880 });
  }

  /** Lancer de dés au craps : série de claquements qui ralentissent et s'espacent. */
  diceRoll(durationSec = 1.6): void {
    if (!this.ready) return;
    const hits = 16;
    let when = 0;
    for (let i = 0; i < hits; i++) {
      const progress = i / hits;
      const strength = 1 - progress * 0.55;
      this.noise({ duration: 0.05, gain: 0.13 * strength, freq: 900 + Math.random() * 1400, q: 1.4, when });
      this.tone({ freq: 170 + Math.random() * 110, duration: 0.07, type: 'triangle', gain: 0.1 * strength, when, slideTo: 90 });
      when += 0.045 + progress * progress * 0.13;
      if (when > durationSec) break;
    }
  }

  /** Dés qui s'arrêtent sur le tapis : double impact sourd et claquement sec. */
  diceLand(): void {
    if (!this.ready) return;
    this.tone({ freq: 150, duration: 0.12, type: 'sine', gain: 0.22, slideTo: 80 });
    this.noise({ duration: 0.05, gain: 0.14, freq: 2100, q: 2 });
    this.tone({ freq: 130, duration: 0.1, type: 'sine', gain: 0.16, when: 0.09, slideTo: 70 });
    this.noise({ duration: 0.045, gain: 0.1, freq: 1700, q: 2, when: 0.09 });
  }

  /** Démarre la musique d'ambiance d'une machine (boucle d'arpèges douce). */
  startMusic(music: SlotMusicDef): void {
    this.stopMusic();
    this.currentMusic = music;
    this.musicStep = 0;
    this.musicNextTime = 0;
    if (!this.ctx || !this.musicGain) return;
    this.musicNextTime = this.ctx.currentTime + 0.1;
    const tick = () => {
      if (!this.ctx || !this.musicGain || !this.currentMusic) return;
      const stepDuration = 60 / this.currentMusic.bpm / 2; // croches
      while (this.musicNextTime < this.ctx.currentTime + 0.5) {
        const notes = this.currentMusic.notes;
        const pattern = [0, 2, 4, 2, 1, 3, 5, 3];
        const idx = pattern[this.musicStep % pattern.length] ?? 0;
        const note = notes[idx % notes.length] ?? 220;
        const when = Math.max(0, this.musicNextTime - this.ctx.currentTime);
        if (!this.muted) {
          this.tone({ freq: note, duration: stepDuration * 1.6, type: this.currentMusic.wave, gain: 0.045, when, dest: this.musicGain });
          if (this.musicStep % 4 === 0) {
            this.tone({ freq: note / 2, duration: stepDuration * 2.2, type: 'sine', gain: 0.05, when, dest: this.musicGain });
          }
        }
        this.musicNextTime += stepDuration;
        this.musicStep += 1;
      }
    };
    tick();
    this.musicTimer = window.setInterval(tick, 200);
  }

  stopMusic(): void {
    if (this.musicTimer !== null) {
      window.clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
    this.currentMusic = null;
  }

  get playingMusic(): boolean {
    return this.musicTimer !== null;
  }
}
