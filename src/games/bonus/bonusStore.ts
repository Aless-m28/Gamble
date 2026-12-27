import { create } from 'zustand';
import { audio } from '../../audio';
import { browserStorage, type StorageLike } from '../../economy/walletPersistence';
import { bank } from '../../economy/bank';
import { useSessionStore } from '../../economy/session';
import { isDemoActive } from '../../economy/bank';
import { useOnlineStore } from '../../net/onlineStore';
import { useProfile } from '../../progression/profileStore';
import { emitVfx } from '../../vfx/vfxStore';
import { getSlotConfig } from '../../data/machines';
import { resolveSpin } from '../../slots/resolveSpin';
import { createRng, randomSeed } from '../../slots/rng';
import {
  CHESTS,
  getChest,
  rollChest,
  type ChestReward,
  type ChestTier,
} from './chests';
import { canSpinWheel, dayKey, DAILY_WHEEL_SEGMENTS, pickWheelIndex, type WheelSegment } from './dailyWheel';
import {
  bingoPayout,
  drawBalls,
  generateTicket,
  BINGO_DEFAULT_BET,
  type BingoResult,
  type BingoTicket,
} from './bingo';
import {
  makeBotScores,
  settleTournament,
  TOURNAMENT_ENTRY_FEE,
  TOURNAMENT_SPINS,
  type TournamentOutcome,
} from './slotsTournament';
import {
  dealVideoPoker,
  drawVideoPoker,
  videoPokerLabel,
  videoPokerPayout,
  VIDEO_POKER_DEFAULT_BET,
  cardLabel,
  type PlayingCard,
  type VideoPokerHand,
} from './videoPoker';

/**
 * Magasin de la Phase bonus 8 : poker vidéo, bingo, tournoi de machines,
 * roue quotidienne et coffres. Chaque activité dépense et crédite le
 * portefeuille Royal Chips, alimente le profil (XP, succès, missions,
 * historique) et déclenche l'audio et les VFX existants.
 */
export const BONUS_STORAGE_KEY = 'royale-casino:v2:bonus';

export interface BonusPersisted {
  keys: number;
  cosmetics: string[];
  chestsOpened: number;
  lastWheelDay: string | null;
  tournamentsPlayed: number;
  bestTournamentRank: number | null;
  bingoWins: number;
  videoPokerWins: number;
  bonusPlays: number;
}

export const DEFAULT_BONUS: BonusPersisted = {
  keys: 0,
  cosmetics: [],
  chestsOpened: 0,
  lastWheelDay: null,
  tournamentsPlayed: 0,
  bestTournamentRank: null,
  bingoWins: 0,
  videoPokerWins: 0,
  bonusPlays: 0,
};

export function sanitizeBonus(raw: unknown): BonusPersisted {
  if (!raw || typeof raw !== 'object') return { ...DEFAULT_BONUS, cosmetics: [] };
  const r = raw as Partial<BonusPersisted>;
  const int = (v: unknown, fb: number) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? Math.floor(v) : fb);
  return {
    keys: int(r.keys, 0),
    cosmetics: Array.isArray(r.cosmetics) ? r.cosmetics.filter((c): c is string => typeof c === 'string' && c.length > 0 && c.length < 40).slice(0, 40) : [],
    chestsOpened: int(r.chestsOpened, 0),
    lastWheelDay: typeof r.lastWheelDay === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(r.lastWheelDay) ? r.lastWheelDay : null,
    tournamentsPlayed: int(r.tournamentsPlayed, 0),
    bestTournamentRank: typeof r.bestTournamentRank === 'number' && r.bestTournamentRank >= 1 && r.bestTournamentRank <= 6 ? Math.floor(r.bestTournamentRank) : null,
    bingoWins: int(r.bingoWins, 0),
    videoPokerWins: int(r.videoPokerWins, 0),
    bonusPlays: int(r.bonusPlays, 0),
  };
}

export function loadBonus(storage: StorageLike | null): BonusPersisted {
  try {
    const raw = storage?.getItem(BONUS_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_BONUS, cosmetics: [] };
    return sanitizeBonus(JSON.parse(raw));
  } catch {
    return { ...DEFAULT_BONUS, cosmetics: [] };
  }
}

export function saveBonus(storage: StorageLike | null, data: BonusPersisted): void {
  try {
    storage?.setItem(BONUS_STORAGE_KEY, JSON.stringify(data));
  } catch {
    // stockage indisponible : on continue en mémoire
  }
}

// ---------------------------------------------------------------- Types d'état

export type VideoPokerPhase = 'idle' | 'held' | 'done';
export interface VideoPokerState {
  phase: VideoPokerPhase;
  bet: number;
  hand: PlayingCard[];
  deck: PlayingCard[];
  held: boolean[];
  handName: VideoPokerHand | null;
  multiplier: number;
  win: number;
  notice: string | null;
}

export type BingoPhase = 'idle' | 'drawing' | 'done';
export interface BingoState {
  phase: BingoPhase;
  bet: number;
  ticket: BingoTicket | null;
  drawn: number[];
  revealed: number;
  result: BingoResult | null;
  multiplier: number;
  win: number;
  notice: string | null;
  /** Lot 51 — le serveur a déjà débité la mise et crédité le gain (pas de second règlement local). */
  serverSettled: boolean;
}

export type TournamentPhase = 'idle' | 'running' | 'done';
export interface TournamentState {
  phase: TournamentPhase;
  slotId: string;
  spinsLeft: number;
  score: number;
  lastWin: number;
  lastJackpot: boolean;
  bots: Array<{ name: string; score: number }>;
  outcome: TournamentOutcome | null;
  notice: string | null;
}

export interface WheelState {
  spinning: boolean;
  segmentIndex: number | null;
  prize: { label: string; kind: 'rc' | 'key'; amount: number } | null;
  notice: string | null;
}

export interface BonusState extends BonusPersisted {
  videoPoker: VideoPokerState;
  bingo: BingoState;
  tournament: TournamentState;
  wheel: WheelState;
  chest: { opening: ChestTier | null; reward: ChestReward | null; notice: string | null };
  setBonus: (patch: Partial<BonusPersisted>) => void;
  // Poker vidéo
  vpSetBet: (bet: number) => void;
  vpDeal: () => void;
  vpToggleHold: (index: number) => void;
  vpDraw: () => void;
  vpClearNotice: () => void;
  // Bingo
  bingoSetBet: (bet: number) => void;
  bingoPlay: () => Promise<void>;
  bingoRevealNext: () => void;
  bingoClearNotice: () => void;
  // Tournoi
  tournamentPlay: (slotId: string, playerName: string) => Promise<void>;
  tournamentSpin: () => void;
  tournamentLeave: () => void;
  // Roue
  wheelSpin: () => Promise<void>;
  wheelClearNotice: () => void;
  // Coffres
  openChest: (tier: ChestTier, payWith: 'rc' | 'key') => void;
  chestClose: () => void;
}

const emptyVp = (): VideoPokerState => ({
  phase: 'idle',
  bet: VIDEO_POKER_DEFAULT_BET,
  hand: [],
  deck: [],
  held: [false, false, false, false, false],
  handName: null,
  multiplier: 0,
  win: 0,
  notice: null,
});

const emptyBingo = (): BingoState => ({
  phase: 'idle',
  bet: BINGO_DEFAULT_BET,
  ticket: null,
  drawn: [],
  revealed: 0,
  result: null,
  multiplier: 0,
  win: 0,
  notice: null,
  serverSettled: false,
});

const emptyTournament = (slotId = 'lucky-seven'): TournamentState => ({
  phase: 'idle',
  slotId,
  spinsLeft: TOURNAMENT_SPINS,
  score: 0,
  lastWin: 0,
  lastJackpot: false,
  bots: [],
  outcome: null,
  notice: null,
});

const storage = browserStorage();

export const useBonusStore = create<BonusState>((set, get) => {
  /** Persiste les champs d'inventaire (clés, cosmétiques, roue, records). */
  const persist = (patch: Partial<BonusPersisted>) => {
    set(patch);
    const s = get();
    saveBonus(storage, {
      keys: s.keys,
      cosmetics: s.cosmetics,
      chestsOpened: s.chestsOpened,
      lastWheelDay: s.lastWheelDay,
      tournamentsPlayed: s.tournamentsPlayed,
      bestTournamentRank: s.bestTournamentRank,
      bingoWins: s.bingoWins,
      videoPokerWins: s.videoPokerWins,
      bonusPlays: s.bonusPlays,
    });
  };

  const isOnline = () => useOnlineStore.getState().status === 'online';

  return {
    ...loadBonus(storage),
    videoPoker: emptyVp(),
    bingo: emptyBingo(),
    tournament: emptyTournament(),
    wheel: { spinning: false, segmentIndex: null, prize: null, notice: null },
    chest: { opening: null, reward: null, notice: null },

    setBonus: (patch) => persist(patch),

    // ------------------------------------------------------------ Poker vidéo
    vpSetBet: (bet) => set((s) => ({ videoPoker: { ...s.videoPoker, bet: Math.max(1, Math.round(bet)) } })),

    vpDeal: () => {
      const vp = get().videoPoker;
      if (vp.phase === 'held') return;
      audio.unlock();
      const wallet = bank();
      if (!wallet.spendChips(vp.bet, 'Poker vidéo — mise')) {
        set({ videoPoker: { ...emptyVp(), bet: vp.bet, notice: 'Solde insuffisant pour cette mise.' } });
        audio.error();
        return;
      }
      const { hand, deck } = dealVideoPoker(createRng(randomSeed()));
      audio.cardDeal();
      set({ videoPoker: { ...emptyVp(), bet: vp.bet, phase: 'held', hand, deck } });
    },

    vpToggleHold: (index) => {
      const vp = get().videoPoker;
      if (vp.phase !== 'held') return;
      const held = vp.held.map((h, i) => (i === index ? !h : h));
      audio.click();
      set({ videoPoker: { ...vp, held } });
    },

    vpDraw: () => {
      const vp = get().videoPoker;
      if (vp.phase !== 'held') return;
      const { hand } = drawVideoPoker(vp.hand, vp.held, vp.deck);
      const payout = videoPokerPayout(hand, vp.bet);
      const label = videoPokerLabel(payout.hand);
      useSessionStore.getState().record(vp.bet, payout.win);
      audio.cardFlip();
      if (payout.win > 0) {
        bank().settleTableRound({
          game: 'videopoker',
          tableId: 'video-poker-jacks',
          tableName: 'Poker vidéo · Jacks or Better',
          detail: `${label} — ${hand.map(cardLabel).join(' ')}`,
          staked: vp.bet,
          returned: payout.win,
        });
        if (payout.multiplier >= 9) {
          audio.winBig();
          emitVfx('bigwin', { amount: payout.win - vp.bet });
        } else {
          audio.winSmall();
          emitVfx('win', { amount: payout.win - vp.bet });
        }
      } else {
        audio.lose();
      }
      useProfile.getState().recordGame({
        game: 'videopoker',
        label: 'Poker vidéo',
        bet: vp.bet,
        win: payout.win,
        detail: label,
        source: 'solo',
      });
      persist({ videoPokerWins: payout.win > 0 ? get().videoPokerWins + 1 : get().videoPokerWins, bonusPlays: get().bonusPlays + 1 });
      set({
        videoPoker: {
          ...vp,
          phase: 'done',
          hand,
          handName: payout.hand,
          multiplier: payout.multiplier,
          win: payout.win,
        },
      });
    },

    vpClearNotice: () => set((s) => ({ videoPoker: { ...s.videoPoker, notice: null } })),

    // ------------------------------------------------------------------ Bingo
    bingoSetBet: (bet) => set((s) => ({ bingo: { ...s.bingo, bet: Math.max(1, Math.round(bet)) } })),

    bingoPlay: async () => {
      const b = get().bingo;
      if (b.phase === 'drawing') return;
      audio.unlock();
      const bet = b.bet;
      if (isOnline() && !isDemoActive()) {
        const res = await useOnlineStore.getState().emitAck<{
          ok: boolean;
          error?: string;
          ticket?: BingoTicket;
          drawn?: number[];
          win?: number;
          multiplier?: number;
          result?: BingoResult;
          balance?: number;
        }>('bingo:play', { bet });
        if (res?.ok && res.ticket && res.drawn) {
          audio.chip();
          if (typeof res.balance === 'number') bank().applyServerBalance(res.balance);
          set({
            bingo: {
              phase: 'drawing',
              bet,
              ticket: res.ticket,
              drawn: res.drawn,
              revealed: 0,
              result: res.result ?? null,
              multiplier: res.multiplier ?? 0,
              win: res.win ?? 0,
              notice: null,
              serverSettled: true,
            },
          });
          return;
        }
        if (res && !res.ok) {
          set({ bingo: { ...emptyBingo(), bet, notice: res.error ?? 'Partie refusée par le serveur.' } });
          audio.error();
          return;
        }
      }
      if (!bank().spendChips(bet, 'Bingo 75 — carton')) {
        set({ bingo: { ...emptyBingo(), bet, notice: 'Solde insuffisant pour ce carton.' } });
        audio.error();
        return;
      }
      const rng = createRng(randomSeed());
      const ticket = generateTicket(rng);
      const drawn = drawBalls(rng, 35);
      audio.chip();
      set({ bingo: { phase: 'drawing', bet, ticket, drawn, revealed: 0, result: null, multiplier: 0, win: 0, notice: null, serverSettled: false } });
    },

    bingoRevealNext: () => {
      const b = get().bingo;
      if (b.phase !== 'drawing' || !b.ticket) return;
      const next = Math.min(b.drawn.length, b.revealed + 1);
      if (next < b.drawn.length) {
        if (next % 5 === 0) audio.reelStop(0);
        set({ bingo: { ...b, revealed: next } });
        return;
      }
      const payout = bingoPayout(b.ticket, b.drawn, b.bet);
      // En ligne, le serveur a déjà crédité le solde et calculé le gain.
      // Lot 51 — on se fie au drapeau posé à la distribution : si la connexion tombe
      // avant la révélation, le gain déjà crédité par le serveur n'est pas crédité deux fois.
      const onlineResult = b.serverSettled === true;
      const win = onlineResult ? b.win : payout.win;
      const result = onlineResult && b.result ? b.result : payout.result;
      const multiplier = onlineResult ? b.multiplier : payout.multiplier;
      if (!onlineResult) {
        bank().settleTableRound({
          game: 'bingo',
          tableId: 'bingo-75',
          tableName: 'Bingo 75 · Salle des machines',
          detail: result.fullCard ? 'Carton plein !' : result.doubleLine ? 'Double ligne !' : result.line ? 'Ligne !' : 'Aucune ligne',
          staked: b.bet,
          returned: win,
        });
      }
      useProfile.getState().recordGame({
        game: 'bingo',
        label: 'Bingo 75',
        bet: b.bet,
        win,
        detail: result.fullCard ? 'Carton plein' : result.doubleLine ? 'Double ligne' : result.line ? 'Ligne' : 'Aucune ligne',
        source: onlineResult ? 'online' : 'solo',
      });
      if (win > 0) {
        if (result.fullCard) {
          audio.jackpot();
          emitVfx('jackpot', { amount: win - b.bet });
        } else if (result.doubleLine) {
          audio.winBig();
          emitVfx('bigwin', { amount: win - b.bet });
        } else {
          audio.winSmall();
          emitVfx('win', { amount: win - b.bet });
        }
        persist({ bingoWins: get().bingoWins + 1, bonusPlays: get().bonusPlays + 1 });
      } else {
        audio.lose();
        persist({ bonusPlays: get().bonusPlays + 1 });
      }
      set({ bingo: { ...b, revealed: b.drawn.length, phase: 'done', result, multiplier, win, serverSettled: false } });
    },

    bingoClearNotice: () => set((s) => ({ bingo: { ...s.bingo, notice: null } })),

    // --------------------------------------------------------------- Tournoi
    tournamentPlay: async (slotId, playerName) => {
      audio.unlock();
      const config = getSlotConfig(slotId);
      if (!config) {
        set({ tournament: { ...emptyTournament(slotId), notice: 'Machine inconnue.' } });
        return;
      }
      if (isOnline() && !isDemoActive()) {
        const res = await useOnlineStore.getState().emitAck<{
          ok: boolean;
          error?: string;
          outcome?: TournamentOutcome;
          score?: number;
          balance?: number;
        }>('tournament:enter', { slotId, playerName });
        if (res?.ok && res.outcome) {
          if (typeof res.balance === 'number') bank().applyServerBalance(res.balance);
          if (res.outcome.reward > 0) {
            audio.winBig();
            emitVfx(res.outcome.rank === 1 ? 'jackpot' : 'bigwin', { amount: res.outcome.reward });
          } else audio.lose();
          const played = get().tournamentsPlayed + 1;
          const best = get().bestTournamentRank === null ? res.outcome.rank : Math.min(get().bestTournamentRank!, res.outcome.rank);
          persist({ tournamentsPlayed: played, bestTournamentRank: best, bonusPlays: get().bonusPlays + 1 });
          set({
            tournament: {
              phase: 'done',
              slotId,
              spinsLeft: 0,
              score: res.score ?? 0,
              lastWin: 0,
              lastJackpot: false,
              bots: res.outcome.standings.filter((s) => !s.isPlayer).map((s) => ({ name: s.name, score: s.score })),
              outcome: res.outcome,
              notice: null,
            },
          });
          return;
        }
        if (res && !res.ok) {
          audio.error();
          set({ tournament: { ...emptyTournament(slotId), notice: res.error ?? 'Inscription refusée.' } });
          return;
        }
      }
      if (!bank().spendChips(TOURNAMENT_ENTRY_FEE, 'Tournoi de machines — inscription')) {
        audio.error();
        set({ tournament: { ...emptyTournament(slotId), notice: `Solde insuffisant : inscription à ${TOURNAMENT_ENTRY_FEE} RC.` } });
        return;
      }
      audio.chip();
      const bots = makeBotScores(createRng(randomSeed()));
      set({
        tournament: {
          phase: 'running',
          slotId,
          spinsLeft: TOURNAMENT_SPINS,
          score: 0,
          lastWin: 0,
          lastJackpot: false,
          bots,
          outcome: null,
          notice: null,
        },
      });
    },

    tournamentSpin: () => {
      const t = get().tournament;
      if (t.phase !== 'running' || t.spinsLeft <= 0) return;
      const config = getSlotConfig(t.slotId);
      if (!config) return;
      const rng = createRng(randomSeed());
      const res = resolveSpin({
        config,
        balance: 1_000_000,
        jackpotPool: config.jackpot.seed,
        betPerLine: config.defaultBetPerLine,
        activeLines: 1,
        rng,
      });
      const win = res.ok ? res.outcome.totalWin : 0;
      const jackpot = res.ok ? res.outcome.jackpotHit : false;
      audio.spinStart(config.reels);
      audio.reelStop(0);
      if (win > 0) {
        if (jackpot) {
          audio.jackpot();
          emitVfx('jackpot', { amount: win });
        } else if (win >= 100) {
          audio.winBig();
          emitVfx('bigwin', { amount: win });
        } else {
          audio.winSmall();
          emitVfx('win', { amount: win });
        }
      } else audio.lose();
      const spinsLeft = t.spinsLeft - 1;
      const score = t.score + win;
      if (spinsLeft > 0) {
        set({ tournament: { ...t, spinsLeft, score, lastWin: win, lastJackpot: jackpot } });
        return;
      }
      const playerName = useProfile.getState().profile.name || 'Vous';
      const outcome = settleTournament(playerName, score, t.bots);
      if (outcome.reward > 0) {
        bank().creditChips(outcome.reward, `Récompense du tournoi (rang ${outcome.rank})`, 'reward');
        audio.winBig();
      }
      useProfile.getState().recordGame({
        game: 'tournament',
        label: 'Tournoi de machines',
        bet: TOURNAMENT_ENTRY_FEE,
        win: outcome.reward,
        detail: `${config.name} — score ${score} RC, rang ${outcome.rank}`,
        source: 'solo',
      });
      const played = get().tournamentsPlayed + 1;
      const best = get().bestTournamentRank === null ? outcome.rank : Math.min(get().bestTournamentRank!, outcome.rank);
      persist({ tournamentsPlayed: played, bestTournamentRank: best, bonusPlays: get().bonusPlays + 1 });
      set({ tournament: { ...t, spinsLeft: 0, score, lastWin: win, lastJackpot: jackpot, outcome, phase: 'done' } });
    },

    tournamentLeave: () => set((s) => ({ tournament: emptyTournament(s.tournament.slotId) })),

    // ------------------------------------------------------------------ Roue
    wheelSpin: async () => {
      audio.unlock();
      if (get().wheel.spinning) return;
      if (!canSpinWheel(get().lastWheelDay)) {
        set({ wheel: { ...get().wheel, notice: 'La roue est déjà tournée aujourd’hui. Revenez demain !' } });
        return;
      }
      let index: number | null = null;
      let kind: 'rc' | 'key' = 'rc';
      let amount = 0;
      let label = '';
      // Lot 51 — en ligne, le serveur a déjà crédité le gain via le solde renvoyé.
      let creditedByServer = false;
      if (isOnline() && !isDemoActive()) {
        const res = await useOnlineStore.getState().emitAck<{
          ok: boolean;
          error?: string;
          index?: number;
          prize?: { kind: 'rc' | 'key'; amount: number; label?: string };
          balance?: number;
          day?: string;
        }>('bonus:wheel', {});
        if (res?.ok && typeof res.index === 'number' && res.prize) {
          index = res.index;
          kind = res.prize.kind;
          amount = res.prize.amount;
          label = res.prize.label ?? (kind === 'key' ? 'Clé de coffre' : `${amount} RC`);
          if (typeof res.balance === 'number') bank().applyServerBalance(res.balance);
          creditedByServer = true;
          if (res.day) persist({ lastWheelDay: res.day });
        } else if (res && !res.ok) {
          audio.error();
          set({ wheel: { ...get().wheel, notice: res.error ?? 'Roue indisponible pour aujourd’hui.' } });
          return;
        }
      }
      if (index === null) {
        index = pickWheelIndex(createRng(randomSeed()));
        const segment: WheelSegment = DAILY_WHEEL_SEGMENTS[index]!;
        kind = segment.kind;
        amount = segment.amount;
        label = segment.label;
        persist({ lastWheelDay: dayKey() });
      }
      if (kind === 'rc') {
        if (!creditedByServer) bank().creditChips(amount, 'Roue de la fortune quotidienne', 'reward');
      } else persist({ keys: get().keys + amount });
      persist({ lastWheelDay: get().lastWheelDay ?? dayKey(), bonusPlays: get().bonusPlays + 1 });
      audio.spinStart(1);
      window.setTimeout(() => {
        audio.reelStop(0);
        audio.notify('reward');
        emitVfx(kind === 'key' ? 'achievement' : amount >= 250 ? 'bigwin' : 'win', { amount: kind === 'rc' ? amount : undefined });
      }, 900);
      set({ wheel: { spinning: true, segmentIndex: index, prize: { label, kind, amount }, notice: null } });
      window.setTimeout(() => {
        set((s) => ({ wheel: { ...s.wheel, spinning: false } }));
      }, 2600);
    },

    wheelClearNotice: () => set((s) => ({ wheel: { ...s.wheel, notice: null } })),

    // --------------------------------------------------------------- Coffres
    openChest: (tier, payWith) => {
      audio.unlock();
      const def = getChest(tier);
      if (get().chest.opening) return;
      if (payWith === 'key') {
        if (get().keys < def.keys) {
          set({ chest: { ...get().chest, notice: `Il manque ${def.keys - get().keys} clé(s) pour ce coffre.` } });
          audio.error();
          return;
        }
      } else if (!bank().spendChips(def.priceRc, `${def.name} — achat`)) {
        set({ chest: { ...get().chest, notice: 'Solde insuffisant pour ce coffre.' } });
        audio.error();
        return;
      }
      const reward = rollChest(tier, createRng(randomSeed()));
      if (payWith === 'key') persist({ keys: get().keys - def.keys });
      bank().creditChips(reward.rc, `${def.name} — trésor`, 'reward');
      audio.chip();
      window.setTimeout(() => {
        if (reward.cosmetic) {
          audio.notify('achievement');
          emitVfx(tier === 'gold' ? 'jackpot' : 'achievement');
        } else {
          audio.notify('reward');
          emitVfx(tier === 'gold' ? 'bigwin' : 'win', { amount: reward.rc });
        }
      }, 450);
      const cosmetics = reward.cosmetic && !get().cosmetics.includes(reward.cosmetic) ? [...get().cosmetics, reward.cosmetic] : get().cosmetics;
      persist({ cosmetics, chestsOpened: get().chestsOpened + 1, bonusPlays: get().bonusPlays + 1 });
      useProfile.getState().recordGame({
        game: 'chest',
        label: def.name,
        bet: payWith === 'key' ? 0 : def.priceRc,
        win: reward.rc,
        detail: reward.cosmeticLabel ? `Trésor : ${reward.rc} RC + titre « ${reward.cosmeticLabel} »` : `Trésor : ${reward.rc} RC`,
        source: 'solo',
      });
      set({ chest: { opening: tier, reward, notice: null } });
    },

    chestClose: () => set({ chest: { opening: null, reward: null, notice: null } }),
  };
});

export { CHESTS };
