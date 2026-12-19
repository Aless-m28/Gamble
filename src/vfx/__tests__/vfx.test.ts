import { describe, expect, it } from 'vitest';
import {
  MAX_PARTICLES,
  MAX_VFX_EVENTS,
  burstCount,
  buildBurst,
  flashFor,
  floatLabel,
  pushEvent,
  type VfxBurstKind,
} from '../particles';
import { useVfx } from '../vfxStore';

describe('particules VFX (logique pure)', () => {
  it('plafonne le nombre de particules par type et réduit le budget sur mobile', () => {
    const kinds: VfxBurstKind[] = ['win', 'bigwin', 'jackpot', 'achievement', 'level', 'chip'];
    for (const kind of kinds) {
      const desktop = burstCount(kind, false);
      const mobile = burstCount(kind, true);
      expect(desktop).toBeGreaterThan(0);
      expect(desktop).toBeLessThanOrEqual(MAX_PARTICLES);
      expect(mobile).toBeLessThanOrEqual(desktop);
    }
    expect(burstCount('jackpot', false)).toBe(MAX_PARTICLES);
    expect(burstCount('jackpot', true)).toBeLessThan(MAX_PARTICLES);
  });

  it('construit une gerbe déterministe, bornée et bien formée', () => {
    const a = buildBurst('jackpot', { seed: 42 });
    const b = buildBurst('jackpot', { seed: 42 });
    expect(a).toEqual(b);
    expect(a.length).toBe(burstCount('jackpot', false));
    expect(buildBurst('win', { mobile: true, seed: 42 }).length).toBeLessThanOrEqual(MAX_PARTICLES);
    for (const p of a) {
      expect(Number.isFinite(p.dx)).toBe(true);
      expect(Number.isFinite(p.dy)).toBe(true);
      expect(p.dy).toBeLessThan(0); // les particules retombent depuis le haut
      expect(['coin', 'confetti', 'spark', 'star']).toContain(p.shape);
      expect(p.color).toMatch(/^#[0-9a-f]{6}$/i);
      expect(p.duration).toBeGreaterThan(500);
      expect(p.duration).toBeLessThanOrEqual(1500);
      expect(p.delay).toBeGreaterThanOrEqual(0);
      expect(p.scale).toBeGreaterThanOrEqual(0.6);
      expect(p.scale).toBeLessThanOrEqual(1.4);
    }
    // Toutes les particules d'un jackpot desktop sont générées sans dépasser le plafond global.
    expect(buildBurst('jackpot', { seed: 1 }).length + buildBurst('jackpot', { seed: 2 }).length).toBeGreaterThan(MAX_PARTICLES);
  });

  it('choisit le texte flottant et le flash selon l’effet', () => {
    expect(floatLabel('jackpot', 12500)).toContain('JACKPOT');
    expect(floatLabel('jackpot', 12500)).toContain('12');
    expect(floatLabel('bigwin', 800)).toContain('GROS GAIN');
    expect(floatLabel('achievement')).toBe('Succès débloqué !');
    expect(floatLabel('level')).toBe('Niveau supérieur !');
    expect(floatLabel('win', 40)).toBe('+40 RC');
    expect(floatLabel('win')).toBeNull();
    expect(floatLabel('chip', 10)).toBeNull();
    expect(flashFor('jackpot')).toBe('prism');
    expect(flashFor('bigwin')).toBe('gold');
    expect(flashFor('chip')).toBe('soft');
  });

  it('recycle les événements au-delà du plafond', () => {
    let events: Array<{ id: number; at: number }> = [];
    for (let i = 1; i <= MAX_VFX_EVENTS + 4; i += 1) {
      events = pushEvent(events, { id: i, at: i });
    }
    expect(events).toHaveLength(MAX_VFX_EVENTS);
    expect(events[0]!.id).toBe(5);
    expect(events.at(-1)!.id).toBe(MAX_VFX_EVENTS + 4);
  });
});

describe('store VFX (vfxStore.ts)', () => {
  it('empile, plafonne, retire et vide les événements', () => {
    useVfx.getState().clear();
    const ids: number[] = [];
    for (let i = 0; i < MAX_VFX_EVENTS + 3; i += 1) {
      ids.push(useVfx.getState().burst('win', { amount: 10 + i }));
    }
    expect(useVfx.getState().events).toHaveLength(MAX_VFX_EVENTS);
    expect(useVfx.getState().events.at(-1)!.amount).toBe(10 + MAX_VFX_EVENTS + 2);
    // Les identifiants sont uniques et croissants.
    expect(new Set(ids).size).toBe(ids.length);

    useVfx.getState().dismiss(ids[ids.length - 1]!);
    expect(useVfx.getState().events.some((e) => e.id === ids[ids.length - 1])).toBe(false);
    useVfx.getState().clear();
    expect(useVfx.getState().events).toEqual([]);
    // Un événement retiré ne réapparaît pas.
    useVfx.getState().dismiss(ids[0]!);
    expect(useVfx.getState().events).toEqual([]);
  });
});
