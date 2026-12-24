import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AudioEngine } from '../AudioEngine';
import { createAudioStore } from '../audioStore';
import {
  AUDIO_STORAGE_KEY,
  DEFAULT_AUDIO_SETTINGS,
  channelGain,
  loadAudioSettings,
  sanitizeAudioSettings,
  type AudioVolumes,
} from '../settings';
import AudioPanel, { audioPanelRows } from '../../ui/AudioPanel';

function memoryStorage() {
  const data = new Map<string, string>();
  return {
    data,
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, v),
    removeItem: (k: string) => void data.delete(k),
  };
}

/** Faux contexte WebAudio minimal (mêmes formes que audio.test.ts). */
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
  class FakeAudioContext {
    state = 'running';
    currentTime = 0;
    sampleRate = 800;
    destination = node();
    resume = vi.fn(async () => undefined);
    createGain() { const g = { ...node(), gain: param(1) }; gains.push(g); return g; }
    createBuffer(_c: number, length: number) { return { getChannelData: () => new Float32Array(length) }; }
    createBufferSource() { return { ...node(), buffer: null, loop: false, playbackRate: param(1), start: vi.fn(), stop: vi.fn() }; }
    createBiquadFilter() { return { ...node(), type: 'lowpass', frequency: param(350), Q: param(1) }; }
    createOscillator() { return { ...node(), type: 'sine', frequency: param(440), detune: param(0), start: vi.fn(), stop: vi.fn() }; }
  }
  const prevWindow = (globalThis as { window?: unknown }).window;
  (globalThis as { window?: unknown }).window = {
    AudioContext: FakeAudioContext,
    setInterval: globalThis.setInterval.bind(globalThis),
    clearInterval: globalThis.clearInterval.bind(globalThis),
  };
  return {
    gains,
    restore: () => {
      if (prevWindow === undefined) delete (globalThis as { window?: unknown }).window;
      else (globalThis as { window?: unknown }).window = prevWindow;
    },
  };
}

describe('Lot 25 — panneau audio : catégories séparées et persistance', () => {
  it('ajoute les volumes « effets des tables » et « voix / croupier » avec des défauts bornés', () => {
    expect(DEFAULT_AUDIO_SETTINGS.tables).toBeGreaterThan(0);
    expect(DEFAULT_AUDIO_SETTINGS.tables).toBeLessThanOrEqual(1);
    expect(DEFAULT_AUDIO_SETTINGS.voice).toBeGreaterThan(0);
    expect(DEFAULT_AUDIO_SETTINGS.voice).toBeLessThanOrEqual(1);
    const clean = sanitizeAudioSettings({ tables: 2, voice: -1 });
    expect(clean.tables).toBe(1);
    expect(clean.voice).toBe(0);
    // Ancien réglage enregistré (sans les deux nouveaux champs) : les défauts prennent le relais.
    const old = sanitizeAudioSettings({ master: 0.6, music: 0.35, effects: 0.6, ambience: 0.45 });
    expect(old.tables).toBe(DEFAULT_AUDIO_SETTINGS.tables);
    expect(old.voice).toBe(DEFAULT_AUDIO_SETTINGS.voice);
  });

  it('mémorise les six volumes sur l’appareil et les recharge', () => {
    const storage = memoryStorage();
    const store = createAudioStore(storage);
    store.getState().setVolume('tables', 0.25);
    store.getState().setVolume('voice', 0.8);
    store.getState().setVolume('music', 0.15);
    expect(store.getState().settings).toMatchObject({ tables: 0.25, voice: 0.8, music: 0.15 });
    const raw = JSON.parse(storage.data.get(AUDIO_STORAGE_KEY) ?? '{}') as Record<string, number>;
    expect(raw.tables).toBe(0.25);
    expect(raw.voice).toBe(0.8);
    expect(loadAudioSettings(storage)).toMatchObject({ tables: 0.25, voice: 0.8, music: 0.15 });
    store.getState().resetSettings();
    expect(loadAudioSettings(storage)).toEqual(DEFAULT_AUDIO_SETTINGS);
  });

  it('applique muet global et volume général aux nouvelles catégories', () => {
    const v: AudioVolumes = { muted: false, master: 0.5, music: 0.4, effects: 0.6, ambience: 0.4, tables: 0.8, voice: 0.6 };
    expect(channelGain(v, 'tables')).toBeCloseTo(0.4);
    expect(channelGain(v, 'voice')).toBeCloseTo(0.3);
    expect(channelGain({ ...v, muted: true }, 'tables')).toBe(0);
    expect(channelGain({ ...v, muted: true }, 'voice')).toBe(0);
  });
});

describe('Lot 25 — AudioEngine : bus tables et voix, test par catégorie', () => {
  let restore: (() => void) | null = null;
  afterEach(() => {
    restore?.();
    restore = null;
  });

  it('crée les six bus et applique le volume de chaque catégorie en direct', () => {
    const fake = installFakeAudio();
    restore = fake.restore;
    const engine = new AudioEngine({ ...DEFAULT_AUDIO_SETTINGS, muted: false });
    engine.unlock();
    // master 0.6 × tables 0.7 = 0.42 ; master 0.6 × voice 0.7 = 0.42 ; music 0.21 ; ambience 0.27 ; effects 0.36.
    const initial = fake.gains.map((g) => g.gain.value);
    // 6 bus : master + 5 bus secondaires (music, effects, ambience, tables, voice).
    expect(initial.length).toBeGreaterThanOrEqual(6);
    expect(initial).toContain(0.6);
    expect(initial.some((v) => Math.abs(v - 0.42) < 1e-6)).toBe(true);
    engine.setVolumes({ tables: 0.5, voice: 0.2 });
    expect(engine.getVolumes()).toMatchObject({ tables: 0.5, voice: 0.2 });
    expect(fake.gains.some((g) => g.gain.targets.some((v) => Math.abs(v - 0.3) < 1e-6))).toBe(true);
    expect(fake.gains.some((g) => g.gain.targets.some((v) => Math.abs(v - 0.12) < 1e-6))).toBe(true);
    engine.setMuted(true);
    expect(engine.testChannel('tables')).toBe('muted');
    expect(engine.testChannel('voice')).toBe('muted');
    engine.setMuted(false);
    engine.stopAmbience();
  });

  it('joue une lecture courte pour chaque catégorie et reste propre sans AudioContext', () => {
    const fake = installFakeAudio();
    restore = fake.restore;
    const engine = new AudioEngine({ ...DEFAULT_AUDIO_SETTINGS, muted: false });
    expect(engine.testChannel('music')).toBe('played');
    expect(engine.testChannel('ambience')).toBe('played');
    expect(engine.testChannel('tables')).toBe('played');
    expect(engine.testChannel('effects')).toBe('played');
    expect(engine.testChannel('voice')).toBe('played');
    expect(engine.testChannel('master')).toBe('played');
    // Volume à zéro sur la voix : rien n'est joué, sans exception.
    engine.setVolumes({ voice: 0 });
    expect(engine.testChannel('voice')).toBe('muted');
    engine.setVolumes({ voice: 0.7 });
    engine.stopAmbience();
  });

  it('sans AudioContext, le test est signalé comme bloqué', () => {
    const prevWindow = (globalThis as { window?: unknown }).window;
    delete (globalThis as { window?: unknown }).window;
    try {
      const engine = new AudioEngine({ ...DEFAULT_AUDIO_SETTINGS, muted: false });
      expect(engine.testChannel('tables')).toBe('blocked');
      expect(engine.announceDealer('Les jeux sont faits.')).toBe(false);
    } finally {
      if (prevWindow !== undefined) (globalThis as { window?: unknown }).window = prevWindow;
    }
  });
});

describe('Lot 25 — panneau AUDIO dans Réglages', () => {
  it('affiche les six curseurs, les cinq boutons Tester et le muet global en FR puis EN', () => {
    const htmlFr = renderToStaticMarkup(<AudioPanel />);
    for (const key of ['master', 'music', 'ambience', 'tables', 'voice', 'effects']) {
      expect(htmlFr).toContain(`data-testid="audio-row-${key}"`);
      expect(htmlFr).toContain(`data-testid="audio-slider-${key}"`);
    }
    for (const key of ['music', 'ambience', 'tables', 'voice', 'effects']) {
      expect(htmlFr).toContain(`data-testid="audio-test-${key}"`);
    }
    expect(htmlFr).not.toContain('data-testid="audio-test-master"');
    expect(htmlFr).toContain('data-testid="audio-mute"');
    expect(htmlFr).toContain('Effets des tables (cartes, jetons, bille)');
    expect(htmlFr).toContain('Voix / croupier');
    expect(htmlFr).toContain('Son activé');

    const en = audioPanelRows('en');
    expect(en.map((r) => r.label)).toContain('Table effects (cards, chips, ball)');
    expect(en.map((r) => r.label)).toContain('Voice / dealer');
    expect(en.map((r) => r.label)).not.toContain('Volume général');
    expect(en.filter((r) => r.test !== null).map((r) => r.test)).toEqual(['music', 'ambience', 'tables', 'voice', 'effects']);
  });
});
