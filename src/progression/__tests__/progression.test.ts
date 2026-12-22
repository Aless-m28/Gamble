import { describe, expect, it, beforeEach } from 'vitest';
import {
  ACHIEVEMENTS, DAILY_MISSIONS, SHOP_ITEMS, WEEKLY_MISSIONS, dailyRewardForStreak, dayKey, defaultEquipped, isNextDay,
  leaderboardValueLabel, levelFromXp, levelProgress, localLeaderboard, shopItem, titleLabel, weekKey, xpForGame, xpForLevel,
  colorValue, frameValue, tableFelt, titlesUnlockedBy,
} from '../catalog';
import {
  applyGame, buyItem, claimDaily, claimMission, claimSafetyNet, dailyState, defaultProfile, equipItem, missionClaimed,
  missionProgress, sanitizeProfile, safetyNetState,
} from '../engine';
import { useWallet } from '../../economy/walletStore';
import { useProfile, totalLevel, totalXp, PROFILE_STORAGE_KEY, loadProfile } from '../profileStore';
import { defaultWallet, sanitizeWallet, type StorageLike } from '../../economy/walletPersistence';
import { missionDef } from '../catalog';

const T0 = new Date(2026, 11, 16, 12, 0, 0).getTime(); // mercredi 16 déc. 2026
const day = (n: number) => new Date(2026, 11, 16 + n, 12, 0, 0).getTime();

describe('Phase 6 : catalogue', () => {
  it('courbe de niveaux raisonnable', () => {
    expect(xpForLevel(1)).toBe(0);
    expect(xpForLevel(2)).toBe(100);
    expect(xpForLevel(5)).toBe(1000);
    expect(xpForLevel(10)).toBe(4500);
    expect(levelFromXp(0)).toBe(1);
    expect(levelFromXp(99)).toBe(1);
    expect(levelFromXp(100)).toBe(2);
    expect(levelFromXp(4500)).toBe(10);
    const p = levelProgress(150);
    expect(p.level).toBe(2);
    expect(p.into).toBe(50);
    expect(p.ratio).toBeGreaterThan(0);
    expect(xpForGame(10, -10)).toBeGreaterThanOrEqual(12);
    expect(xpForGame(100, 500)).toBeGreaterThan(xpForGame(10, -10));
    expect(xpForGame(100000, 1000000)).toBeLessThanOrEqual(88);
  });

  it('au moins 20 succès variés, 10 missions quotidiennes et 7 hebdomadaires', () => {
    expect(ACHIEVEMENTS.length).toBeGreaterThanOrEqual(20);
    expect(DAILY_MISSIONS.length).toBe(10);
    expect(WEEKLY_MISSIONS.length).toBe(7);
    expect(new Set(ACHIEVEMENTS.map((a) => a.id)).size).toBe(ACHIEVEMENTS.length);
    const ids = ACHIEVEMENTS.map((a) => a.id);
    for (const must of ['ach-first-game', 'ach-win-1000', 'ach-jackpot', 'ach-games-10', 'ach-level-10', 'ach-poker-win', 'ach-roulette-lucky']) {
      expect(ids).toContain(must);
    }
  });

  it('boutique : 7 catégories cosmétiques, aucun objet de jeu', () => {
    const cats = new Set(SHOP_ITEMS.map((i) => i.category));
    expect(cats).toEqual(new Set(['avatar', 'color', 'frame', 'title', 'emote', 'victory', 'table']));
    expect(SHOP_ITEMS.every((i) => i.price >= 0 && Number.isInteger(i.price))).toBe(true);
    expect(new Set(SHOP_ITEMS.map((i) => i.id)).size).toBe(SHOP_ITEMS.length);
    expect(titleLabel('title-new')).toBe('Nouveau venu');
    expect(colorValue('#ef5a6f')).toBe('#ef5a6f');
    expect(colorValue('color-ruby')).toBe('#ef5a6f');
    expect(frameValue('frame-royal')).toBe('royal');
    expect(tableFelt('bordeaux')).not.toBe(tableFelt('classic'));
  });

  it('dates, séries et récompenses quotidiennes', () => {
    expect(dayKey(T0)).toBe('2026-12-16');
    expect(weekKey(T0)).toBe('2026-12-14');
    expect(isNextDay('2026-12-31', '2027-01-01')).toBe(true);
    expect(isNextDay('2026-12-16', '2026-12-18')).toBe(false);
    expect(dailyRewardForStreak(1).rc).toBe(100);
    expect(dailyRewardForStreak(7).rc).toBe(1000);
    expect(dailyRewardForStreak(8).day).toBe(1);
  });
});

describe('Phase 6 : moteur de progression', () => {
  it('vaincre et perdre met à jour stats, XP, série, succès et historique', () => {
    let profile = defaultProfile('Joueur', T0);
    const r1 = applyGame(profile, { game: 'roulette', bet: 100, win: 300, detail: 'Rouge' }, T0);
    profile = r1.profile;
    expect(r1.won).toBe(true);
    expect(r1.net).toBe(200);
    expect(profile.stats.played).toBe(1);
    expect(profile.stats.wins).toBe(1);
    expect(profile.stats.games.roulette?.wins).toBe(1);
    expect(r1.xpGained).toBeGreaterThan(0);
    expect(r1.unlocked.map((a) => a.id)).toEqual(expect.arrayContaining(['ach-first-game', 'ach-first-win']));
    expect(r1.reward).toBeGreaterThanOrEqual(100);
    expect(profile.history[0]?.game).toBe('roulette');
    // Perte
    const r2 = applyGame(profile, { game: 'roulette', bet: 100, win: 0 }, T0 + 1000);
    profile = r2.profile;
    expect(profile.stats.losses).toBe(1);
    expect(profile.stats.streak).toBe(0);
    // Gros gain + jackpot
    const r3 = applyGame(profile, { game: 'slots', label: 'classic-slots', bet: 50, win: 1500, jackpot: true }, T0 + 2000);
    profile = r3.profile;
    expect(r3.unlocked.map((a) => a.id)).toEqual(expect.arrayContaining(['ach-win-1000', 'ach-jackpot']));
    expect(profile.stats.jackpots).toBe(1);
    expect(profile.stats.bestWin).toBe(1500);
    // Série de 5
    for (let i = 0; i < 5; i += 1) profile = applyGame(profile, { game: 'blackjack', bet: 10, win: 20 }, T0 + 3000 + i).profile;
    expect(profile.stats.bestStreak).toBeGreaterThanOrEqual(5);
    expect(profile.achievements['ach-streak-5']).toBeDefined();
    expect(profile.achievements['ach-blackjack-win']).toBeDefined();
  });

  it('missions : progression, réclamation unique, remise à zéro quotidienne et hebdomadaire', () => {
    let profile = defaultProfile('Joueur', T0);
    expect(claimMission(profile, 'd-play-3', T0).ok).toBe(false);
    profile = applyGame(profile, { game: 'roulette', bet: 100, win: 250 }, T0).profile;
    profile = applyGame(profile, { game: 'poker', bet: 50, win: 0 }, T0 + 10).profile;
    profile = applyGame(profile, { game: 'slots', bet: 10, win: 20 }, T0 + 20).profile;
    expect(missionProgress(profile, missionDef('d-play-3')!)).toBe(3);
    expect(missionProgress(profile, missionDef('d-win-1')!)).toBe(2);
    expect(missionProgress(profile, missionDef('d-new-game')!)).toBe(3);
    const claim = claimMission(profile, 'd-play-3', T0 + 30);
    expect(claim.ok).toBe(true);
    expect(claim.reward).toBeGreaterThanOrEqual(150);
    profile = claim.profile;
    expect(missionClaimed(profile, missionDef('d-play-3')!)).toBe(true);
    expect(claimMission(profile, 'd-play-3', T0 + 40).ok).toBe(false);
    // Lendemain
    expect(claimMission(profile, 'd-win-1', day(1)).ok).toBe(false);
    // Hebdo : 3 jours différents
    profile = applyGame(profile, { game: 'roulette', bet: 10, win: 0 }, day(1)).profile;
    profile = applyGame(profile, { game: 'roulette', bet: 10, win: 0 }, day(2)).profile;
    profile = applyGame(profile, { game: 'roulette', bet: 10, win: 0 }, day(3)).profile;
    const w = claimMission(profile, 'w-days-3', day(3));
    expect(w.ok).toBe(true);
    expect(claimMission(w.profile, 'w-days-3', day(3)).ok).toBe(false);
  });

  it('récompense quotidienne : série croissante, une seule fois par jour, reset après jour manqué', () => {
    let profile = defaultProfile('Joueur', T0);
    const d1 = claimDaily(profile, T0);
    expect(d1.ok).toBe(true);
    expect(d1.rc).toBe(100);
    expect(d1.streak).toBe(1);
    profile = d1.profile;
    expect(claimDaily(profile, T0 + 5000).ok).toBe(false);
    const d2 = claimDaily(profile, day(1));
    expect(d2.rc).toBe(150);
    expect(d2.streak).toBe(2);
    profile = d2.profile;
    // Jour manqué
    const d4 = claimDaily(profile, day(3));
    expect(d4.streak).toBe(1);
    expect(d4.rc).toBe(100);
    expect(dailyState(d4.profile, day(3)).claimedToday).toBe(true);
    expect(dailyState(d4.profile, day(4)).nextDay).toBe(2);
    profile = d4.profile;
    let last = d4;
    for (let i = 4; i <= 9; i += 1) { last = claimDaily(profile, day(i)); profile = last.profile; }
    expect(last.day).toBe(7);
    expect(last.rc).toBeGreaterThanOrEqual(1000);
  });

  it('filet de sécurité : sous 100 RC uniquement, une fois par jour', () => {
    const rich = defaultProfile('Joueur', T0);
    expect(claimSafetyNet(rich, 500, T0).ok).toBe(false);
    expect(safetyNetState(rich, 500, T0).available).toBe(false);
    const poor = defaultProfile('Joueur', T0);
    expect(safetyNetState(poor, 40, T0).available).toBe(true);
    const ok = claimSafetyNet(poor, 40, T0);
    expect(ok.ok).toBe(true);
    expect(ok.rc).toBe(200);
    expect(claimSafetyNet(ok.profile, 40, T0 + 1).ok).toBe(false);
    expect(claimSafetyNet(ok.profile, 40, day(1)).ok).toBe(true);
  });

  it('boutique : achat, pas de doublon, équipement possédé uniquement, titres par niveau', () => {
    let profile = defaultProfile('Joueur', T0);
    expect(buyItem(profile, 'avatar-dragon', 300).ok).toBe(false);
    expect(buyItem(profile, 'inconnu', 10000).ok).toBe(false);
    const bought = buyItem(profile, 'color-ruby', 1000);
    expect(bought.ok).toBe(true);
    expect(bought.price).toBe(shopItem('color-ruby')!.price);
    profile = bought.profile;
    expect(profile.inventory).toContain('color-ruby');
    expect(buyItem(profile, 'color-ruby', 1000).ok).toBe(false);
    expect(equipItem(profile, 'frame-royal').ok).toBe(false);
    const eq = equipItem(profile, 'color-ruby');
    expect(eq.ok).toBe(true);
    expect(eq.profile.equipped.color).toBe('#ef5a6f');
    // Titre de niveau : niveau 5 avec 1000 XP
    expect(equipItem(profile, 'title-croupier').ok).toBe(false);
    profile = { ...profile, xp: 1000 };
    expect(titlesUnlockedBy(levelFromXp(profile.xp), profile.achievements)).toContain('title-croupier');
    expect(equipItem(profile, 'title-croupier').ok).toBe(true);
    expect(equipItem(profile, 'emote-default').ok).toBe(true);
  });

  it('sanitizeProfile et sanitizeWallet résistent aux données corrompues et migrent les anciens équipements', () => {
    const clean = sanitizeProfile({ name: '<script>', xp: -50, inventory: ['color-ruby', 'pirate'], equipped: { color: 'color-emerald', frame: 'frame-neon', avatar: 'wolf' }, stats: { played: 'x' } }, T0);
    expect(clean.xp).toBe(0);
    expect(clean.inventory).toContain('color-ruby');
    expect(clean.inventory).not.toContain('pirate');
    expect(clean.equipped.color).toBe('#39c98a');
    expect(clean.equipped.frame).toBe('neon');
    expect(clean.equipped.avatar).toBe('wolf');
    expect(sanitizeProfile(null, T0).name).toBe('Joueur');
    const w = sanitizeWallet({ balance: -10, ledger: [{ id: 'a', at: 1, label: 'Bonus', kind: 'reward', amount: 50 }, { bad: true }], syncedBalance: 12000 });
    expect(w.balance).toBe(0);
    expect(w.ledger.length).toBe(1);
    expect(w.syncedBalance).toBe(12000);
    expect(defaultWallet().ledger).toEqual([]);
    expect(defaultEquipped().color).toBe('#e7b64a');
  });

  it('classements locaux : tri décroissant, joueur inclus, filtres par jeu', () => {
    const me = { name: 'Moi', avatar: 'fox', level: 3, title: 'Nouveau venu', balance: 20000, gains: 5000, wins: 20, perGameWins: { roulette: 9, poker: 1 } };
    const fortune = localLeaderboard('fortune', null, me);
    expect(fortune.find((e) => e.me)?.value).toBe(20000);
    expect(fortune[0]?.value).toBeGreaterThanOrEqual(20000);
    expect(fortune.every((e, i) => i === 0 || e.value <= fortune[i - 1]!.value)).toBe(true);
    expect(fortune.length).toBeGreaterThanOrEqual(8);
    const gains = localLeaderboard('gains', null, me);
    expect(gains.every((e, i) => i === 0 || e.value <= gains[i - 1]!.value)).toBe(true);
    const poker = localLeaderboard('wins', 'poker', me);
    expect(poker.find((e) => e.me)?.value).toBe(1);
    expect(poker[0]?.value).toBeGreaterThanOrEqual(1);
    expect(leaderboardValueLabel('fortune', null)).toContain('Fortune');
    expect(leaderboardValueLabel('wins', 'roulette')).toContain('Roulette');
  });
});

describe('Phase 6 : portefeuille unifié et synchro serveur', () => {
  beforeEach(() => {
    useWallet.getState().resetWallet();
  });

  it('première synchro : les gains locaux sont conservés et réclamés une fois, les pertes sont oubliées', () => {
    const w = useWallet.getState();
    w.creditChips(750, 'Bonus test', 'reward');
    expect(useWallet.getState().balance).toBe(10750);
    const first = useWallet.getState().syncWithServer(10000);
    expect(first.claim).toBe(750);
    expect(first.balance).toBe(10750);
    // Nouvelle synchro avec le même solde serveur : pas de nouvelle réclamation
    expect(useWallet.getState().syncWithServer(10000).claim).toBe(0);
    // Le serveur a crédité : la référence s'aligne
    useWallet.getState().confirmClaim(10750);
    expect(useWallet.getState().balance).toBe(10750);
    expect(useWallet.getState().syncedBalance).toBe(10750);
    // Le serveur gagne 500 : le solde suit
    expect(useWallet.getState().syncWithServer(11250).balance).toBe(11250);
    // Gain local hors ligne de 300 puis perte locale de 50 pendant la partie en ligne
    useWallet.getState().creditChips(300, 'Gain local', 'reward');
    expect(useWallet.getState().syncWithServer(11250).claim).toBe(300);
    useWallet.getState().confirmClaim(11550);
    // Solde local inférieur au serveur (pertes hors ligne) : le serveur le plus récent gagne
    const w2 = useWallet.getState();
    w2.spendChips(200, 'Achat test');
    expect(useWallet.getState().balance).toBe(11350);
    expect(useWallet.getState().syncWithServer(11400).balance).toBe(11400);
    expect(useWallet.getState().syncWithServer(11400).claim).toBe(0);
  });

  it('solde serveur autoritaire en ligne : achats et gains suivent exactement le serveur', () => {
    // Connexion initiale : 10 000 partout
    useWallet.getState().syncWithServer(10000);
    expect(useWallet.getState().balance).toBe(10000);
    // Le serveur gagne 80 : le solde suit à la hausse
    useWallet.getState().syncWithServer(10080);
    expect(useWallet.getState().balance).toBe(10080);
    // Le serveur perd 30 puis 20 : le solde suit à la baisse (pas de solde fantôme)
    useWallet.getState().syncWithServer(10050);
    expect(useWallet.getState().balance).toBe(10050);
    useWallet.getState().syncWithServer(10030);
    expect(useWallet.getState().balance).toBe(10030);
    // Achat en ligne : le serveur débite 500, le portefeuille local suit
    useWallet.getState().applyServerBalance(9530);
    expect(useWallet.getState().balance).toBe(9530);
    expect(useWallet.getState().pendingOffline).toBe(0);
    // Les gains hors ligne en attente restent conservés
    useWallet.getState().creditChips(200, 'Gain hors ligne', 'reward');
    const sync = useWallet.getState().syncWithServer(9530);
    expect(sync.claim).toBe(200);
    expect(useWallet.getState().balance).toBe(9730);
    useWallet.getState().applyServerBalance(9730);
    expect(useWallet.getState().balance).toBe(9730);
    expect(useWallet.getState().pendingOffline).toBe(0);
  });

  it('compte relié : le solde serveur remplace le solde local sans report hors ligne', () => {
    useWallet.getState().creditChips(5000, 'Gains solo', 'bonus');
    expect(useWallet.getState().balance).toBe(15000);
    useWallet.getState().adoptServerBalance(54321);
    expect(useWallet.getState().balance).toBe(54321);
    expect(useWallet.getState().pendingOffline).toBe(0);
    expect(useWallet.getState().syncedBalance).toBe(54321);
    // Un autre appareil avec un portefeuille local neuf adopte exactement le solde du compte.
    useWallet.getState().resetWallet();
    useWallet.getState().adoptServerBalance(200);
    expect(useWallet.getState().balance).toBe(200);
    expect(useWallet.getState().pendingOffline).toBe(0);
  });

  it('spendChips refuse si le solde est insuffisant', () => {
    expect(useWallet.getState().spendChips(999999, 'Trop cher')).toBe(false);
    expect(useWallet.getState().balance).toBe(10000);
  });
});

describe('Phase 6 : store de profil local (solo)', () => {
  beforeEach(() => {
    useWallet.getState().resetWallet();
    useProfile.getState().resetProfile();
  });

  it('récompense quotidienne : créditée, persistée, pas deux fois', () => {
    const st = useProfile.getState();
    const before = useWallet.getState().balance;
    const res = st.claimDaily();
    expect(res.ok).toBe(true);
    expect(res.rc).toBe(100);
    expect(useWallet.getState().balance).toBe(before + 100);
    expect(useWallet.getState().ledger[0]?.kind).toBe('reward');
    expect(useProfile.getState().claimDaily().ok).toBe(false);
    expect(useProfile.getState().toasts.length).toBeGreaterThan(0);
    // Persistance (stockage mémoire)
    const memory: Record<string, string> = {};
    const storage: StorageLike = { getItem: (k) => memory[k] ?? null, setItem: (k, v) => { memory[k] = v; } };
    expect(loadProfile(storage).name).toBe('Joueur');
  });

  it('achat local : débit réel, objet équipé, inventaire conservé', () => {
    useWallet.getState().creditChips(1000, 'Test', 'bonus');
    const before = useWallet.getState().balance;
    const res = useProfile.getState().buyLocal('frame-gold');
    expect(res.ok).toBe(true);
    expect(res.price).toBe(600);
    expect(useWallet.getState().balance).toBe(before - 600);
    expect(useProfile.getState().profile.inventory).toContain('frame-gold');
    expect(useProfile.getState().profile.equipped.frame).toBe('gold');
    expect(useProfile.getState().buyLocal('frame-gold').ok).toBe(false);
    expect(useProfile.getState().equipLocal('frame-royal').ok).toBe(false);
    expect(useProfile.getState().equipLocal('frame-classic').ok).toBe(true);
    expect(useProfile.getState().profile.equipped.frame).toBe('classic');
  });

  it('une partie réglée dans le portefeuille alimente automatiquement la progression', () => {
    const beforeXp = useProfile.getState().profile.xp;
    useWallet.getState().settleTableRound({ game: 'roulette', tableId: 't1', tableName: 'Roulette', detail: 'Rouge 17', staked: 50, returned: 100 });
    const p = useProfile.getState().profile;
    expect(p.stats.played).toBe(1);
    expect(p.stats.wins).toBe(1);
    expect(p.xp).toBeGreaterThan(beforeXp);
    expect(p.history[0]?.game).toBe('roulette');
    expect(p.history[0]?.source).toBe('solo');
    expect(useProfile.getState().profile.achievements['ach-first-game']).toBeDefined();
  });

  it('XP totale = XP locale + XP serveur ; profils stockés séparément', () => {
    const p = useProfile.getState().profile;
    expect(totalXp(p, null)).toBe(p.xp);
    expect(totalXp(p, { xp: 1000, achievements: [], receivedAt: 0 })).toBe(p.xp + 1000);
    expect(totalLevel(p, { xp: 1000, achievements: [], receivedAt: 0 })).toBeGreaterThanOrEqual(5);
    expect(PROFILE_STORAGE_KEY).toContain('profile');
  });

  it('hydratation du miroir serveur : ajoute XP, inventaire, succès et équipement sans jamais rien retirer', () => {
    const before = useProfile.getState().profile;
    const targetXp = before.xp + 300;
    useProfile.getState().syncAccountIdentity({ pseudo: 'Alessio', avatar: 'fox' });
    useProfile.getState().hydrateAccountMirror({
      xp: targetXp,
      inventory: ['frame-gold', 'color-ruby', 'frame-gold'],
      achievements: ['ach-first-game', 'ach-inconnu'],
      equipped: { frame: 'gold', color: '#ef5a6f', title: 'title-roulette' },
    });
    const p = useProfile.getState().profile;
    expect(p.xp).toBe(targetXp);
    expect(p.inventory).toContain('frame-gold');
    expect(p.inventory).toContain('color-ruby');
    expect(new Set(p.inventory).size).toBe(p.inventory.length);
    expect(p.achievements['ach-first-game']).toBeDefined();
    expect(p.equipped.frame).toBe('gold');
    expect(p.equipped.color).toBe('#ef5a6f');
    expect(p.equipped.title).toBe('title-roulette');
    // Un second passage avec un miroir plus pauvre ne retire ni XP, ni objet, ni succès.
    useProfile.getState().hydrateAccountMirror({ xp: 0, inventory: [], achievements: [], equipped: { frame: 'classic' } });
    const p2 = useProfile.getState().profile;
    expect(p2.xp).toBe(targetXp);
    expect(p2.inventory).toContain('frame-gold');
    expect(p2.achievements['ach-first-game']).toBeDefined();
    expect(p2.equipped.frame).toBe('classic');
  });
});
