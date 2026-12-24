import type { SlotMusicDef } from '../slots/types';
import { ambienceTheme, channelGain, clampVolume, DEFAULT_AUDIO_SETTINGS, type AudioChannel, type AudioVolumes, type StepSurface } from './settings';
import { soundscapeFor, winTierFor, type SoundscapeMix } from './phase28/soundscape';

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
  private effectGain: GainNode | null = null;
  private ambienceGain: GainNode | null = null;
  private tablesGain: GainNode | null = null;
  private voiceGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private muted: boolean;
  private musicTimer: number | null = null;
  private musicStep = 0;
  private musicNextTime = 0;
  private currentMusic: SlotMusicDef | null = null;
  private spinVoice: { source: AudioBufferSourceNode; gain: GainNode } | null = null;
  private masterVolume = 0.7;
  private musicVolume = 0.55;
  private effectsVolume = 0.8;
  private ambienceVolume = 0.5;
  // Lot 25 — effets des tables entre amis et voix / croupier.
  private tablesVolume = 0.7;
  private voiceVolume = 0.7;
  // Ambiance de salle : un seul timer et une seule nappe de bruit, recyclés à chaque changement de salle.
  private ambienceTimer: number | null = null;
  private ambienceRoom: string | null = null;
  private ambienceNextTime = 0;
  private ambienceStep = 0;
  private ambienceAir: { source: AudioBufferSourceNode; gain: GainNode } | null = null;
  /** Phase 28 — affluence et machines proches pour le mixage du lit sonore. */
  private crowdLevel = 0.6;
  private nearSlots = 0;

  constructor(initial: boolean | AudioVolumes = false) {
    if (typeof initial === 'boolean') {
      this.muted = initial;
    } else {
      this.muted = initial.muted;
      this.masterVolume = clampVolume(initial.master, DEFAULT_AUDIO_SETTINGS.master);
      this.musicVolume = clampVolume(initial.music, DEFAULT_AUDIO_SETTINGS.music);
      this.effectsVolume = clampVolume(initial.effects, DEFAULT_AUDIO_SETTINGS.effects);
      this.ambienceVolume = clampVolume(initial.ambience, DEFAULT_AUDIO_SETTINGS.ambience);
      this.tablesVolume = clampVolume(initial.tables, DEFAULT_AUDIO_SETTINGS.tables);
      this.voiceVolume = clampVolume(initial.voice, DEFAULT_AUDIO_SETTINGS.voice);
    }
  }

  private volumes(): AudioVolumes {
    return {
      muted: this.muted,
      master: this.masterVolume,
      music: this.musicVolume,
      effects: this.effectsVolume,
      ambience: this.ambienceVolume,
      tables: this.tablesVolume,
      voice: this.voiceVolume,
    };
  }

  /** Applique les volumes séparés (général, musique, effets, ambiance, tables, voix) et le muet. */
  setVolumes(next: Partial<AudioVolumes>): void {
    if (typeof next.muted === 'boolean') this.muted = next.muted;
    if (next.master !== undefined) this.masterVolume = clampVolume(next.master, DEFAULT_AUDIO_SETTINGS.master);
    if (next.music !== undefined) this.musicVolume = clampVolume(next.music, DEFAULT_AUDIO_SETTINGS.music);
    if (next.effects !== undefined) this.effectsVolume = clampVolume(next.effects, DEFAULT_AUDIO_SETTINGS.effects);
    if (next.ambience !== undefined) this.ambienceVolume = clampVolume(next.ambience, DEFAULT_AUDIO_SETTINGS.ambience);
    if (next.tables !== undefined) this.tablesVolume = clampVolume(next.tables, DEFAULT_AUDIO_SETTINGS.tables);
    if (next.voice !== undefined) this.voiceVolume = clampVolume(next.voice, DEFAULT_AUDIO_SETTINGS.voice);
    this.applyVolumes();
  }

  /** Volumes effectifs actuels (utile aux tests et au panneau de réglages). */
  getVolumes(): AudioVolumes {
    return this.volumes();
  }

  private applyVolumes(): void {
    if (!this.ctx) return;
    const v = this.volumes();
    const t = this.ctx.currentTime;
    const set = (node: GainNode | null, value: number) => {
      if (node) node.gain.setTargetAtTime(value, t, 0.02);
    };
    set(this.master, channelGain(v, 'master'));
    set(this.musicGain, channelGain(v, 'music'));
    set(this.effectGain, channelGain(v, 'effects'));
    set(this.ambienceGain, channelGain(v, 'ambience'));
    set(this.tablesGain, channelGain(v, 'tables'));
    set(this.voiceGain, channelGain(v, 'voice'));
  }

  /** Crée / réveille le contexte audio. À appeler sur un geste utilisateur (clic, touche). */
  unlock(): void {
    if (!audioContextCtor()) return;
    if (!this.ctx) {
      try {
        const Ctor = audioContextCtor();
        if (!Ctor) return;
        this.ctx = new Ctor();
        const v = this.volumes();
        this.master = this.ctx.createGain();
        this.master.gain.value = channelGain(v, 'master');
        this.master.connect(this.ctx.destination);
        const bus = (channel: 'music' | 'effects' | 'ambience' | 'tables' | 'voice') => {
          const g = this.ctx!.createGain();
          g.gain.value = channelGain(v, channel);
          g.connect(this.master!);
          return g;
        };
        this.musicGain = bus('music');
        this.effectGain = bus('effects');
        this.ambienceGain = bus('ambience');
        this.tablesGain = bus('tables');
        this.voiceGain = bus('voice');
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
    // Phase 38 : si une salle avait été demandée avant le premier geste (ex. menu), l'ambiance démarre maintenant.
    if (this.ctx && this.ambienceTimer === null && this.ambienceRoom) {
      const room = this.ambienceRoom;
      this.ambienceRoom = null;
      this.setAmbience(room);
    }
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    this.applyVolumes();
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
    env.connect(dest ?? this.effectGain ?? this.master);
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
    env.connect(opts.dest ?? this.effectGain ?? this.master);
    src.start(start);
    src.stop(start + duration + 0.03);
  }

  /** Clic d'interface adouci (Phase 22) : plus grave, plus court, moins fort. */
  click(): void {
    if (!this.ready) return;
    this.tone({ freq: 620, duration: 0.055, type: 'sine', gain: 0.055, slideTo: 520 });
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
    gain.connect(this.effectGain ?? this.master);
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
    gain.connect(this.effectGain ?? this.master);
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

  // ============================================================ PHASE 38 — bruitages d'ambiance (tous doux, volume bas)
  /** Pas du joueur : bruit sourd très discret selon le revêtement. */
  step(surface: StepSurface = 'marble'): void {
    if (!this.ready) return;
    if (surface === 'water') {
      this.noise({ duration: 0.16, gain: 0.05, freq: 820, q: 0.9 });
      this.tone({ freq: 240, duration: 0.1, type: 'sine', gain: 0.025, slideTo: 150 });
      return;
    }
    if (surface === 'wood') {
      this.tone({ freq: 150, duration: 0.07, type: 'triangle', gain: 0.05, slideTo: 95 });
      this.noise({ duration: 0.035, gain: 0.035, freq: 900, q: 1.2 });
      return;
    }
    if (surface === 'carpet') {
      this.noise({ duration: 0.07, gain: 0.04, freq: 420, q: 0.8 });
      return;
    }
    // marbre : clic mat et bref écho.
    this.tone({ freq: 190, duration: 0.06, type: 'sine', gain: 0.045, slideTo: 120 });
    this.noise({ duration: 0.03, gain: 0.03, freq: 1400, q: 1.6 });
  }

  /** Jetons poussés vers le pot : glissement feutré puis petits cliquetis. */
  chipPush(): void {
    if (!this.ready) return;
    this.noise({ duration: 0.14, gain: 0.06, freq: 1900, q: 1.1 });
    for (let i = 0; i < 3; i++) {
      this.tone({ freq: 2300 + i * 260, duration: 0.05, type: 'triangle', gain: 0.035, when: 0.05 + i * 0.05 });
    }
  }

  /** Pot ramassé par le croupier : cascade de jetons. */
  potCollect(): void {
    if (!this.ready) return;
    for (let i = 0; i < 6; i++) {
      const when = i * 0.055;
      this.noise({ duration: 0.035, gain: 0.06, freq: 2500 + (i % 3) * 500, q: 3, when });
      this.tone({ freq: 1900 + ((i * 7) % 5) * 220, duration: 0.06, type: 'triangle', gain: 0.04, when: when + 0.01 });
    }
    this.tone({ freq: 320, duration: 0.16, type: 'sine', gain: 0.04, when: 0.32, slideTo: 210 });
  }

  /** Tabouret de bar : petit grincement de bois quand on s'assoit ou se lève. */
  stool(up = false): void {
    if (!this.ready) return;
    this.tone({ freq: up ? 120 : 170, duration: 0.12, type: 'triangle', gain: 0.06, slideTo: up ? 175 : 110 });
    this.noise({ duration: 0.05, gain: 0.03, freq: 700, q: 1.5 });
  }

  /** Commande d'un verre au bar : on verse puis le verre tinte doucement. */
  orderDrink(): void {
    if (!this.ready) return;
    for (let i = 0; i < 4; i++) {
      this.noise({ duration: 0.16, gain: 0.045 - i * 0.006, freq: 620 + i * 140, q: 1.4, when: i * 0.09 });
    }
    this.tone({ freq: 1568, duration: 0.16, type: 'triangle', gain: 0.09, when: 0.36 });
    this.tone({ freq: 2093, duration: 0.2, type: 'sine', gain: 0.07, when: 0.4 });
    this.tone({ freq: 2093, duration: 0.24, type: 'sine', gain: 0.045, when: 0.47 });
  }

  /** Entrée ou sortie du bassin : plouf feutré et bulles. */
  splash(light = false): void {
    if (!this.ready) return;
    this.noise({ duration: light ? 0.22 : 0.42, gain: light ? 0.07 : 0.11, freq: 900, q: 0.6 });
    this.tone({ freq: 180, duration: 0.22, type: 'sine', gain: 0.06, slideTo: 90 });
    const bubbles = light ? 2 : 4;
    for (let i = 0; i < bubbles; i++) {
      this.tone({ freq: 480 + i * 120, duration: 0.09, type: 'sine', gain: 0.035, when: 0.1 + i * 0.07, slideTo: 800 + i * 140 });
    }
  }

  /** Détente dans le bassin : accord lent et planant, très discret. */
  relaxChime(): void {
    if (!this.ready) return;
    [261.63, 329.63, 392.0].forEach((freq, i) => {
      this.tone({ freq, duration: 1.6, type: 'sine', gain: 0.03, when: i * 0.12, attack: 0.6 });
    });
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

  /** Réactions de progression : succès, niveau, mission, récompense. */
  notify(kind: 'achievement' | 'level' | 'mission' | 'reward' | 'info'): void {
    if (!this.ready) return;
    if (kind === 'achievement') {
      [523.25, 659.25, 783.99, 1046.5].forEach((freq, i) => {
        this.tone({ freq, duration: 0.26, type: 'triangle', gain: 0.17, when: i * 0.075 });
        this.tone({ freq: freq * 2, duration: 0.2, type: 'sine', gain: 0.06, when: i * 0.075 });
      });
      this.coinShimmer(0.34, 4);
    } else if (kind === 'level') {
      [392.0, 523.25, 659.25, 783.99, 1046.5].forEach((freq, i) => {
        this.tone({ freq, duration: 0.24, type: 'sawtooth', gain: 0.06, when: i * 0.06 });
        this.tone({ freq: freq * 2, duration: 0.2, type: 'sine', gain: 0.05, when: i * 0.06 });
      });
      this.tone({ freq: 1318.51, duration: 0.5, type: 'triangle', gain: 0.12, when: 0.32 });
    } else if (kind === 'mission') {
      [587.33, 783.99, 880.0].forEach((freq, i) => this.tone({ freq, duration: 0.2, type: 'triangle', gain: 0.14, when: i * 0.08 }));
    } else if (kind === 'reward') {
      this.tone({ freq: 880, duration: 0.14, type: 'triangle', gain: 0.14 });
      this.tone({ freq: 1174.66, duration: 0.18, type: 'triangle', gain: 0.14, when: 0.09 });
      this.coinShimmer(0.16, 5);
    } else {
      this.tone({ freq: 1046.5, duration: 0.12, type: 'sine', gain: 0.08 });
    }
  }

  /** Phase 25 — courte mélodie de cabaret (40 s) jouée au début du spectacle. */
  cabaretShow(): void {
    if (!this.ready || !this.ambienceGain) return;
    const melody: Array<[number, number]> = [
      [523.25, 0], [659.25, 0.3], [783.99, 0.6], [1046.5, 0.9], [987.77, 1.3], [783.99, 1.6],
      [659.25, 2.0], [783.99, 2.3], [1046.5, 2.6], [1318.51, 3.0], [1046.5, 3.5],
    ];
    for (let phrase = 0; phrase < 9; phrase++) {
      for (const [freq, at] of melody) {
        this.tone({
          freq,
          duration: 0.34,
          type: 'triangle',
          gain: 0.035,
          when: 0.1 + phrase * 4.2 + at,
          dest: this.ambienceGain,
          attack: 0.03,
        });
      }
      this.tone({ freq: 130.81, duration: 1.4, type: 'sine', gain: 0.05, when: 0.1 + phrase * 4.2, dest: this.ambienceGain, attack: 0.2 });
      this.tone({ freq: 196.0, duration: 1.4, type: 'sine', gain: 0.035, when: 0.1 + phrase * 4.2 + 2.1, dest: this.ambienceGain, attack: 0.2 });
    }
  }

  /** Phase 28 — règle l'affluence et les machines proches (aucun son avant unlock). */
  setSoundscape(input: { crowd?: number; nearSlots?: number }): void {
    if (input.crowd !== undefined) this.crowdLevel = Math.max(0, Math.min(1, Number.isFinite(input.crowd) ? input.crowd : 0.6));
    if (input.nearSlots !== undefined) this.nearSlots = Math.max(0, Math.min(12, Math.round(Number.isFinite(input.nearSlots) ? input.nearSlots : 0)));
  }

  /** Mixage courant (diagnostic et tests). */
  soundscapeMix(): SoundscapeMix {
    return soundscapeFor({ room: this.ambienceRoom ?? 'hall', crowd: this.crowdLevel, nearSlots: this.nearSlots });
  }

  /** Phase 28 — joue le son adapté à un gain (petit, gros lot, jackpot). */
  winTier(amount: number): void {
    const tier = winTierFor(amount);
    if (tier === 'jackpot') this.jackpot();
    else if (tier === 'big') this.winBig();
    else if (tier === 'small') this.winSmall();
  }

  /** Change l'ambiance de la salle (hall, slots, roulette, bar, vip…). */
  setAmbience(room: string, enabled = true): void {
    if (!enabled) {
      this.stopAmbience();
      return;
    }
    if (this.ambienceRoom === room && this.ambienceTimer !== null) return;
    this.stopAmbience();
    this.ambienceRoom = room;
    if (!this.ctx || !this.ambienceGain) return;
    const theme = ambienceTheme(room);
    // Nappe de souffle douce, bouclée et atténuée (un seul nœud, recyclé).
    if (this.noiseBuffer) {
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      src.loop = true;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = theme.airHz;
      filter.Q.value = 0.4;
      const gain = this.ctx.createGain();
      gain.gain.value = 0.05 * theme.gain;
      src.connect(filter);
      filter.connect(gain);
      gain.connect(this.ambienceGain);
      src.start();
      this.ambienceAir = { source: src, gain };
    }
    this.ambienceNextTime = this.ctx.currentTime + 0.15;
    this.ambienceStep = 0;
    const tick = () => {
      if (!this.ctx || !this.ambienceGain || this.ambienceRoom !== room) return;
      const now = this.ctx.currentTime;
      // Planifie les notes et événements lointains jusqu'à 1,2 s à l'avance.
      while (this.ambienceNextTime < now + 1.2) {
        if (this.muted || this.ambienceVolume <= 0) {
          this.ambienceNextTime += 1.5;
          continue;
        }
        const when = Math.max(0, this.ambienceNextTime - now);
        const beat = 1.5;
        if (this.ambienceStep % 4 === 0) {
          // Accord de pad lent, très discret.
          theme.pad.forEach((freq, i) => {
            this.tone({ freq, duration: beat * 3.4, type: theme.wave, gain: 0.028 * theme.gain, when: when + i * 0.04, attack: 0.9, dest: this.ambienceGain! });
          });
        }
        // Événement lointain aléatoire (jeton, cloche, verre…).
        const ev = theme.events[Math.floor(Math.random() * theme.events.length)] ?? theme.events[0]!;
        const evWhen = when + 0.35 + Math.random() * 0.7;
        if (ev.type === 'chip') {
          this.tone({ freq: ev.freq, duration: 0.07, type: 'triangle', gain: 0.018 * theme.gain, when: evWhen, dest: this.ambienceGain });
          this.noise({ duration: 0.035, gain: 0.016 * theme.gain, freq: ev.freq, q: 4, when: evWhen, dest: this.ambienceGain });
        } else if (ev.type === 'bell') {
          this.tone({ freq: ev.freq, duration: 0.5, type: 'sine', gain: 0.016 * theme.gain, when: evWhen, dest: this.ambienceGain });
          this.tone({ freq: ev.freq * 2, duration: 0.32, type: 'sine', gain: 0.008 * theme.gain, when: evWhen, dest: this.ambienceGain });
        } else if (ev.type === 'glass') {
          this.tone({ freq: ev.freq, duration: 0.22, type: 'triangle', gain: 0.014 * theme.gain, when: evWhen, dest: this.ambienceGain });
        } else if (ev.type === 'hum') {
          this.tone({ freq: ev.freq, duration: 0.9, type: 'sine', gain: 0.02 * theme.gain, when: evWhen, dest: this.ambienceGain, attack: 0.4 });
        } else {
          this.tone({ freq: ev.freq, duration: 0.45, type: 'sine', gain: 0.016 * theme.gain, when: evWhen, dest: this.ambienceGain, attack: 0.12 });
        }
        // Phase 28 — brouhaha des visiteurs selon l'affluence.
        const mix = soundscapeFor({ room, crowd: this.crowdLevel, nearSlots: this.nearSlots });
        if (this.ambienceStep % 2 === 0 && mix.crowd > 0.2) {
          this.noise({ duration: 0.28, gain: 0.012 * mix.crowd * theme.gain, freq: 520 + Math.random() * 380, q: 0.7, when: evWhen, dest: this.ambienceGain });
        }
        // Phase 28 — machines à sous proches : petits clics de rouleaux.
        if (this.ambienceStep % 3 === 1 && mix.slots > 0) {
          const w = when + 0.15 + Math.random() * 0.9;
          this.tone({ freq: 880 + Math.floor(Math.random() * 4) * 110, duration: 0.05, type: 'square', gain: 0.01 * mix.slots, when: w, dest: this.ambienceGain });
        }
        // Phase 28 — cloche lointaine d'un gain sur une autre table.
        if (this.ambienceStep % 7 === 5 && mix.wins > 0) {
          const w = when + 0.4 + Math.random() * 0.5;
          this.tone({ freq: 1046.5 + Math.random() * 220, duration: 0.35, type: 'sine', gain: 0.011 * mix.wins, when: w, dest: this.ambienceGain });
        }
        this.ambienceNextTime += beat;
        this.ambienceStep += 1;
      }
    };
    tick();
    this.ambienceTimer = window.setInterval(tick, 350);
  }

  stopAmbience(): void {
    if (this.ambienceTimer !== null) {
      window.clearInterval(this.ambienceTimer);
      this.ambienceTimer = null;
    }
    this.ambienceRoom = null;
    if (this.ambienceAir && this.ctx) {
      const { source, gain } = this.ambienceAir;
      try {
        gain.gain.setTargetAtTime(0.0001, this.ctx.currentTime, 0.08);
      } catch {
        // nœud déjà libéré
      }
      try {
        source.stop(this.ctx.currentTime + 0.4);
      } catch {
        // source déjà arrêtée
      }
      this.ambienceAir = null;
    }
  }

  /**
   * Lot 25 — annonce du croupier : voix parlée (SpeechSynthesis si disponible),
   * sinon un petit signal à deux tons sur le canal « voix ». Renvoie false si
   * rien n'a pu être joué (muet, volume à zéro ou contexte indisponible).
   */
  announceDealer(text: string, lang: 'fr' | 'en' = 'fr'): boolean {
    const v = this.volumes();
    const gain = channelGain(v, 'voice');
    if (gain <= 0) return false;
    const w = typeof window !== 'undefined' ? (window as unknown as { speechSynthesis?: SpeechSynthesis; SpeechSynthesisUtterance?: typeof SpeechSynthesisUtterance }) : undefined;
    if (w?.speechSynthesis && w.SpeechSynthesisUtterance && typeof w.speechSynthesis.speak === 'function') {
      try {
        w.speechSynthesis.cancel();
        const u = new w.SpeechSynthesisUtterance(text);
        u.lang = lang === 'fr' ? 'fr-FR' : 'en-US';
        u.volume = Math.max(0, Math.min(1, gain));
        u.rate = 1;
        u.pitch = 1;
        w.speechSynthesis.speak(u);
        return true;
      } catch {
        // synthèse vocale bloquée : on retombe sur le signal ci-dessous
      }
    }
    if (!this.ctx || !this.voiceGain) return false;
    // Repli : deux notes « voix » douces sur le bus voix.
    this.tone({ freq: 392, duration: 0.16, type: 'triangle', gain: 0.16, dest: this.voiceGain });
    this.tone({ freq: 523.25, duration: 0.22, type: 'triangle', gain: 0.16, when: 0.18, dest: this.voiceGain });
    return true;
  }

  /**
   * Lot 25 — bouton « Tester » d'une catégorie audio : lecture courte (moins de
   * 2 s) dans le bus de la catégorie. `blocked` si le navigateur refuse l'audio.
   */
  testChannel(channel: Exclude<AudioChannel, 'master'> | 'master', lang: 'fr' | 'en' = 'fr'): 'played' | 'blocked' | 'muted' {
    this.unlock();
    if (!this.ctx || !this.master) return 'blocked';
    if (this.muted) return 'muted';
    const dest = {
      music: this.musicGain,
      effects: this.effectGain,
      ambience: this.ambienceGain,
      tables: this.tablesGain,
      voice: this.voiceGain,
    };
    if (channel === 'voice') {
      return this.announceDealer(lang === 'fr' ? 'Les jeux sont faits, rien ne va plus.' : 'No more bets, please.', lang) ? 'played' : 'muted';
    }
    if (channel === 'music') {
      const music = dest.music ?? this.master;
      [261.63, 329.63, 392.0, 523.25].forEach((freq, i) => {
        this.tone({ freq, duration: 0.3, type: 'triangle', gain: 0.08, when: i * 0.14, dest: music });
      });
      return 'played';
    }
    if (channel === 'ambience') {
      const amb = dest.ambience ?? this.master;
      [130.81, 196.0, 261.63].forEach((freq, i) => {
        this.tone({ freq, duration: 1.2, type: 'sine', gain: 0.07, when: i * 0.05, attack: 0.25, dest: amb });
      });
      this.noise({ duration: 0.9, gain: 0.05, freq: 420, q: 0.6, dest: amb });
      return 'played';
    }
    if (channel === 'tables') {
      const tab = dest.tables ?? this.master;
      // Carte distribuée, jeton posé, bille de roulette.
      this.noise({ duration: 0.09, gain: 0.1, freq: 2500, q: 1.2, dest: tab });
      this.noise({ duration: 0.04, gain: 0.09, freq: 3300, q: 3, when: 0.24, dest: tab });
      this.tone({ freq: 1760, duration: 0.08, type: 'triangle', gain: 0.08, when: 0.24, slideTo: 1320, dest: tab });
      this.tone({ freq: 1100, duration: 0.06, type: 'triangle', gain: 0.1, when: 0.5, slideTo: 700, dest: tab });
      this.tone({ freq: 1320, duration: 0.09, type: 'triangle', gain: 0.1, when: 0.62, slideTo: 880, dest: tab });
      return 'played';
    }
    if (channel === 'effects') {
      const eff = dest.effects ?? this.master;
      [523.25, 659.25, 783.99].forEach((freq, i) => {
        this.tone({ freq, duration: 0.22, type: 'triangle', gain: 0.12, when: i * 0.09, dest: eff });
      });
      return 'played';
    }
    this.click();
    return 'played';
  }

  get playingAmbience(): string | null {
    return this.ambienceTimer !== null ? this.ambienceRoom : null;
  }
}
