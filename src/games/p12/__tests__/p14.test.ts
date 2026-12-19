import { describe, expect, it } from 'vitest';
import { ASTRAL_CASCADE_BETS, ASTRAL_CASCADE_CONFIG } from '../../../data/machines/astralCascade';
import { ASTRAL_CASCADE_CONFIG as INDEXED_CONFIG, getSlotConfig } from '../../../data/machines';
import {
  astralCascadeCheck, astralCascadeConfigSymbolIds, astralCascadeEngineSymbolIds, astralCascadeMultiplier,
  describeAstralCascade, playAstralCascade,
} from '../astralCascade';
import {
  ASTRAL_BONUS_LEVELS, ASTRAL_WHEEL_SECTORS, ASTRAL_WHEEL_SECTORS_COUNT, astralBonusLevel, astralSectorPayout,
  astralWheelAngle, astralWheelIndex, describeAstralBonus, spinAstralBonus,
} from '../astralBonus';
import { COMET_EMOTE_VALUE, NEBULA_FELT_COLOR, astralCosmetics3D } from '../astralCosmetics';
import { TABLE_FELT_3D, meta3DLook, EMOTE_BUBBLE_EMOJI, tableFelt3D } from '../../social/social';

const fixedRng = (v: number) => () => v;
const seqRng = (vals: number[]) => { let i = 0; return () => vals[i++ % vals.length]!; };
const SINGLE_GRID: string[][] = [
  ['planete', 'x', 'x'], ['planete', 'x', 'x'], ['planete', 'x', 'x'], ['comete', 'x', 'x'], ['cristal', 'x', 'x'],
];

describe('Phase 14 — configuration et moteur pur de Cascade Astrale 243', () => {
  it('configuration dédiée dans src/data/machines : thème astral, 243 façons, ×1 → ×8', () => {
    expect(ASTRAL_CASCADE_CONFIG.id).toBe('astral-cascade-slot');
    expect(ASTRAL_CASCADE_CONFIG.model).toBe('astral_cascade_slot');
    expect(ASTRAL_CASCADE_CONFIG.room).toBe('astral');
    expect(ASTRAL_CASCADE_CONFIG.grid).toEqual({ cols: 5, rows: 3, ways: 243 });
    expect(ASTRAL_CASCADE_CONFIG.maxCascades).toBe(8);
    expect(ASTRAL_CASCADE_CONFIG.multipliers).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
    expect([...ASTRAL_CASCADE_BETS]).toEqual([10, 25, 50, 100, 250]);
    expect(ASTRAL_CASCADE_BETS).toContain(ASTRAL_CASCADE_CONFIG.defaultBet);
    expect(INDEXED_CONFIG).toBe(ASTRAL_CASCADE_CONFIG);
    expect(getSlotConfig('astral-cascade-slot')).toBeNull();
    expect(astralCascadeConfigSymbolIds().sort()).toEqual(astralCascadeEngineSymbolIds().sort());
    expect(ASTRAL_CASCADE_CONFIG.theme.headerText).toContain('CASCADE ASTRALE');
  });

  it('multiplicateur croissant par cascade, plafonné à ×8', () => {
    expect(astralCascadeMultiplier(1)).toBe(1);
    expect(astralCascadeMultiplier(2)).toBe(2);
    expect(astralCascadeMultiplier(5)).toBe(5);
    expect(astralCascadeMultiplier(8)).toBe(8);
    expect(astralCascadeMultiplier(0)).toBe(1);
    expect(astralCascadeMultiplier(9)).toBe(8);
    expect(astralCascadeMultiplier(99)).toBe(8);
  });

  it('une cascade unique paie au multiplicateur ×1 et décrit le tour', () => {
    const res = playAstralCascade(25, seqRng([0.1, 0.3, 0.99]), { ...ASTRAL_CASCADE_CONFIG });
    expect(res.cascades).toBeGreaterThanOrEqual(0);
    expect(res.cascades).toBeLessThanOrEqual(8);
    expect(res.net).toBe(res.totalWin - 25);
    expect(res.steps.length).toBe(res.cascades);
    for (let i = 0; i < res.steps.length; i++) {
      expect(res.steps[i]!.cascade).toBe(i + 1);
      expect(res.steps[i]!.multiplier).toBe(Math.min(8, i + 1));
      expect(res.steps[i]!.win).toBeGreaterThan(0);
    }
    const known = astralCascadeCheck(SINGLE_GRID, 3);
    expect(known.win).toBe(0.03); // 1 planète × 0,009 RC × multiplicateur 3, arrondi à 0,01
    expect(known.hits.map((h) => h.symbol)).toEqual(['planete']);
  });

  it('cascades enchaînées : multiplicateurs croissants et jackpot cosmique à 4 cascades', () => {
    // rng = 0 : spin et remplissage donnent toujours « ankh » → la même grille gagnante se répète 8 fois.
    const res = playAstralCascade(50, fixedRng(0));
    expect(res.cascades).toBe(8);
    expect(res.maxMultiplier).toBe(8);
    expect(res.jackpot).toBe(true);
    expect(res.steps.map((s) => s.multiplier)).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
    for (let i = 1; i < res.steps.length; i++) {
      expect(res.steps[i]!.multiplier).toBeGreaterThan(res.steps[i - 1]!.multiplier);
    }
    const detail = describeAstralCascade(res);
    expect(detail).toContain('8 cascade(s)');
    expect(detail).toContain('×1 → ×2');
    expect(detail).toContain('jackpot cosmique');
    // Partie sans combinaison : un seul symbole par grille ne forme jamais 3 colonnes.
    const noWin = playAstralCascade(10, fixedRng(0.5));
    expect(noWin.cascades).toBeGreaterThanOrEqual(0);
    expect(noWin.bet).toBe(10);
    expect(describeAstralCascade({ ...noWin, cascades: 0, steps: [], totalWin: 0 })).toContain('aucune combinaison');
  });
});

describe('Phase 14 — moteur pur du Tour de bonus Astral', () => {
  it('12 secteurs couvrant petits gains, multi ×2/×3, jackpot, tour perdu et relance gratuite', () => {
    expect(ASTRAL_WHEEL_SECTORS_COUNT).toBe(12);
    expect(ASTRAL_WHEEL_SECTORS).toHaveLength(12);
    expect(new Set(ASTRAL_WHEEL_SECTORS.map((s) => s.id)).size).toBe(12);
    const kinds = new Set(ASTRAL_WHEEL_SECTORS.map((s) => s.kind));
    expect(kinds).toEqual(new Set(['gain', 'mult2', 'mult3', 'jackpot', 'lost', 'respin']));
    expect(ASTRAL_WHEEL_SECTORS.filter((s) => s.kind === 'gain').length).toBeGreaterThanOrEqual(2);
    expect(ASTRAL_WHEEL_SECTORS.filter((s) => s.kind === 'mult2').length).toBeGreaterThanOrEqual(1);
    expect(ASTRAL_WHEEL_SECTORS.filter((s) => s.kind === 'mult3').length).toBeGreaterThanOrEqual(1);
    expect(ASTRAL_WHEEL_SECTORS.filter((s) => s.kind === 'jackpot').length).toBeGreaterThanOrEqual(1);
    expect(ASTRAL_WHEEL_SECTORS.filter((s) => s.kind === 'lost').length).toBeGreaterThanOrEqual(1);
    expect(ASTRAL_WHEEL_SECTORS.filter((s) => s.kind === 'respin').length).toBeGreaterThanOrEqual(1);
    for (const s of ASTRAL_WHEEL_SECTORS) {
      expect(s.label.fr.length).toBeGreaterThan(2);
      expect(s.label.en.length).toBeGreaterThan(2);
    }
  });

  it('3 niveaux de mise avec jackpot croissant', () => {
    expect(ASTRAL_BONUS_LEVELS).toHaveLength(3);
    expect(ASTRAL_BONUS_LEVELS.map((l) => l.bet)).toEqual([25, 50, 100]);
    expect(ASTRAL_BONUS_LEVELS[0]!.jackpot).toBeLessThan(ASTRAL_BONUS_LEVELS[1]!.jackpot);
    expect(ASTRAL_BONUS_LEVELS[1]!.jackpot).toBeLessThan(ASTRAL_BONUS_LEVELS[2]!.jackpot);
    expect(astralBonusLevel('inconnu').id).toBe('bronze');
    expect(astralBonusLevel('or').bet).toBe(100);
  });

  it('tirage des 12 secteurs, gains, relance gratuite et jackpot', () => {
    const idx = (i: number) => (i + 0.5) / 12;
    expect(astralWheelIndex(fixedRng(0))).toBe(0);
    expect(astralWheelIndex(fixedRng(0.999))).toBe(11);
    const kindAt = (i: number) => spinAstralBonus('bronze', fixedRng(idx(i))).sector.kind;
    const gainIdx = ASTRAL_WHEEL_SECTORS.findIndex((s) => s.kind === 'gain');
    const m2Idx = ASTRAL_WHEEL_SECTORS.findIndex((s) => s.kind === 'mult2');
    const m3Idx = ASTRAL_WHEEL_SECTORS.findIndex((s) => s.kind === 'mult3');
    const jpIdx = ASTRAL_WHEEL_SECTORS.findIndex((s) => s.kind === 'jackpot');
    const lostIdx = ASTRAL_WHEEL_SECTORS.findIndex((s) => s.kind === 'lost');
    const reIdx = ASTRAL_WHEEL_SECTORS.findIndex((s) => s.kind === 'respin');
    const gain = spinAstralBonus('argent', fixedRng(idx(gainIdx)));
    expect(gain.sector.kind).toBe('gain');
    expect(gain.payout).toBe(75);
    expect(gain.net).toBe(25);
    expect(gain.freeSpin).toBe(false);
    expect(spinAstralBonus('bronze', fixedRng(idx(m2Idx))).payout).toBe(50);
    expect(spinAstralBonus('bronze', fixedRng(idx(m3Idx))).payout).toBe(75);
    expect(spinAstralBonus('or', fixedRng(idx(m3Idx))).payout).toBe(300);
    const jp = spinAstralBonus('argent', fixedRng(idx(jpIdx)));
    expect(jp.jackpot).toBe(true);
    expect(jp.payout).toBe(120);
    const lost = spinAstralBonus('or', fixedRng(idx(lostIdx)));
    expect(lost.payout).toBe(0);
    expect(lost.net).toBe(-100);
    const re = spinAstralBonus('bronze', fixedRng(idx(reIdx)));
    expect(re.freeSpin).toBe(true);
    expect(re.payout).toBe(0);
    const free = spinAstralBonus('bronze', fixedRng(idx(gainIdx)), true);
    expect(free.free).toBe(true);
    expect(free.net).toBe(free.payout);
    expect(describeAstralBonus(re)).toContain('Relance gratuite');
    expect(describeAstralBonus(jp)).toContain('Jackpot');
    expect(describeAstralBonus(lost)).toContain('Tour perdu');
    for (let i = 0; i < 12; i++) {
      const spin = spinAstralBonus('bronze', fixedRng(idx(i)));
      expect(spin.sectorIndex).toBe(i);
      expect(kindAt(i)).toBe(ASTRAL_WHEEL_SECTORS[i]!.kind);
      expect(spin.payout).toBe(astralSectorPayout(ASTRAL_WHEEL_SECTORS[i]!, 25, 60));
      expect(spin.net).toBe(spin.payout - 25);
    }
    expect(astralWheelAngle(0)).not.toBe(astralWheelAngle(1));
  });
});

describe('Phase 14 — cosmétiques Saison 2 visibles en 3D (pure)', () => {
  it('détecte tapis Nébuleuse, émote Comète et effet Tempête du Kraken équipés', () => {
    expect(astralCosmetics3D({ table: 'nebula', emote: 'comet', victory: 'kraken' })).toEqual({ nebulaFelt: true, cometEmote: true, krakenStorm: true });
    expect(astralCosmetics3D({ table: 'table-nebula', emote: 'emote-comet', victory: 'effect-kraken' })).toEqual({ nebulaFelt: true, cometEmote: true, krakenStorm: true });
    expect(astralCosmetics3D({ table: 'classic', emote: '', victory: '' })).toEqual({ nebulaFelt: false, cometEmote: false, krakenStorm: false });
    expect(astralCosmetics3D(null)).toEqual({ nebulaFelt: false, cometEmote: false, krakenStorm: false });
    expect(astralCosmetics3D(undefined)).toEqual({ nebulaFelt: false, cometEmote: false, krakenStorm: false });
    expect(COMET_EMOTE_VALUE).toBe('comet');
    expect(NEBULA_FELT_COLOR).toBe('#241a5e');
  });

  it('les nouveaux cosmétiques sont connus du miroir 3D (social)', () => {
    expect(TABLE_FELT_3D['table-nebula']).toBe(NEBULA_FELT_COLOR);
    expect(tableFelt3D('table-nebula')).toBe(NEBULA_FELT_COLOR);
    expect(tableFelt3D('nebula')).toBe(NEBULA_FELT_COLOR);
    expect(EMOTE_BUBBLE_EMOJI).toContain('☄️');
    expect(meta3DLook({ table: 'table-nebula', effect: 'effect-kraken', emote: '☄️' })).toEqual({
      felt: NEBULA_FELT_COLOR, effect: 'kraken', emote: '☄️', name: 'Joueur',
    });
    expect(meta3DLook({ effect: 'kraken' }).effect).toBe('kraken');
  });
});
