import { afterEach, describe, expect, it, vi } from 'vitest';
import { AudioEngine } from '../AudioEngine';
import { createAudioStore } from '../audioStore';
import {
  AMBIENCE_ROOMS,
  AUDIO_STORAGE_KEY,
  DEFAULT_AUDIO_SETTINGS,
  ambienceTheme,
  channelGain,
  clampVolume,
  loadAudioSettings,
  saveAudioSettings,
  sanitizeAudioSettings,
  stepSurfaceFor,
  type AudioVolumes,
} from '../settings';

function memoryStorage(initial: Record<string, string> = {}) {
  const data = new Map<string, string>(Object.entries(initial));
  return {
    data,
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, v),
    removeItem: (k: string) => void data.delete(k),
  };
}

describe('réglages audio (settings.ts)', () => {
  it('clampe les volumes entre 0 et 1 avec repli sur la valeur par défaut', () => {
    expect(clampVolume(1.8, 0.5)).toBe(1);
    expect(clampVolume(-2, 0.5)).toBe(0);
    expect(clampVolume(0.42, 0.5)).toBe(0.42);
    expect(clampVolume(Number.NaN, 0.5)).toBe(0.5);
    expect(clampVolume(undefined, 0.5)).toBe(0.5);
  });

  it('assainit des réglages partiels ou corrompus', () => {
    expect(sanitizeAudioSettings(null)).toEqual(DEFAULT_AUDIO_SETTINGS);
    expect(sanitizeAudioSettings('nawak')).toEqual(DEFAULT_AUDIO_SETTINGS);
    expect(sanitizeAudioSettings({ master: 2, music: 'x', effects: 0.3 })).toEqual({
      master: 1,
      music: DEFAULT_AUDIO_SETTINGS.music,
      effects: 0.3,
      ambience: DEFAULT_AUDIO_SETTINGS.ambience,
      tables: DEFAULT_AUDIO_SETTINGS.tables,
      voice: DEFAULT_AUDIO_SETTINGS.voice,
    });
    // Les valeurs par défaut restent dans [0, 1].
    for (const v of Object.values(DEFAULT_AUDIO_SETTINGS)) {
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThanOrEqual(1);
    }
  });

  it('persiste et recharge les réglages, avec repli silencieux si le stockage est corrompu ou absent', () => {
    const storage = memoryStorage();
    const saved = { master: 0.9, music: 0.2, effects: 1, ambience: 0.35, tables: 0.8, voice: 0.65 };
    saveAudioSettings(storage, saved);
    const raw = storage.data.get(AUDIO_STORAGE_KEY);
    expect(raw).toBeTruthy();
    expect(loadAudioSettings(storage)).toEqual(saved);

    // JSON corrompu → valeurs par défaut, aucune exception.
    storage.data.set(AUDIO_STORAGE_KEY, '{oops');
    expect(loadAudioSettings(storage)).toEqual(DEFAULT_AUDIO_SETTINGS);

    // Stockage indisponible → valeurs par défaut.
    expect(loadAudioSettings(null)).toEqual(DEFAULT_AUDIO_SETTINGS);
    const throwing = {
      getItem: () => { throw new Error('bloqué'); },
      setItem: () => { throw new Error('bloqué'); },
      removeItem: () => undefined,
    };
    expect(loadAudioSettings(throwing)).toEqual(DEFAULT_AUDIO_SETTINGS);
    expect(() => saveAudioSettings(throwing, saved)).not.toThrow();
  });

  it('calcule le gain effectif de chaque canal (muet → 0, sinon volume)', () => {
    const v: AudioVolumes = { muted: false, master: 0.8, music: 0.5, effects: 0.6, ambience: 0.4, tables: 0.7, voice: 0.5 };
    expect(channelGain(v, 'master')).toBeCloseTo(0.8);
    expect(channelGain(v, 'music')).toBeCloseTo(0.4);
    expect(channelGain(v, 'effects')).toBeCloseTo(0.48);
    expect(channelGain(v, 'ambience')).toBeCloseTo(0.32);
    expect(channelGain({ ...v, muted: true }, 'master')).toBe(0);
    expect(channelGain({ ...v, muted: true }, 'effects')).toBe(0);
  });

  it('fournit une ambiance pour chaque salle connue et un repli pour une salle inconnue', () => {
    for (const room of AMBIENCE_ROOMS) {
      const theme = ambienceTheme(room);
      expect(theme.pad.length).toBeGreaterThan(0);
      expect(theme.events.length).toBeGreaterThan(0);
      expect(theme.airHz).toBeGreaterThan(0);
      expect(theme.gain).toBeGreaterThan(0);
    }
    for (const room of ['hall', 'corridor', 'slots', 'roulette', 'blackjack', 'poker', 'craps', 'bar', 'vip', 'social', 'tournaments']) {
      expect(AMBIENCE_ROOMS).toContain(room);
    }
    expect(ambienceTheme('salle-inconnue')).toEqual(ambienceTheme('hall'));
  });
});

describe('store audio (audioStore.ts)', () => {
  it('modifie, persiste, réinitialise et assainit les volumes', () => {
    const storage = memoryStorage();
    const store = createAudioStore(storage);
    expect(store.getState().settings).toEqual(DEFAULT_AUDIO_SETTINGS);

    store.getState().setVolume('music', 0.25);
    expect(store.getState().settings.music).toBe(0.25);
    expect(loadAudioSettings(storage).music).toBe(0.25);

    store.getState().setVolume('effects', 5);
    expect(store.getState().settings.effects).toBe(1);

    store.getState().applySettings({ ambience: 0.1 });
    expect(store.getState().settings.ambience).toBe(0.1);

    store.getState().resetSettings();
    expect(store.getState().settings).toEqual(DEFAULT_AUDIO_SETTINGS);
    expect(loadAudioSettings(storage)).toEqual(DEFAULT_AUDIO_SETTINGS);
  });
});

/** Faux contexte WebAudio minimal : vérifie les bus, les gains et l'absence d'exception. */
function installFakeAudio() {
  const gains: Array<{ gain: { value: number; targets: number[] } }> = [];
  const param = (value = 0) => ({
    value,
    targets: [] as number[],
    setTargetAtTime(v: number) { this.targets.push(v); this.value = v; },
    setValueAtTime(v: number) { this.value = v; },
    linearRampToValueAtTime(v: number) { this.value = v; },
    exponentialRampToValueAtTime(v: number) { this.value = v; },
    cancelScheduledValues() { /* noop */ },
  });
  const node = () => ({ connect() { /* noop */ }, disconnect() { /* noop */ } });
  const ctx = {
    state: 'running',
    currentTime: 0,
    sampleRate: 800,
    destination: node(),
    resume: vi.fn(async () => undefined),
    createGain() {
      const g = { ...node(), gain: param(1) };
      gains.push(g);
      return g;
    },
    createBuffer(_c: number, length: number) {
      return { getChannelData: () => new Float32Array(length) };
    },
    createBufferSource() {
      return { ...node(), buffer: null, loop: false, playbackRate: param(1), start: vi.fn(), stop: vi.fn() };
    },
    createBiquadFilter() {
      return { ...node(), type: 'lowpass', frequency: param(350), Q: param(1) };
    },
    createOscillator() {
      return { ...node(), type: 'sine', frequency: param(440), detune: param(0), start: vi.fn(), stop: vi.fn() };
    },
  };
  class FakeAudioContext {
    state = ctx.state;
    currentTime = 0;
    sampleRate = 800;
    destination = ctx.destination;
    resume = ctx.resume;
    createGain = ctx.createGain;
    createBuffer = ctx.createBuffer;
    createBufferSource = ctx.createBufferSource;
    createBiquadFilter = ctx.createBiquadFilter;
    createOscillator = ctx.createOscillator;
  }
  const prevWindow = (globalThis as { window?: unknown }).window;
  (globalThis as { window?: unknown }).window = {
    AudioContext: FakeAudioContext,
    setInterval: globalThis.setInterval.bind(globalThis),
    clearInterval: globalThis.clearInterval.bind(globalThis),
  };
  return {
    gains,
    resume: ctx.resume,
    restore: () => {
      if (prevWindow === undefined) delete (globalThis as { window?: unknown }).window;
      else (globalThis as { window?: unknown }).window = prevWindow;
    },
  };
}

describe('AudioEngine (bus, ambiances, réactions)', () => {
  let restore: (() => void) | null = null;
  afterEach(() => {
    restore?.();
    restore = null;
  });

  it('reste silencieux sans AudioContext disponible (fallback propre)', () => {
    const engine = new AudioEngine({ ...DEFAULT_AUDIO_SETTINGS, muted: false });
    expect(() => {
      engine.unlock();
      engine.click();
      engine.spinStart(3);
      engine.reelStop(0);
      engine.jackpot();
      engine.winBig();
      engine.notify('achievement');
      engine.setAmbience('slots');
      engine.setVolumes({ music: 0.3 });
      engine.stopAmbience();
      engine.stopMusic();
      engine.stopAmbience();
    }).not.toThrow();
    expect(engine.playingAmbience).toBeNull();
  });

  it('crée quatre bus séparés (général, musique, effets, ambiance) et applique les volumes', () => {
    const fake = installFakeAudio();
    restore = fake.restore;
    const engine = new AudioEngine({ muted: false, master: 0.7, music: 0.55, effects: 0.8, ambience: 0.5, tables: 0.7, voice: 0.7 });
    engine.unlock();
    // 4 bus : master (0.7), music (0.7×0.55), effects (0.7×0.8), ambience (0.7×0.5).
    const initial = fake.gains.map((g) => g.gain.value);
    expect(initial).toContain(0.7);
    expect(initial.some((v) => Math.abs(v - 0.385) < 1e-6)).toBe(true);
    expect(initial.some((v) => Math.abs(v - 0.56) < 1e-6)).toBe(true);
    expect(initial.some((v) => Math.abs(v - 0.35) < 1e-6)).toBe(true);

    engine.setVolumes({ music: 0.2, muted: false });
    // Le bus musique reçoit 0.7 * 0.2 = 0.14.
    expect(fake.gains.some((g) => g.gain.targets.some((v) => Math.abs(v - 0.14) < 1e-6))).toBe(true);

    engine.setMuted(true);
    expect(fake.gains[0]!.gain.targets.at(-1)).toBe(0);

    engine.setMuted(false);
    expect(fake.gains[0]!.gain.targets.at(-1)).toBeCloseTo(0.7);
    expect(engine.getVolumes()).toMatchObject({ muted: false, music: 0.2, master: 0.7 });
    engine.stopMusic();
    engine.stopAmbience();
  });

  it("démarre, change et arrête l'ambiance de salle sans fuite de timer", () => {
    const fake = installFakeAudio();
    restore = fake.restore;
    const engine = new AudioEngine({ ...DEFAULT_AUDIO_SETTINGS, muted: false });
    engine.unlock();
    engine.setAmbience('slots');
    expect(engine.playingAmbience).toBe('slots');
    // Même salle → pas de redémarrage.
    engine.setAmbience('slots');
    expect(engine.playingAmbience).toBe('slots');
    engine.setAmbience('roulette');
    expect(engine.playingAmbience).toBe('roulette');
    engine.setAmbience('vip', false);
    expect(engine.playingAmbience).toBeNull();
    engine.setAmbience('bar');
    expect(engine.playingAmbience).toBe('bar');
    engine.stopAmbience();
    expect(engine.playingAmbience).toBeNull();
  });

  it('joue les réactions, la musique de machine et les sons de jeu sans exception', () => {
    const fake = installFakeAudio();
    restore = fake.restore;
    const engine = new AudioEngine({ ...DEFAULT_AUDIO_SETTINGS, muted: false });
    engine.unlock();
    expect(() => {
      engine.click();
      engine.spinStart(5);
      engine.reelStop(0);
      engine.reelStop(1);
      engine.winSmall();
      engine.winBig();
      engine.jackpot();
      engine.lose();
      engine.chip();
      engine.cardDeal();
      engine.cardFlip();
      engine.rouletteSpin();
      engine.rouletteDrop();
      engine.diceRoll();
      engine.diceLand();
      engine.notify('achievement');
      engine.notify('level');
      engine.notify('mission');
      engine.notify('reward');
      engine.notify('info');
      engine.startMusic({ title: 'Test', bpm: 120, notes: [220, 261.63, 293.66, 329.63, 392, 440], wave: 'triangle' });
    }).not.toThrow();
    expect(engine.playingMusic).toBe(true);
    engine.stopMusic();
    expect(engine.playingMusic).toBe(false);
    engine.stopAmbience();
  });

  it('Phase 38 : les 18 salles + couloir ont chacune leur thème, volumes par défaut bas', () => {
    // 19 thèmes : les 18 salles (Hall Principal inclus) et le couloir Avenue Royale.
    expect(AMBIENCE_ROOMS.length).toBeGreaterThanOrEqual(19);
    for (const room of ['prestige', 'cabaret', 'lagoon', 'belvedere', 'studio', 'encheres']) {
      expect(AMBIENCE_ROOMS).toContain(room);
      expect(ambienceTheme(room)).not.toEqual(ambienceTheme('hall'));
    }
    // Chaque salle a une signature sonore distincte (nappe + onde + souffle).
    const signatures = new Set(AMBIENCE_ROOMS.map((r) => `${ambienceTheme(r).pad.join(',')}|${ambienceTheme(r).wave}|${ambienceTheme(r).airHz}`));
    expect(signatures.size).toBe(AMBIENCE_ROOMS.length);
    // Volume bas par défaut : musique et ambiance discrètes, effets contenus.
    expect(DEFAULT_AUDIO_SETTINGS.master).toBeLessThanOrEqual(0.6);
    expect(DEFAULT_AUDIO_SETTINGS.music).toBeLessThanOrEqual(0.4);
    expect(DEFAULT_AUDIO_SETTINGS.effects).toBeLessThanOrEqual(0.6);
    expect(DEFAULT_AUDIO_SETTINGS.ambience).toBeLessThanOrEqual(0.5);
    // Bruits de pas selon le revêtement.
    expect(stepSurfaceFor('bar')).toBe('wood');
    expect(stepSurfaceFor('taverne')).toBe('wood');
    expect(stepSurfaceFor('lagoon')).toBe('water');
    expect(stepSurfaceFor('craps')).toBe('marble');
    expect(stepSurfaceFor('poker')).toBe('carpet');
    expect(stepSurfaceFor('inconnue')).toBe('marble');
  });

  it("Phase 38 : rien avant le premier geste, puis l'ambiance de la salle démarre au déverrouillage", () => {
    const fake = installFakeAudio();
    restore = fake.restore;
    const engine = new AudioEngine({ ...DEFAULT_AUDIO_SETTINGS, muted: false });
    // Avant unlock (aucun clic) : la salle est mémorisée mais aucun timer ni son ne démarre.
    engine.setAmbience('bar');
    expect(engine.playingAmbience).toBeNull();
    engine.unlock();
    expect(engine.playingAmbience).toBe('bar');
    engine.stopAmbience();
    expect(engine.playingAmbience).toBeNull();
  });

  it("Phase 38 : bruitages d'ambiance (pas, jetons, verre, plouf, détente) sans exception", () => {
    const fake = installFakeAudio();
    restore = fake.restore;
    const engine = new AudioEngine({ ...DEFAULT_AUDIO_SETTINGS, muted: false });
    // Avant unlock : silencieux, aucune exception.
    expect(() => {
      engine.step('marble');
      engine.potCollect();
      engine.orderDrink();
      engine.splash();
    }).not.toThrow();
    engine.unlock();
    expect(() => {
      for (const surface of ['marble', 'wood', 'carpet', 'water'] as const) engine.step(surface);
      engine.chipPush();
      engine.potCollect();
      engine.stool(false);
      engine.stool(true);
      engine.orderDrink();
      engine.splash(false);
      engine.splash(true);
      engine.relaxChime();
    }).not.toThrow();
    engine.stopAmbience();
  });
});
