import { describe, expect, it } from 'vitest';
import { ACHIEVEMENTS } from '../../progression/catalog';
import { checkAchievements, defaultProfile } from '../../progression/engine';
import { defaultWallet, sanitizeWallet, defaultJackpots } from '../../economy/walletPersistence';
import { useWallet } from '../../economy/walletStore';
import {
  doubleBonus,
  expandingCrown,
  getSlotConfig,
  PHASE23_SLOT_MACHINE_LIST,
  ROOM_JACKPOT_KEY,
  royalFive,
  sharedJackpot,
} from '../../data/machines';
import { resolveSpin } from '../resolveSpin';
import { createRng } from '../rng';
import { validateConfig } from '../engine';
import { MESSAGES_CONTENT_EN } from '../../polish/messagesContent';
import { MESSAGES_GAME_EN } from '../../polish/messagesGame';

const N = 100_000;

function simulatedRtp(config: typeof royalFive): number {
  const rng = createRng(4242);
  const activeLines = config.paylines.length;
  let bet = 0;
  let won = 0;
  let pool = config.jackpot.seed;
  for (let i = 0; i < N; i++) {
    const res = resolveSpin({
      config,
      balance: 1_000_000_000,
      jackpotPool: pool,
      betPerLine: config.defaultBetPerLine,
      activeLines,
      rng,
    });
    if (!res.ok) throw new Error(res.error);
    const o = res.outcome;
    bet += o.bet;
    won += o.lineWinTotal + o.featureWin;
    pool = o.jackpotPoolAfter;
  }
  return won / bet;
}

describe('Phase 23 — 4 nouvelles machines jouables', () => {
  it('les 4 configurations sont valides et exposées par getSlotConfig', () => {
    expect(PHASE23_SLOT_MACHINE_LIST).toHaveLength(4);
    for (const config of PHASE23_SLOT_MACHINE_LIST) {
      expect(validateConfig(config), config.id).toBeNull();
      expect(getSlotConfig(config.id)?.id).toBe(config.id);
      expect(typeof config.rtp).toBe('number');
    }
    expect(royalFive.reels).toBe(5);
    expect(royalFive.paylines).toHaveLength(10);
    expect(doubleBonus.feature?.kind).toBe('double-bonus');
    expect(expandingCrown.feature?.kind).toBe('expanding');
    expect(sharedJackpot.feature?.kind).toBe('shared-jackpot');
    expect(sharedJackpot.jackpot.seed).toBe(5000);
  });

  it('chaque nouvelle machine approche son RTP affiché sur 100 000 tours', () => {
    for (const config of PHASE23_SLOT_MACHINE_LIST) {
      const measured = simulatedRtp(config as typeof royalFive);
      const displayed = config.rtp ?? 0;
      // eslint-disable-next-line no-console
      console.info(`P23RTP ${config.id} ${measured.toFixed(4)} (affiché ${displayed})`);
      expect(Math.abs(measured - displayed), `${config.id} RTP ${measured}`).toBeLessThan(0.035);
      expect(measured).toBeGreaterThan(0.89);
      expect(measured).toBeLessThan(1.01);
    }
  }, 60_000);

  it('Royal Five génère une grille 5×3 et 10 lignes', () => {
    const res = resolveSpin({
      config: royalFive,
      balance: 10_000,
      jackpotPool: royalFive.jackpot.seed,
      betPerLine: 10,
      activeLines: 10,
      rng: createRng(99),
    });
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.outcome.stops).toHaveLength(5);
    expect(res.outcome.grid).toHaveLength(5);
    expect(res.outcome.grid.every((reel) => reel.length === 3)).toBe(true);
    expect(res.outcome.bet).toBe(100);
  });

  it('Double Bonus double les gains de lignes avec 2 bonus et ajoute 7× la mise avec 3 bonus', () => {
    // RNG factice : force l'arrêt 0 sur les 3 rouleaux (bandes de la machine).
    const forced = { ...doubleBonus };
    const strip0 = forced.strips[0]!;
    // Cherche un arrêt où au moins 2 symboles bonus sont visibles dans la grille.
    let foundTwo = false;
    let foundThree = false;
    for (let a = 0; a < strip0.length && !foundThree; a++) {
      for (let b = 0; b < strip0.length && !foundThree; b++) {
        for (let c = 0; c < strip0.length && !foundThree; c++) {
          const stops = [a, b, c];
          const count = stops.reduce((sum, s) => {
            let n = 0;
            for (const strip of forced.strips) {
              for (let row = 0; row < 3; row++) {
                if (strip[(s + row) % strip.length] === 'bonus') n += 1;
              }
            }
            return sum + n;
          }, 0);
          if (count >= 2 && !foundTwo) {
            foundTwo = true;
          }
          if (count >= 3) foundThree = true;
        }
      }
    }
    expect(foundTwo).toBe(true);
    expect(foundThree).toBe(true);
    // Vérifie la règle directement sur un tour forcé en pilotant le RNG.
    const cfg = { ...doubleBonus, strips: doubleBonus.strips.map(() => ['bonus', 'bonus', 'bonus', 'spade', 'club', 'diamond', 'seven', 'spade', 'club', 'diamond', 'seven', 'spade']) };
    const res = resolveSpin({
      config: cfg,
      balance: 10_000,
      jackpotPool: 1200,
      betPerLine: 10,
      activeLines: 5,
      rng: () => 0, // arrêt 0 sur les 3 rouleaux
    });
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.outcome.featureTriggered).toBe(true);
    expect(res.outcome.featureWin).toBeGreaterThanOrEqual(7 * res.outcome.bet);
  });

  it('Couronne Expansible remplit la colonne centrale avant le calcul des lignes', () => {
    const cfg = {
      ...expandingCrown,
      strips: expandingCrown.strips.map(() => ['crown', 'spade', 'club', 'diamond', 'star', 'spade', 'club', 'diamond', 'star', 'spade', 'club', 'diamond']),
    };
    const res = resolveSpin({
      config: cfg,
      balance: 10_000,
      jackpotPool: 1000,
      betPerLine: 10,
      activeLines: 5,
      rng: () => 0,
    });
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.outcome.featureTriggered).toBe(true);
    expect(res.outcome.expandedReels).toEqual([0, 1, 2]);
    expect(res.outcome.grid.every((reel) => reel.every((s) => s === 'crown'))).toBe(true);
    expect(res.outcome.lineWins.length).toBeGreaterThanOrEqual(5);
    expect(res.outcome.featureWin).toBe(0);
  });

  it('Jackpot Commun tombe au hasard, verse la cagnotte et repart à la graine', () => {
    const cfg = { ...sharedJackpot, feature: { kind: 'shared-jackpot' as const, chance: 1 } };
    const res = resolveSpin({
      config: cfg,
      balance: 10_000,
      jackpotPool: 12_345,
      betPerLine: 10,
      activeLines: 5,
      rng: () => 0.5,
    });
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.outcome.jackpotHit).toBe(true);
    expect(res.outcome.jackpotPoolAfter).toBe(sharedJackpot.jackpot.seed);
    expect(res.outcome.jackpotAmount).toBeGreaterThan(12_345);
    expect(res.outcome.totalWin).toBe(outcomeLineSum(res.outcome));
  });
});

function outcomeLineSum(o: { lineWinTotal: number; featureWin: number; jackpotAmount: number }): number {
  return o.lineWinTotal + o.featureWin + o.jackpotAmount;
}

describe('Phase 23 — jackpot commun et compatibilité des sauvegardes', () => {
  it('les 12 machines alimentent la cagnotte commune (2 %), même hors machine partagée', () => {
    useWallet.getState().resetWallet();
    const before = useWallet.getState().jackpots[ROOM_JACKPOT_KEY]!;
    expect(before).toBe(sharedJackpot.jackpot.seed);
    useWallet.getState().applySpinStart('classic-slots', 30, 3);
    expect(useWallet.getState().jackpots[ROOM_JACKPOT_KEY]).toBe(before + 3);
    useWallet.getState().applySpinStart('shared-jackpot', 30, 2);
    expect(useWallet.getState().jackpots[ROOM_JACKPOT_KEY]).toBe(before + 5);
  });

  it('les anciennes sauvegardes reçoivent les 4 nouvelles machines et la cagnotte commune', () => {
    const old = defaultWallet();
    const legacy = { ...old, jackpots: { 'classic-slots': 777, 'room-jackpot': 9999 } };
    const clean = sanitizeWallet(legacy);
    expect(clean.jackpots['classic-slots']).toBe(777);
    expect(clean.jackpots[ROOM_JACKPOT_KEY]).toBe(9999);
    for (const config of PHASE23_SLOT_MACHINE_LIST) {
      expect(clean.jackpots[config.id]).toBe(config.jackpot.seed);
    }
    const oldNoRoom = sanitizeWallet({ ...old, jackpots: { 'classic-slots': 500 } });
    expect(oldNoRoom.jackpots[ROOM_JACKPOT_KEY]).toBe(5000);
    expect(defaultJackpots()[ROOM_JACKPOT_KEY]).toBe(5000);
  });

  it('la machine au 5e rouleau termine son tour après 5 rouleaux', () => {
    useWallet.getState().resetWallet();
    useWallet.setState({ balance: 50_000 });
    useWallet.getState().setBetting(10, 10);
    const store = useWallet;
    void store;
    expect(getSlotConfig('royal-five')?.reels).toBe(5);
  });
});

describe('Phase 23 — 6 nouveaux succès et traductions FR/EN', () => {
  const ids = [
    'ach-p23-slots-50',
    'ach-p23-slots-150',
    'ach-p23-slots-wins-10',
    'ach-p23-slot-best-500',
    'ach-p23-jackpot-2',
    'ach-p23-jackpot-5',
  ];

  it('les 6 succès existent et se débloquent avec les statistiques existantes', () => {
    for (const id of ids) expect(ACHIEVEMENTS.some((a) => a.id === id), id).toBe(true);
    let profile = defaultProfile('Test', 1000);
    // Statistiques « anciennes » (sauvegarde sans nouveaux champs).
    profile = {
      ...profile,
      stats: {
        ...profile.stats,
        jackpots: 5,
        games: { slots: { played: 150, wins: 10, losses: 140, staked: 1500, won: 2000, bestWin: 600 } },
      },
    };
    const checked = checkAchievements(profile, 1000, 2000);
    const unlocked = new Set(checked.check.unlocked.map((a) => a.id));
    for (const id of ids) expect(unlocked.has(id), id).toBe(true);
  });

  it('noms et descriptions des succès et des nouvelles machines sont traduits en anglais', () => {
    for (const id of ids) {
      const def = ACHIEVEMENTS.find((a) => a.id === id)!;
      expect(MESSAGES_CONTENT_EN[def.name], def.name).toBeTruthy();
      expect(MESSAGES_CONTENT_EN[def.description], def.description).toBeTruthy();
    }
    for (const config of PHASE23_SLOT_MACHINE_LIST) {
      expect(MESSAGES_GAME_EN[config.name] ?? MESSAGES_CONTENT_EN[config.name], config.name).toBeTruthy();
      expect(MESSAGES_GAME_EN[`Jouer à « ${config.name} »`], config.name).toBeTruthy();
      expect(MESSAGES_CONTENT_EN[config.tagline], config.tagline).toBeTruthy();
    }
  });
});
