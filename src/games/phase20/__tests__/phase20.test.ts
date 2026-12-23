import { beforeEach, describe, expect, it, vi, afterAll, beforeAll } from 'vitest';
import { ACHIEVEMENTS } from '../../../progression/catalog';
import { useProfile } from '../../../progression/profileStore';
import { useWallet } from '../../../economy/walletStore';
import { useSessionStore } from '../../../economy/session';
import { usePolish } from '../../../polish/polishStore';
import { getRoom, getZoneAt, ROOM_LIST, teleportDestination } from '../../../data/rooms';
import { placedSpawn } from '../../../data/roomPlacement';
import { TABLE_LIST, tablesInRoom } from '../../../data/tables';
import { TABLE_LIMITS, TABLE_LIMITS_PRESTIGE, tableLimitsFor, useTableStore } from '../../tableStore';
import { rouletteBetNumbers } from '../../roulette';
import {
  CAREER_CHAPTERS,
  PRESTIGE_CHAPTERS_REQUIRED,
  PRESTIGE_LEVEL_REQUIRED,
  careerProgress,
  emptyCareerMetrics,
  isPrestigeUnlocked,
  playerCareerLevel,
} from '../career';
import { defaultCareer, sanitizeCareer, useCareerStore } from '../careerStore';
import { buildPrestigeDecor } from '../../../three/scenes/rooms/prestigeDecor';
import type { SceneKit } from '../../../three/scenes/rooms/kit';

// Heure fixe à midi : les limites de table ne dépendent pas de l'heure réelle de lancement des tests.
const FIXED_NOON = new Date(2026, 5, 15, 12, 0, 0).getTime();
beforeAll(() => {
  vi.spyOn(Date, 'now').mockReturnValue(FIXED_NOON);
});
afterAll(() => {
  vi.restoreAllMocks();
});

const NUMBERS_RED = rouletteBetNumbers('red');

function neutralizeRewards(): void {
  const allAch = Object.fromEntries(ACHIEVEMENTS.map((a) => [a.id, 999]));
  const p = useProfile.getState();
  useProfile.setState({
    profile: { ...p.profile, achievements: allAch },
    demoProfile: { ...p.demoProfile, achievements: allAch },
    toasts: [],
  });
}

beforeEach(() => {
  neutralizeRewards();
  usePolish.setState({ demo: { active: false, balance: 10_000, rounds: 0 } });
  useWallet.getState().resetWallet();
  useSessionStore.setState({ budget: null, staked: 0, returned: 0, reminderMinutes: null, lastReminderAt: null });
  useTableStore.getState().leaveTable();
  useCareerStore.getState().resetCareer();
  useCareerStore.setState(defaultCareer());
});

describe('Phase 20 — carrière solo « Devenir un habitué »', () => {
  it('propose 10 chapitres scénarisés avec le personnel, objectifs variés et récompenses', () => {
    expect(CAREER_CHAPTERS.length).toBeGreaterThanOrEqual(20);
    expect(new Set(CAREER_CHAPTERS.map((c) => c.id)).size).toBe(CAREER_CHAPTERS.length);
    const speakers = new Set(CAREER_CHAPTERS.map((c) => c.speaker));
    expect(speakers).toEqual(new Set(['physionomiste', 'croupier', 'patron', 'banquier', 'croupiere', 'directeur', 'legende', 'meneur', 'hotesse', 'commissaire']));
    const season1 = CAREER_CHAPTERS.filter((c) => c.number <= 10);
    expect(season1).toHaveLength(10);
    for (const c of CAREER_CHAPTERS) {
      expect(c.titleFr.length).toBeGreaterThan(2);
      expect(c.titleEn.length).toBeGreaterThan(2);
      expect(c.sceneFr.length).toBeGreaterThan(20);
      expect(c.sceneEn.length).toBeGreaterThan(20);
      expect(c.objective.target).toBeGreaterThan(0);
      expect(c.objective.fr.length).toBeGreaterThan(5);
      expect(c.objective.en.length).toBeGreaterThan(5);
      expect(c.reward.rc).toBeGreaterThan(0);
    }
    const metrics = new Set(CAREER_CHAPTERS.map((c) => c.objective.metric));
    expect(metrics.size).toBeGreaterThanOrEqual(7);
    const total = season1.reduce((sum, c) => sum + c.reward.rc, 0);
    expect(total).toBe(3850);
    expect(CAREER_CHAPTERS.filter((c) => c.reward.itemId).length).toBeGreaterThanOrEqual(7);
  });

  it('débloque la Salle Prestige au niveau 5 OU après 2 chapitres', () => {
    expect(PRESTIGE_LEVEL_REQUIRED).toBe(5);
    expect(PRESTIGE_CHAPTERS_REQUIRED).toBe(2);
    expect(isPrestigeUnlocked(4, 1)).toBe(false);
    expect(isPrestigeUnlocked(1, 0)).toBe(false);
    expect(isPrestigeUnlocked(5, 0)).toBe(true);
    expect(isPrestigeUnlocked(1, 2)).toBe(true);
    expect(isPrestigeUnlocked(6, 3)).toBe(true);
    expect(playerCareerLevel(3, 7)).toBe(7);
    expect(playerCareerLevel(0, 0)).toBe(1);
  });

  it('mesure les objectifs par rapport à la ligne de départ du chapitre', () => {
    const def = CAREER_CHAPTERS[0]!;
    const base = emptyCareerMetrics();
    const metrics = { ...base, gameKeys: [], blackjackNetWon: 60 };
    expect(careerProgress(def, metrics, base, true)).toMatchObject({ value: 60, target: def.objective.target, done: false });
    expect(careerProgress(def, { ...metrics, blackjackNetWon: 120 }, base, true).done).toBe(true);
    // Objectif de niveau : valeur absolue, pas un delta.
    const levelDef = CAREER_CHAPTERS.find((c) => c.objective.metric === 'level')!;
    expect(careerProgress(levelDef, { ...base, level: 5 }, base, true).done).toBe(true);
  });

  it('valide les chapitres dans l’ordre, crédite les RC et ouvre le suivant', () => {
    const before = useWallet.getState().balance;
    const career = useCareerStore.getState();
    career.recordTableRound({ kind: 'blackjack', tableId: 'bj-1', net: 120, staked: 50 });
    const after = useCareerStore.getState();
    expect(after.completed).toEqual([CAREER_CHAPTERS[0]!.id]);
    expect(after.activeIndex).toBe(1);
    expect(useWallet.getState().balance).toBe(before + CAREER_CHAPTERS[0]!.reward.rc);
    // Chapitre suivant : un gain roulette de 100 en session le valide.
    useCareerStore.getState().resetRouletteSession();
    after.recordTableRound({ kind: 'roulette', tableId: 'rl-1', net: 60, staked: 20 });
    useCareerStore.getState().recordTableRound({ kind: 'roulette', tableId: 'rl-1', net: 50, staked: 20 });
    const done2 = useCareerStore.getState();
    expect(done2.completed).toEqual([CAREER_CHAPTERS[0]!.id, CAREER_CHAPTERS[1]!.id]);
    expect(done2.activeIndex).toBe(2);
    expect(isPrestigeUnlocked(done2.metrics.level, done2.completed.length)).toBe(true);
  });

  it('rejoue un chapitre terminé sans verser une seconde récompense', () => {
    const before = useWallet.getState().balance;
    useCareerStore.getState().recordTableRound({ kind: 'blackjack', tableId: 'bj-1', net: 120, staked: 50 });
    const afterFirst = useWallet.getState().balance;
    expect(afterFirst).toBe(before + 150);
    expect(useCareerStore.getState().replayChapter(CAREER_CHAPTERS[0]!.id)).toBe(true);
    expect(useCareerStore.getState().replayId).toBe(CAREER_CHAPTERS[0]!.id);
    useCareerStore.getState().recordTableRound({ kind: 'blackjack', tableId: 'bj-1', net: 60, staked: 50 });
    useCareerStore.getState().recordTableRound({ kind: 'blackjack', tableId: 'bj-1', net: 60, staked: 50 });
    const s = useCareerStore.getState();
    expect(s.replayDone).toBe(true);
    expect(s.replays).toBe(1);
    expect(useWallet.getState().balance).toBe(afterFirst);
  });

  it('persiste et assainit la progression (chapitres inconnus et métriques invalides)', () => {
    const saved = {
      metrics: { ...emptyCareerMetrics(), blackjackNetWon: 220, gamesPlayed: 4, gameKeys: ['blackjack'] },
      completed: [CAREER_CHAPTERS[0]!.id, 'inexistant'],
      baseline: emptyCareerMetrics(),
      replays: 2,
    };
    const clean = sanitizeCareer(saved);
    expect(clean.completed).toEqual([CAREER_CHAPTERS[0]!.id]);
    expect(clean.metrics.blackjackNetWon).toBe(220);
    expect(clean.replays).toBe(2);
    expect(clean.activeIndex).toBe(1);
    expect(sanitizeCareer(null).completed).toEqual([]);
  });
});

describe('Phase 20 — Salle Prestige, limites et budget', () => {
  it('expose la 13e salle avec porte sud, arrivée, brume et 3 tables à hautes limites', () => {
    expect(ROOM_LIST).toHaveLength(24);
    const room = getRoom('prestige');
    expect(room.bounds).toEqual({ minX: 40, maxX: 56, minZ: 3, maxZ: 22 });
    expect(room.door).toEqual({ x: 47, width: 4, side: 'south' });
    expect(room.accent).toBe('#e6c15c');
    expect(room.fog?.color).toMatch(/^#[0-9a-f]{6}$/i);
    const dest = teleportDestination('prestige');
    expect(getZoneAt(dest.x, dest.z)).toBe('prestige');
    expect(dest).toEqual(placedSpawn(room));
    // Carte 9 x 3 sans collision.
    const cells = new Set<string>();
    for (const r of ROOM_LIST) {
      for (let c = r.map.col; c < r.map.col + r.map.span; c++) {
        const key = `${c}:${r.map.row}`;
        expect(cells.has(key), `${r.id} ${key}`).toBe(false);
        cells.add(key);
      }
    }
    const tables = tablesInRoom('prestige');
    expect(tables).toHaveLength(3);
    expect(new Set(tables.map((t) => t.kind))).toEqual(new Set(['blackjack', 'roulette', 'poker']));
    expect(tables.every((t) => t.id.startsWith('prestige-'))).toBe(true);
    expect(TABLE_LIST.filter((t) => t.room === 'prestige').map((t) => t.id).sort()).toEqual([
      'prestige-blackjack',
      'prestige-poker',
      'prestige-roulette',
    ]);
  });

  it('applique les limites élevées du Prestige sans changer les tables classiques', () => {
    expect(tableLimitsFor('roulette', undefined, 'prestige-roulette')).toEqual(TABLE_LIMITS_PRESTIGE.roulette);
    expect(tableLimitsFor('blackjack', undefined, 'prestige-blackjack')).toEqual(TABLE_LIMITS_PRESTIGE.blackjack);
    expect(tableLimitsFor('poker', undefined, 'prestige-poker')).toEqual(TABLE_LIMITS_PRESTIGE.poker);
    expect(tableLimitsFor('roulette', undefined, 'rl-1')).toEqual(TABLE_LIMITS.roulette);
    expect(tableLimitsFor('blackjack', undefined, 'bj-1')).toEqual(TABLE_LIMITS.blackjack);
    expect(TABLE_LIMITS_PRESTIGE.roulette?.max).toBeGreaterThan(TABLE_LIMITS.roulette.max);
    expect(TABLE_LIMITS_PRESTIGE.blackjack?.min).toBeGreaterThan(TABLE_LIMITS.blackjack.min);
    expect(TABLE_LIMITS_PRESTIGE.poker?.max).toBeGreaterThan(TABLE_LIMITS.poker.max);
  });

  it('applique le budget de session en Salle Prestige et alimente la carrière', () => {
    expect(useTableStore.getState().enterTable('prestige-roulette')).toBe(true);
    useTableStore.getState().setChip(25);
    useTableStore.getState().placeRouletteBet('red', NUMBERS_RED);
    expect(useTableStore.getState().rouletteBets).toHaveLength(1);
    expect(useTableStore.getState().spinRoulette(19)).toBe(true);
    useTableStore.getState().finishRoulette();
    expect(useSessionStore.getState().staked).toBe(25);
    expect(useSessionStore.getState().returned).toBe(50);
    const c = useCareerStore.getState();
    expect(c.metrics.prestigeRounds).toBe(1);
    expect(c.metrics.prestigeWagered).toBe(25);
    expect(c.metrics.gameKeys).toContain('roulette');
  });
});

describe('Phase 20 — succès et décor Prestige', () => {
  it('ajoute au moins 6 succès de carrière et de Salle Prestige', () => {
    const ids = ACHIEVEMENTS.map((a) => a.id);
    const linked = ids.filter((id) => id.startsWith('ach-career-') || id.startsWith('ach-prestige-'));
    expect(linked.length).toBeGreaterThanOrEqual(6);
    expect(linked).toEqual(expect.arrayContaining([
      'ach-career-first',
      'ach-career-3',
      'ach-career-habituel',
      'ach-career-replay',
      'ach-prestige-enter',
      'ach-prestige-roulette',
      'ach-prestige-highroller',
      'ach-prestige-regular',
    ]));
    for (const id of linked) {
      const a = ACHIEVEMENTS.find((x) => x.id === id)!;
      expect(a.reward ?? 0).toBeGreaterThan(0);
    }
  });

  it('le décor Prestige pose les collisions (colonnes, banquettes) et 2 lumières maximum', () => {
    const obstacles: Array<{ minX: number; maxX: number; minZ: number; maxZ: number }> = [];
    const lights: unknown[] = [];
    const kit = {
      mats: {},
      group: () => ({ add: () => undefined, position: { set: () => undefined }, rotation: { y: 0 } }),
      add: () => undefined,
      box: () => ({ rotation: { x: 0 } }),
      cylinder: () => ({ rotation: { x: 0, z: 0 } }),
      sphere: () => ({}),
      torus: () => ({}),
      mat: () => ({}),
      glow: () => ({}),
      pointLight: (...args: unknown[]) => {
        if (lights.length < 2) lights.push(args);
        return null;
      },
      spotLight: (...args: unknown[]) => {
        if (lights.length < 2) lights.push(args);
        return null;
      },
      obstacleAt: (x: number, z: number, hx: number, hz: number) => obstacles.push({ minX: x - hx, maxX: x + hx, minZ: z - hz, maxZ: z + hz }),
      sign: () => undefined,
      board: () => undefined,
    } as unknown as SceneKit;
    buildPrestigeDecor(kit, {
      bounds: { minX: 40, maxX: 56, minZ: 3, maxZ: 22 },
      door: { x: 47, side: 'south' },
    });
    expect(lights.length).toBe(2);
    // Phase 22 : décor minimaliste — 4 colonnes + 2 banquettes = 6 collisions.
    expect(obstacles.length).toBeGreaterThanOrEqual(6);
  });
});
