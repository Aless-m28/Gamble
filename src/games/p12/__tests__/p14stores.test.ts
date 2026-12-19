import { describe, expect, it } from "vitest";
import { ASTRAL_WHEEL_SECTORS } from "../astralBonus";
import {
  ASTRAL_BONUS_STORAGE_KEY, ASTRAL_CARD_CHANCE, ASTRAL_CASCADE_STORAGE_KEY, defaultAstralBonus, defaultAstralCascade,
  sanitizeAstralBonus, sanitizeAstralCascade, useAstralBonus, useAstralCascade,
} from "../astralStore";
import { useWallet } from "../../../economy/walletStore";
import { useGameStore } from "../../../game/store";
import { useProfile } from "../../../progression/profileStore";

const fixedRng = (v: number) => () => v;

describe('Phase 14 — stores des jeux astraux (portefeuille unifié, journaux, ouverture 3D)', () => {
  it('assainissement des journaux persistés', () => {
    expect(sanitizeAstralCascade(null)).toEqual(defaultAstralCascade());
    expect(sanitizeAstralBonus(null)).toEqual(defaultAstralBonus());
    const c = sanitizeAstralCascade({
      log: [{ id: 'a', bet: 25, win: 100, cascades: 2, maxMultiplier: 2, detail: 'ok', at: 5, demo: true, jackpot: false }, null],
      plays: 3, bestCascade: 20, jackpots: 1,
    });
    expect(c.log).toHaveLength(1);
    expect(c.log[0]!.cascades).toBe(2);
    expect(c.bestCascade).toBe(8);
    expect(c.plays).toBe(3);
    const b = sanitizeAstralBonus({
      log: [{ id: 'b', level: 'or', bet: 100, win: 300, sectorIndex: 99, sectorKind: 'mult3', label: 'Multi ×3', free: false, freeSpin: false, jackpot: false, detail: 'ok', at: 1, demo: false }],
      plays: 2, bestWin: 300, jackpots: 0, freeSpin: true,
    });
    expect(b.log[0]!.sectorIndex).toBe(11);
    expect(b.freeSpin).toBe(true);
    expect(b.log[0]!.level).toBe('or');
  });

  it('Cascade Astrale 243 : mise débitée, gain crédité au portefeuille unifié, journal et historique dédiés', () => {
    const wallet = useWallet.getState();
    wallet.resetWallet();
    useAstralCascade.getState().reset();
    const start = useWallet.getState().balance;
    const historyBefore = useProfile.getState().profile.history.length;
    const ledgerBefore = useWallet.getState().ledger.length;
    const playsBefore = useAstralCascade.getState().plays;
    // rng = 0 : 8 cascades gagnantes → gain garanti.
    const res = useAstralCascade.getState().play(25, fixedRng(0));
    expect(res.ok).toBe(true);
    expect(res.cascades).toBe(8);
    expect(res.win).toBeGreaterThan(0);
    expect(res.jackpot).toBe(true);
    expect(useAstralCascade.getState().plays).toBe(playsBefore + 1);
    expect(useAstralCascade.getState().bestCascade).toBe(8);
    expect(useAstralCascade.getState().jackpots).toBe(1);
    expect(useAstralCascade.getState().log.at(-1)?.detail).toContain('Cascade Astrale 243');
    // Portefeuille : solde = départ − mise + gain (+ éventuelles récompenses de succès), historique (ledger) dédié.
    expect(useWallet.getState().balance).toBeGreaterThanOrEqual(start - 25 + res.win);
    const ledger = useWallet.getState().ledger;
    expect(ledger.length).toBeGreaterThan(ledgerBefore);
    expect(ledger.some((e) => e.label === 'Cascade Astrale 243 · mise' && e.amount === -25)).toBe(true);
    expect(ledger.some((e) => e.label === 'Cascade Astrale 243 · gain' && e.amount === res.win)).toBe(true);
    // Historique de progression : jeu dédié enregistré.
    const hist = useProfile.getState().profile.history;
    expect(hist.length).toBe(historyBefore + 1);
    expect(hist[0]!.game).toBe('astral-cascade');
    expect(hist[0]!.label).toBe('Cascade Astrale 243');
    expect(useProfile.getState().profile.stats.games['astral-cascade']?.played).toBeGreaterThanOrEqual(1);
    expect(ASTRAL_CARD_CHANCE).toBeGreaterThan(0);
    expect(ASTRAL_CARD_CHANCE).toBeLessThan(1);
    expect(ASTRAL_CASCADE_STORAGE_KEY).toContain('astral-cascade');
  });

  it('Cascade Astrale 243 : solde insuffisant refusé sans débit ni journal', () => {
    useWallet.setState({ balance: 5 });
    const logBefore = useAstralCascade.getState().log.length;
    const res = useAstralCascade.getState().play(25, fixedRng(0));
    expect(res.ok).toBe(false);
    expect(res.error).toContain('Solde insuffisant');
    expect(useWallet.getState().balance).toBe(5);
    expect(useAstralCascade.getState().log.length).toBe(logBefore);
    useWallet.getState().resetWallet();
  });

  it('Tour de bonus Astral : 3 niveaux, relance gratuite sans débit, gain crédité et journal dédié', () => {
    const wallet = useWallet.getState();
    wallet.resetWallet();
    useAstralBonus.getState().reset();
    const start = useWallet.getState().balance;
    const historyBefore = useProfile.getState().profile.history.length;
    const gainIdx = ASTRAL_WHEEL_SECTORS.findIndex((s) => s.kind === 'gain');
    const reIdx = ASTRAL_WHEEL_SECTORS.findIndex((s) => s.kind === 'respin');
    const jpIdx = ASTRAL_WHEEL_SECTORS.findIndex((s) => s.kind === 'jackpot');
    const at = (i: number) => fixedRng((i + 0.5) / 12);
    // Tour argent sur un petit gain : -50 + 75.
    const g = useAstralBonus.getState().play('argent', at(gainIdx));
    expect(g.ok).toBe(true);
    expect(g.win).toBe(75);
    expect(g.freeSpin).toBe(false);
    expect(useWallet.getState().balance).toBeGreaterThanOrEqual(start - 50 + 75);
    expect(useWallet.getState().ledger.some((e) => e.label === 'Tour de bonus Astral · mise' && e.amount === -50)).toBe(true);
    expect(useWallet.getState().ledger.some((e) => e.label === 'Tour de bonus Astral · gain' && e.amount === 75)).toBe(true);
    // Relance gratuite : le tour suivant ne débite rien.
    const r = useAstralBonus.getState().play('or', at(reIdx));
    expect(r.ok).toBe(true);
    expect(r.freeSpin).toBe(true);
    expect(useAstralBonus.getState().freeSpin).toBe(true);
    const balAfterRespin = useWallet.getState().balance;
    const free = useAstralBonus.getState().play('or', at(gainIdx));
    expect(free.free).toBe(true);
    expect(free.win).toBe(150); // 100 × 1,5
    expect(useWallet.getState().balance).toBeGreaterThanOrEqual(balAfterRespin + 150);
    expect(useAstralBonus.getState().freeSpin).toBe(false);
    // Jackpot : carte d'album offerte et gagnant crédité.
    const jp = useAstralBonus.getState().play('argent', at(jpIdx));
    expect(jp.jackpot).toBe(true);
    expect(jp.win).toBe(1000);
    expect(jp.cardId).toBeTruthy();
    expect(useAstralBonus.getState().jackpots).toBe(1);
    const hist = useProfile.getState().profile.history;
    expect(hist.length).toBe(historyBefore + 4);
    expect(hist[0]!.game).toBe('astral-bonus');
    expect(hist[0]!.label).toBe('Tour de bonus Astral');
    expect(useProfile.getState().profile.stats.games['astral-bonus']?.played).toBeGreaterThanOrEqual(3);
    expect(useAstralBonus.getState().log.at(-1)?.label).toContain('Jackpot');
    expect(ASTRAL_BONUS_STORAGE_KEY).toContain('astral-bonus');
    useWallet.getState().resetWallet();
  });

  it('Tour de bonus Astral : solde insuffisant refusé, relance gratuite honorée même à 0 RC', () => {
    useAstralBonus.getState().reset();
    useWallet.setState({ balance: 10 });
    const ko = useAstralBonus.getState().play('bronze', fixedRng(0));
    expect(ko.ok).toBe(false);
    expect(ko.error).toContain('Solde insuffisant');
    expect(useWallet.getState().balance).toBe(10);
    // Avec une relance gratuite, aucun débit n'est requis.
    useAstralBonus.setState({ freeSpin: true });
    const res = useAstralBonus.getState().play('or', fixedRng(0.5));
    expect(res.ok).toBe(true);
    expect(res.free).toBe(true);
    useWallet.getState().resetWallet();
    useAstralBonus.getState().reset();
  });

  it('le store ouvre et ferme les jeux astraux par-dessus la salle (machine et roue 3D)', () => {
    const store = useGameStore.getState();
    store.openAstral('astral-cascade');
    expect(useGameStore.getState().astral).toBe('astral-cascade');
    expect(useGameStore.getState().paused).toBe(true);
    expect(useGameStore.getState().p12).toBeNull();
    useGameStore.getState().openAstral('astral-bonus');
    expect(useGameStore.getState().astral).toBe('astral-bonus');
    // Ouvrir le hub p12 referme le jeu astral.
    useGameStore.getState().openP12('war', 'table-taverne-war');
    expect(useGameStore.getState().astral).toBeNull();
    useGameStore.getState().openAstral('astral-cascade');
    useGameStore.getState().closeAstral();
    expect(useGameStore.getState().astral).toBeNull();
    expect(useGameStore.getState().paused).toBe(false);
    // Quitter vers le menu referme aussi.
    useGameStore.getState().openAstral('astral-bonus');
    useGameStore.getState().goToMenu();
    expect(useGameStore.getState().astral).toBeNull();
  });
});
