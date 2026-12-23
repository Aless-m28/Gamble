import { beforeEach, describe, expect, it } from 'vitest';
import { useWallet } from '../../economy/walletStore';
import { bankBalance, bankCredit, bankRefund, bankStake } from '../../economy/bank';
import { usePolish } from '../../polish/polishStore';
import { defaultProfile } from '../../progression/engine';
import { useProfile } from '../../progression/profileStore';
import { achievementDef } from '../../progression/catalog';
import { buildHelpSteps, roomHelpId } from '../../ui/help/helpContent';
import {
  forecastKey,
  simulateTurfRace,
  turfTicketReturn,
  type TurfTicketSettlement,
} from '../turf/turf';
import { TURF_BETTING_SECONDS, TURF_ROOM_SEED, TurfRoomCycle, turfRoomSeed } from '../turf/turfRoom';
import {
  turfBetOnCycle,
  turfCancelOnCycle,
  turfSettleCycle,
  type TurfWallet,
} from '../turf/turfBetting';
import { getTurfCounters, recordTurfSettlement, resetTurfCounters } from '../turf/turfCareer';
import { registerTurfBetHost, useTurfRoomStore } from '../turf/turfRoomStore';

/** Portefeuille de test en mémoire (mêmes opérations que la banque). */
function memoryWallet(start: number): TurfWallet & { value: number; credits: number } {
  const w = {
    value: start,
    credits: 0,
    balance: () => w.value,
    stake: (amount: number) => {
      if (w.value < amount) return false;
      w.value -= amount;
      return true;
    },
    refund: (amount: number) => {
      w.value += amount;
    },
    credit: (amount: number) => {
      w.value += amount;
      w.credits += amount;
    },
  };
  return w;
}

/** Portefeuille réel branché sur la banque existante (comme le décor 3D). */
const bankWallet: TurfWallet = {
  balance: () => bankBalance(),
  stake: (amount) => bankStake(amount),
  refund: (amount) => bankRefund(amount),
  credit: (amount, label) => bankCredit(amount, label, 'bonus'),
};

function advance(cycle: TurfRoomCycle, seconds: number, dt = 0.05): void {
  for (let t = 0; t < seconds - 1e-9; t += dt) cycle.update(dt);
}

/** Résultat déterministe de la course courante (pour connaître le vainqueur à l'avance). */
function knownResult(cycle: TurfRoomCycle) {
  return simulateTurfRace(cycle.race.runners, cycle.seed);
}

beforeEach(() => {
  usePolish.setState({ demo: { ...usePolish.getState().demo, active: false } });
  useWallet.setState({ balance: 10_000 });
  useProfile.setState({ profile: defaultProfile('Test'), demoProfile: defaultProfile('Test'), toasts: [] });
  resetTurfCounters();
  registerTurfBetHost(null);
  useTurfRoomStore.setState({ shopOpen: false, tickets: [], settlement: null });
});

describe('Étape 3 — Le Turf : paris du guichet sur le cycle de la salle', () => {
  it('valide un gagnant : cote du moteur figée dans le ticket, mise débitée à la validation', () => {
    const cycle = new TurfRoomCycle(TURF_ROOM_SEED);
    const wallet = memoryWallet(1000);
    const runner = cycle.oddsRows()[0]!;
    const expectedOdds = cycle.market.odds.win[runner.runnerId]!;
    const res = turfBetOnCycle(cycle, { type: 'win', runnerId: runner.runnerId, stake: 50 }, wallet);
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.ticket.stake).toBe(50);
    expect(res.ticket.odds).toBe(expectedOdds);
    expect(res.ticket.raceId).toBe(cycle.race.id);
    expect(wallet.value).toBe(950);
    expect(cycle.market.balance).toBe(950);
    expect(cycle.market.tickets).toHaveLength(1);
  });

  it('valide un couplé gagnant (désordre) avec la cote de la paire, indépendamment de l’ordre choisi', () => {
    const a = new TurfRoomCycle(TURF_ROOM_SEED);
    const b = new TurfRoomCycle(TURF_ROOM_SEED);
    const ids = a.oddsRows().slice(0, 2).map((o) => o.runnerId);
    const wa = memoryWallet(1000);
    const wb = memoryWallet(1000);
    const resA = turfBetOnCycle(a, { type: 'forecast', runnerIds: [ids[0]!, ids[1]!], stake: 25 }, wa);
    const resB = turfBetOnCycle(b, { type: 'forecast', runnerIds: [ids[1]!, ids[0]!], stake: 25 }, wb);
    expect(resA.ok && resB.ok).toBe(true);
    if (!resA.ok || !resB.ok) return;
    const key = forecastKey(ids[0]!, ids[1]!);
    expect(resA.ticket.odds).toBe(a.market.odds.forecast[key]);
    expect(resB.ticket.odds).toBe(resA.ticket.odds);
    expect(resA.ticket.runnerIds).toEqual([...ids].sort((x, y) => x - y));
    expect(wa.value).toBe(975);
  });

  it('refuse une mise invalide, un solde insuffisant ou un cheval en double sans toucher au solde', () => {
    const cycle = new TurfRoomCycle(TURF_ROOM_SEED);
    const wallet = memoryWallet(20);
    const id = cycle.oddsRows()[0]!.runnerId;
    expect(turfBetOnCycle(cycle, { type: 'win', runnerId: id, stake: 0 }, wallet)).toEqual({ ok: false, error: 'mise-invalide' });
    expect(turfBetOnCycle(cycle, { type: 'win', runnerId: id, stake: 2.5 }, wallet)).toEqual({ ok: false, error: 'mise-invalide' });
    expect(turfBetOnCycle(cycle, { type: 'win', runnerId: id, stake: 50 }, wallet)).toEqual({ ok: false, error: 'solde-insuffisant' });
    const [x, y] = cycle.oddsRows().map((o) => o.runnerId);
    expect(turfBetOnCycle(cycle, { type: 'forecast', runnerIds: [x!, x!], stake: 5 }, wallet)).toEqual({ ok: false, error: 'cheval-repete' });
    expect(turfBetOnCycle(cycle, { type: 'forecast', runnerIds: [x!, y!], stake: 5 }, wallet).ok).toBe(true);
    expect(wallet.value).toBe(15);
    expect(cycle.market.tickets).toHaveLength(1);
  });

  it('annule avant le départ et rembourse la mise ; plus rien n’est possible après le départ', () => {
    const cycle = new TurfRoomCycle(TURF_ROOM_SEED);
    const wallet = memoryWallet(1000);
    const id = cycle.oddsRows()[0]!.runnerId;
    const placed = turfBetOnCycle(cycle, { type: 'place', runnerId: id, stake: 40 }, wallet);
    expect(placed.ok).toBe(true);
    if (!placed.ok) return;
    expect(wallet.value).toBe(960);
    expect(turfCancelOnCycle(cycle, placed.ticket.id, wallet)).toEqual({ ok: true });
    expect(wallet.value).toBe(1000);
    expect(cycle.market.tickets).toHaveLength(0);

    // Nouveau pari puis départ : annulation et nouveau pari refusés.
    const again = turfBetOnCycle(cycle, { type: 'win', runnerId: id, stake: 20 }, wallet);
    expect(again.ok).toBe(true);
    if (!again.ok) return;
    advance(cycle, TURF_BETTING_SECONDS + 0.2);
    expect(cycle.phase).toBe('racing');
    expect(wallet.value).toBe(980);
    expect(turfCancelOnCycle(cycle, again.ticket.id, wallet)).toEqual({ ok: false, error: 'course-fermee' });
    expect(turfBetOnCycle(cycle, { type: 'win', runnerId: id, stake: 10 }, wallet)).toEqual({ ok: false, error: 'course-fermee' });
    expect(wallet.value).toBe(980);
    expect(turfCancelOnCycle(cycle, 999, wallet)).toEqual({ ok: false, error: 'course-fermee' });
  });

  it('paie automatiquement à l’arrivée : crédit des gagnants, rien pour les perdants, un seul règlement', () => {
    const cycle = new TurfRoomCycle(TURF_ROOM_SEED);
    const wallet = memoryWallet(1000);
    const result = knownResult(cycle);
    const winner = result.order[0]!;
    const loser = result.order[result.order.length - 1]!;
    const winBet = turfBetOnCycle(cycle, { type: 'win', runnerId: winner, stake: 30 }, wallet);
    const loseBet = turfBetOnCycle(cycle, { type: 'win', runnerId: loser, stake: 20 }, wallet);
    const pairBet = turfBetOnCycle(cycle, { type: 'forecast', runnerIds: [result.order[0]!, result.order[1]!], stake: 10 }, wallet);
    expect(winBet.ok && loseBet.ok && pairBet.ok).toBe(true);
    if (!winBet.ok || !loseBet.ok || !pairBet.ok) return;
    expect(wallet.value).toBe(940);
    // Avant l'arrivée, rien n'est payé.
    advance(cycle, TURF_BETTING_SECONDS + 5);
    expect(turfSettleCycle(cycle, wallet)).toBeNull();
    expect(wallet.value).toBe(940);

    advance(cycle, 22);
    expect(cycle.phase).toBe('result');
    const settled = turfSettleCycle(cycle, wallet)!;
    expect(settled).not.toBeNull();
    expect(settled.settlements).toHaveLength(3);
    expect(settled.totalStaked).toBe(60);
    const expectedWin = turfTicketReturn(winBet.ticket, result.finish);
    const expectedLose = turfTicketReturn(loseBet.ticket, result.finish);
    const expectedPair = turfTicketReturn(pairBet.ticket, result.finish);
    expect(expectedWin.won).toBe(true);
    expect(expectedLose.won).toBe(false);
    expect(expectedLose.returned).toBe(0);
    expect(expectedPair.won).toBe(true);
    expect(settled.totalReturned).toBe(expectedWin.returned + expectedPair.returned);
    expect(wallet.value).toBe(940 + settled.totalReturned);
    expect(wallet.credits).toBe(settled.totalReturned);
    expect(cycle.market.phase).toBe('settled');
    // Second appel : déjà réglé, aucun double paiement.
    expect(turfSettleCycle(cycle, wallet)).toBeNull();
    expect(wallet.value).toBe(940 + settled.totalReturned);
  });

  it('le train de la course suivante rouvre les paris (nouveau marché, aucun ticket résiduel)', () => {
    const cycle = new TurfRoomCycle(TURF_ROOM_SEED);
    const wallet = memoryWallet(1000);
    const id = cycle.oddsRows()[0]!.runnerId;
    expect(turfBetOnCycle(cycle, { type: 'win', runnerId: id, stake: 10 }, wallet).ok).toBe(true);
    advance(cycle, 61);
    expect(cycle.phase).toBe('betting');
    expect(cycle.raceIndex).toBe(1);
    expect(cycle.seed).toBe(turfRoomSeed(TURF_ROOM_SEED, 1));
    expect(cycle.market.tickets).toHaveLength(0);
    expect(cycle.market.phase).toBe('betting');
    const next = cycle.oddsRows()[0]!.runnerId;
    expect(turfBetOnCycle(cycle, { type: 'win', runnerId: next, stake: 10 }, wallet).ok).toBe(true);
  });

  it('branche la passerelle du magasin sur la banque réelle : débit, annulation remboursée, solde cohérent', () => {
    const cycle = new TurfRoomCycle(TURF_ROOM_SEED);
    registerTurfBetHost({
      place: (request) => turfBetOnCycle(cycle, request, bankWallet),
      cancel: (ticketId) => turfCancelOnCycle(cycle, ticketId, bankWallet),
    });
    const store = useTurfRoomStore.getState();
    const start = bankBalance();
    const id = cycle.oddsRows()[0]!.runnerId;
    const placed = store.placeBet({ type: 'win', runnerId: id, stake: 100 });
    expect(placed.ok).toBe(true);
    if (!placed.ok) return;
    expect(bankBalance()).toBe(start - 100);
    expect(useTurfRoomStore.getState().cancelBet(placed.ticket.id)).toEqual({ ok: true });
    expect(bankBalance()).toBe(start);
    useWallet.setState({ balance: 5 });
    expect(store.placeBet({ type: 'win', runnerId: id, stake: 10 })).toEqual({ ok: false, error: 'solde-insuffisant' });
    expect(bankBalance()).toBe(5);
    // Fiche : ouverture / fermeture.
    store.openShop();
    expect(useTurfRoomStore.getState().shopOpen).toBe(true);
    store.toggleShop();
    expect(useTurfRoomStore.getState().shopOpen).toBe(false);
  });
});

describe('Étape 3 — Le Turf : aide dédiée et succès', () => {
  it('fiche d’aide « Le Turf » : règles des trois paris, prélèvement de 15 %, où parier', () => {
    expect(roomHelpId('turf')).toBe('room-turf');
    const fr = buildHelpSteps('room-turf', { lang: 'fr' });
    const frText = fr.map((s) => `${s.title} ${s.body}`).join(' ');
    expect(fr.length).toBeGreaterThanOrEqual(3);
    expect(frText).toMatch(/Gagnant/);
    expect(frText).toMatch(/Placé/);
    expect(frText).toMatch(/Couplé gagnant/);
    expect(frText).toMatch(/désordre/);
    expect(frText).toMatch(/15 %/);
    expect(frText).toMatch(/guichet/i);
    expect(frText).toMatch(/annuler/i);
    const en = buildHelpSteps('room-turf', { lang: 'en' });
    const enText = en.map((s) => `${s.title} ${s.body}`).join(' ');
    expect(enText).toMatch(/Win/);
    expect(enText).toMatch(/Place/);
    expect(enText).toMatch(/Forecast/);
    expect(enText).toMatch(/15%/);
    expect(enText).toMatch(/desk/i);
  });

  it('deux succès Turf dans le catalogue, débloqués par un vrai pari gagnant / couplé gagnant', () => {
    expect(achievementDef('ach-p50-turf-first-win')?.progress).toBeTypeOf('function');
    expect(achievementDef('ach-p50-turf-forecast')?.progress).toBeTypeOf('function');

    // Un pari perdant n'incrémente rien et ne débloque rien.
    const lost: TurfTicketSettlement = {
      ticket: { id: 1, raceId: 'r', type: 'win', runnerIds: [1], stake: 10, odds: 3 },
      share: 0,
      returned: 0,
      won: false,
    };
    recordTurfSettlement([lost]);
    expect(getTurfCounters()).toEqual({ wins: 0, forecastWins: 0 });
    expect(useProfile.getState().profile.achievements['ach-p50-turf-first-win']).toBeUndefined();

    // Pari gagnant simple → premier succès.
    const wonWin: TurfTicketSettlement = {
      ticket: { id: 2, raceId: 'r', type: 'win', runnerIds: [1], stake: 10, odds: 3 },
      share: 1,
      returned: 30,
      won: true,
    };
    recordTurfSettlement([wonWin]);
    expect(getTurfCounters().wins).toBe(1);
    expect(useProfile.getState().profile.achievements['ach-p50-turf-first-win']).toBeDefined();
    expect(useProfile.getState().profile.achievements['ach-p50-turf-forecast']).toBeUndefined();

    // Couplé gagnant → second succès + toast.
    const wonForecast: TurfTicketSettlement = {
      ticket: { id: 3, raceId: 'r', type: 'forecast', runnerIds: [1, 4], stake: 10, odds: 24 },
      share: 1,
      returned: 240,
      won: true,
    };
    recordTurfSettlement([wonForecast]);
    expect(getTurfCounters()).toEqual({ wins: 2, forecastWins: 1 });
    expect(useProfile.getState().profile.achievements['ach-p50-turf-forecast']).toBeDefined();
    expect(useProfile.getState().toasts.some((t) => t.kind === 'achievement' && t.text.includes('Couplé gagnant'))).toBe(true);
  });

  it('un règlement complet du cycle (couplé sur les 2 premiers) débloque les deux succès', () => {
    const cycle = new TurfRoomCycle(TURF_ROOM_SEED);
    const result = knownResult(cycle);
    const wallet = memoryWallet(1000);
    const winBet = turfBetOnCycle(cycle, { type: 'win', runnerId: result.order[0]!, stake: 20 }, wallet);
    const pairBet = turfBetOnCycle(
      cycle,
      { type: 'forecast', runnerIds: [result.order[0]!, result.order[1]!], stake: 20 },
      wallet,
    );
    expect(winBet.ok && pairBet.ok).toBe(true);
    advance(cycle, TURF_BETTING_SECONDS + 22.2);
    expect(cycle.phase).toBe('result');
    const settled = turfSettleCycle(cycle, wallet)!;
    expect(settled.settlements.every((s) => s.won)).toBe(true);
    recordTurfSettlement(settled.settlements);
    const profile = useProfile.getState().profile;
    expect(profile.achievements['ach-p50-turf-first-win']).toBeDefined();
    expect(profile.achievements['ach-p50-turf-forecast']).toBeDefined();
  });
});
