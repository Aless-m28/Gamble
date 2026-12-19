import { create } from 'zustand';
import { audio } from '../../audio';
import { browserStorage, type StorageLike } from '../../economy/walletPersistence';
import { useWallet } from '../../economy/walletStore';
import { useProfile, totalXp } from '../../progression/profileStore';
import { useBonusStore } from '../bonus/bonusStore';
import { currentSeason, SEASON_1, type SeasonDef } from './season';
import {
  buyPremium, boostedPassXp, claimTier, defaultPass, passProgress, sanitizePass, type PassPersisted, type PassReward,
} from './battlePass';
import {
  EVENT_QUEST_STEPS, canClaimJackpotBonus, canClaimQuestStep, dayKeyLocal, defaultQuestCounters, questStepDef,
  type QuestCounters, xpMultiplier,
} from './liveEvents';
import {
  buyMetaItem, effectivePrice, metaShopItem, ownsMetaItem, type MetaShopItem,
} from './shop';
import {
  addCard, albumCard, claimCompletion, craftCard, drawCard, drawCardOfRarity, sanitizeAlbum, defaultAlbum,
  type AlbumPersisted, type CardRarity, type CardSource,
} from './album';
import { accountLevel, accountXp, defaultShowcase, sanitizeShowcase, type ShowcasePersisted } from './profile';

export const META_STORAGE_KEY = 'royale-casino:v2:meta';

export interface MetaPersisted {
  seasonId: string;
  pass: PassPersisted;
  ownedItems: string[];
  showcase: ShowcasePersisted;
  album: AlbumPersisted;
  quest: { counters: QuestCounters; claimed: string[] };
  lastJackpotDay: string | null;
  bonusSeen: { vp: boolean; bingo: boolean; tournament: boolean; chests: number; wheelDay: string | null };
  gamesSeen: number;
  cardsSourceTotal: number;
  lastToastCard: string | null;
}

function defaultMeta(now: number = Date.now()): MetaPersisted {
  return {
    seasonId: currentSeason(now).id,
    pass: defaultPass(currentSeason(now)),
    ownedItems: [],
    showcase: defaultShowcase(),
    album: defaultAlbum(),
    quest: { counters: defaultQuestCounters(), claimed: [] },
    lastJackpotDay: null,
    bonusSeen: { vp: false, bingo: false, tournament: false, chests: 0, wheelDay: null },
    gamesSeen: 0,
    cardsSourceTotal: 0,
    lastToastCard: null,
  };
}

export function sanitizeMeta(raw: unknown, now: number = Date.now()): MetaPersisted {
  const base = defaultMeta(now);
  if (!raw || typeof raw !== 'object') return base;
  const d = raw as Record<string, unknown>;
  const season = currentSeason(now);
  const sameSeason = d.seasonId === season.id;
  const strList = (v: unknown, max = 400): string[] => (Array.isArray(v) ? Array.from(new Set(v.filter((x): x is string => typeof x === 'string'))).slice(0, max) : []);
  const qc = (d.quest && typeof d.quest === 'object' ? d.quest : {}) as Record<string, unknown>;
  const qRaw = (qc.counters && typeof qc.counters === 'object' ? qc.counters : {}) as Record<string, unknown>;
  const num = (v: unknown): number => Math.max(0, Math.min(999999, Math.floor(Number(v) || 0)));
  const counters: QuestCounters = {
    ...defaultQuestCounters(),
    games: num(qRaw.games), wins: num(qRaw.wins), slotSpins: num(qRaw.slotSpins), bonusPlays: num(qRaw.bonusPlays), chests: num(qRaw.chests),
    seenGames: num(qRaw.seenGames), seenWins: num(qRaw.seenWins), seenSlots: num(qRaw.seenSlots), seenChests: num(qRaw.seenChests), seenBonus: num(qRaw.seenBonus),
  };
  const bs = (d.bonusSeen && typeof d.bonusSeen === 'object' ? d.bonusSeen : {}) as Record<string, unknown>;
  const shopOwned = strList(d.ownedItems, 200).filter((id) => !!metaShopItem(id));
  const passOwned = strList(d.ownedItems, 400).filter((id) => !!metaShopItem(id));
  return {
    seasonId: season.id,
    pass: sameSeason ? sanitizePass(d.pass, season) : defaultPass(season),
    ownedItems: Array.from(new Set([...shopOwned, ...passOwned])),
    showcase: sanitizeShowcase(d.showcase),
    album: sanitizeAlbum(d.album),
    quest: sameSeason ? { counters, claimed: strList(qc.claimed, 20).filter((id) => EVENT_QUEST_STEPS.some((s) => s.id === id)) } : { counters: { ...defaultQuestCounters(), seenGames: counters.seenGames, seenWins: counters.seenWins, seenSlots: counters.seenSlots, seenChests: counters.seenChests, seenBonus: counters.seenBonus }, claimed: [] },
    lastJackpotDay: typeof d.lastJackpotDay === 'string' ? d.lastJackpotDay : null,
    bonusSeen: {
      vp: bs.vp === true, bingo: bs.bingo === true, tournament: bs.tournament === true,
      chests: num(bs.chests), wheelDay: typeof bs.wheelDay === 'string' ? bs.wheelDay : null,
    },
    gamesSeen: num(d.gamesSeen),
    cardsSourceTotal: num(d.cardsSourceTotal),
    lastToastCard: typeof d.lastToastCard === 'string' ? d.lastToastCard : null,
  };
}

export function loadMeta(storage: StorageLike | null, now: number = Date.now()): MetaPersisted {
  if (!storage) return defaultMeta(now);
  try {
    const raw = storage.getItem(META_STORAGE_KEY);
    if (!raw) return defaultMeta(now);
    return sanitizeMeta(JSON.parse(raw) as unknown, now);
  } catch {
    return defaultMeta(now);
  }
}

export function saveMeta(storage: StorageLike | null, data: MetaPersisted): void {
  if (!storage) return;
  try {
    storage.setItem(META_STORAGE_KEY, JSON.stringify(data));
  } catch {
    // stockage plein : l'état reste en mémoire
  }
}

export interface MetaToast { id: number; kind: 'card' | 'pass' | 'event' | 'shop' | 'album'; icon: string; text: string }

export interface MetaState extends MetaPersisted {
  toasts: MetaToast[];
  season: () => SeasonDef;
  passXpMultiplier: () => { multiplier: number; labels: string[] };
  /** Synchronise les compteurs d'activité et l'XP de pass depuis le profil. */
  syncProgress: () => void;
  claimPassReward: (tier: number, track: 'free' | 'premium') => { ok: boolean; error?: string; reward?: PassReward };
  buyPremiumPass: () => { ok: boolean; error?: string; price?: number };
  claimQuestStep: (stepId: string) => { ok: boolean; error?: string };
  claimJackpotBonus: () => { ok: boolean; error?: string; rc?: number };
  buyShopItem: (itemId: string) => { ok: boolean; error?: string; price?: number };
  equipMeta: (itemId: string) => { ok: boolean; error?: string };
  setBio: (bio: string) => void;
  openCard: (source: CardSource, minRarity?: CardRarity) => { cardId: string | null; isNew: boolean; fragments: number };
  claimAlbumCompletion: (key: string) => { ok: boolean; error?: string; rc?: number };
  craftCommon: (cardId: string) => { ok: boolean; error?: string };
  clearNotice: () => void;
  dismissToast: (id: number) => void;
}

let toastSeq = 0;
const storage = browserStorage();

function rewardText(r: PassReward): string {
  if (r.kind === 'rc') return `+${r.amount} RC`;
  if (r.kind === 'fragment') return `+${r.amount} fragments`;
  return r.label;
}

export const useMeta = create<MetaState>((set, get) => {
  const persist = (patch: Partial<MetaPersisted>) => {
    const s = get();
    const next: MetaPersisted = {
      seasonId: s.seasonId, pass: s.pass, ownedItems: s.ownedItems, showcase: s.showcase, album: s.album,
      quest: s.quest, lastJackpotDay: s.lastJackpotDay, bonusSeen: s.bonusSeen, gamesSeen: s.gamesSeen,
      cardsSourceTotal: s.cardsSourceTotal, lastToastCard: s.lastToastCard, ...patch,
    };
    saveMeta(storage, next);
    set(patch as Partial<MetaState>);
  };

  const pushToast = (toast: Omit<MetaToast, 'id'>) => {
    const id = ++toastSeq;
    set((s) => ({ toasts: [...s.toasts.slice(-3), { ...toast, id }] }));
    audio.notify(toast.kind === 'card' ? 'achievement' : toast.kind === 'pass' ? 'level' : 'reward');
  };

  const addOwned = (patch: Partial<MetaPersisted>, ids: string[]): Partial<MetaPersisted> => ({ ...patch, ownedItems: Array.from(new Set([...get().ownedItems, ...ids])) });

  /** Ajoute une carte à l'album et met à jour le persistant ; renvoie le résultat. */
  const grantCard = (source: CardSource, minRarity?: CardRarity): { patch: Partial<MetaPersisted>; cardId: string; isNew: boolean; fragments: number } => {
    const s = get();
    const rng = Math.random;
    const card = minRarity ? drawCardOfRarity(rng, minRarity, source) : drawCard(rng, source);
    const res = addCard(s.album, card.id);
    const patch: Partial<MetaPersisted> = {
      album: res.album,
      cardsSourceTotal: s.cardsSourceTotal + (res.isNew ? 1 : 0),
    };
    pushToast({
      kind: 'card', icon: card.emoji,
      text: res.isNew ? `Nouvelle carte : ${card.name} (${card.rarity})` : `Doublon : ${card.name} → +${res.fragments} fragments`,
    });
    return { patch, cardId: card.id, isNew: res.isNew, fragments: res.fragments };
  };

  const grantReward = (reward: PassReward, patch: Partial<MetaPersisted>): { patch: Partial<MetaPersisted>; rc: number } => {
    let rc = 0;
    if (reward.kind === 'rc') {
      rc = reward.amount;
      useWallet.getState().creditChips(reward.amount, `Battle pass : ${reward.label}`, 'reward');
    } else if (reward.kind === 'item') {
      patch = addOwned(patch, [reward.value]);
    } else if (reward.kind === 'fragment') {
      patch = { ...patch, album: { ...(patch.album ?? get().album), fragments: get().album.fragments + reward.amount } };
    } else if (reward.kind === 'card') {
      const min: CardRarity = reward.value === 'epic' ? 'epic' : 'rare';
      const g = grantCard('pass', min);
      patch = { ...patch, ...g.patch };
    }
    return { patch, rc };
  };

  const initial = loadMeta(storage);

  return {
    ...initial,
    toasts: [],

    season: () => currentSeason(),
    passXpMultiplier: () => xpMultiplier(),

    syncProgress: () => {
      const now = Date.now();
      const s = get();
      const season = currentSeason(now);
      const prof = useProfile.getState();
      const p = prof.profile;
      let patch: Partial<MetaPersisted> = {};
      let passXpGain = 0;

      // 1) XP de pass : chaque XP de profil gagnée (slots, tables, bonus, missions, succès) est convertie.
      const curProfileXp = totalXp(p, prof.server);
      const storedProfileXp = useMetaProfileXp.last;
      const deltaXp = Math.max(0, curProfileXp - storedProfileXp);
      useMetaProfileXp.last = curProfileXp;
      if (deltaXp > 0) {
        const mult = xpMultiplier(now).multiplier;
        passXpGain += boostedPassXp(deltaXp, mult);
      }

      // 2) Compteurs de quête : parties / victoires / tours de slots depuis les stats du profil.
      const played = p.stats.played;
      const wins = p.stats.wins;
      const slots = p.stats.games.slots?.played ?? 0;
      const c = s.quest.counters;
      let counters: QuestCounters = { ...c };
      let changed = false;
      const bump = (key: 'games' | 'wins' | 'slotSpins', seenKey: 'seenGames' | 'seenWins' | 'seenSlots', cur: number) => {
        const prev = counters[seenKey] ?? 0;
        const delta = cur > prev ? cur - prev : 0;
        if (delta > 0 || cur !== prev) {
          counters = { ...counters, [key]: (counters[key] ?? 0) + delta, [seenKey]: cur };
          changed = true;
        }
      };
      bump('games', 'seenGames', played);
      bump('wins', 'seenWins', wins);
      bump('slotSpins', 'seenSlots', slots);
      if (changed) patch = { ...patch, quest: { ...s.quest, counters } };

      // 3) Activités bonus : parties terminées, coffres ouverts, roue tournée.
      const b = useBonusStore.getState();
      const bs = { ...s.bonusSeen };
      let bonusDelta = 0;
      const bonusPlaysTotal = (b.bonusPlays ?? 0);
      const prevBonus = counters.seenBonus ?? 0;
      if (bonusPlaysTotal > prevBonus) {
        bonusDelta += bonusPlaysTotal - prevBonus;
        counters = { ...counters, bonusPlays: (counters.bonusPlays ?? 0) + (bonusPlaysTotal - prevBonus), seenBonus: bonusPlaysTotal };
        patch = { ...patch, quest: { ...(patch.quest ?? s.quest), counters } };
      }
      bs.vp = b.videoPoker.phase === 'done';
      bs.bingo = b.bingo.phase === 'done';
      bs.tournament = b.tournament.phase === 'done';
      let cards = 0;
      const chestDelta = Math.max(0, b.chestsOpened - bs.chests);
      if (chestDelta > 0) {
        bs.chests = b.chestsOpened;
        counters = { ...counters, chests: (counters.chests ?? 0) + chestDelta, seenChests: (counters.seenChests ?? 0) + chestDelta };
        patch = { ...patch, quest: { ...(patch.quest ?? s.quest), counters } };
        cards += chestDelta; // une carte par coffre ouvert
      }
      if (b.lastWheelDay && b.lastWheelDay !== bs.wheelDay) {
        bs.wheelDay = b.lastWheelDay;
        cards += 1; // une carte par roue quotidienne
      }
      if (bonusDelta > 0) {
        // une carte toutes les 3 activités bonus terminées
        const before = Math.floor((prevBonus + 0) / 3);
        const after = Math.floor(bonusPlaysTotal / 3);
        cards += Math.max(0, after - before);
      }
      if (bs.vp !== s.bonusSeen.vp || bs.bingo !== s.bonusSeen.bingo || bs.tournament !== s.bonusSeen.tournament || bs.chests !== s.bonusSeen.chests || bs.wheelDay !== s.bonusSeen.wheelDay) {
        patch = { ...patch, bonusSeen: bs };
      }

      // 4) Cartes gagnées en jouant : une carte toutes les 4 parties.
      const gamesSeen = s.gamesSeen;
      if (played > gamesSeen) {
        const before = Math.floor(gamesSeen / 4);
        const after = Math.floor(played / 4);
        cards += Math.max(0, after - before);
        patch = { ...patch, gamesSeen: played };
      }
      if (patch.quest && patch.quest.counters !== get().quest.counters) {
        // conserve l'objet quest complet
        patch = { ...patch, quest: { ...get().quest, ...patch.quest, counters: patch.quest.counters } };
      }

      for (let i = 0; i < cards; i++) {
        const g = grantCard('game');
        patch = { ...patch, ...g.patch };
      }

      if (passXpGain > 0) {
        const cap = 30 * 150;
        const cur = (season.id === s.pass.seasonId ? s.pass.xp : 0) + passXpGain;
        patch = { ...patch, pass: { ...(season.id === s.pass.seasonId ? s.pass : defaultPass(season)), xp: Math.min(cap, cur) } };
      }

      if (Object.keys(patch).length > 0) persist(patch);
    },

    claimPassReward: (tier, track) => {
      const s = get();
      const res = claimTier(s.pass, tier, track);
      if (!res.ok || !res.reward) return { ok: false, error: res.error };
      let patch: Partial<MetaPersisted> = { pass: res.pass };
      const applied = grantReward(res.reward, patch);
      patch = applied.patch;
      persist(patch);
      pushToast({ kind: 'pass', icon: '🎫', text: `Palier ${tier} ${track === 'premium' ? 'premium' : 'gratuit'} : ${rewardText(res.reward)}` });
      return { ok: true, reward: res.reward };
    },

    buyPremiumPass: () => {
      const s = get();
      const w = useWallet.getState();
      const res = buyPremium(s.pass, w.balance);
      if (!res.ok) return { ok: false, error: res.error, price: res.price };
      if (!w.spendChips(res.price, 'Battle pass premium — saison 1 (Royal Chips virtuels)')) return { ok: false, error: 'Solde insuffisant.', price: res.price };
      persist({ pass: res.pass });
      pushToast({ kind: 'pass', icon: '🎫', text: `Pass premium activé (${res.price} RC virtuels). Piste premium débloquée !` });
      return { ok: true, price: res.price };
    },

    claimQuestStep: (stepId) => {
      const s = get();
      const check = canClaimQuestStep(stepId, s.quest.counters, s.quest.claimed);
      if (!check.ok) return { ok: false, error: check.error };
      const step = questStepDef(stepId)!;
      let patch: Partial<MetaPersisted> = { quest: { ...s.quest, claimed: [...s.quest.claimed, stepId] } };
      if (step.reward.rc) useWallet.getState().creditChips(step.reward.rc, `Quête d’événement : ${step.label}`, 'reward');
      if (step.reward.fragments) patch = { ...patch, album: { ...get().album, fragments: get().album.fragments + step.reward.fragments } };
      if (step.reward.passXp) {
        const base = get().pass;
        patch = { ...patch, pass: { ...base, xp: Math.min(30 * 150, base.xp + step.reward.passXp) } };
      }
      if (step.reward.card) {
        const g = grantCard('event', step.reward.card);
        patch = { ...patch, ...g.patch };
      }
      persist(patch);
      pushToast({ kind: 'event', icon: '🗺️', text: `Étape terminée : ${step.label}` });
      return { ok: true };
    },

    claimJackpotBonus: () => {
      const s = get();
      const now = Date.now();
      const res = canClaimJackpotBonus({ lastClaimDay: s.lastJackpotDay }, now);
      if (!res.ok) return { ok: false, error: res.error };
      persist({ lastJackpotDay: dayKeyLocal(now) });
      useWallet.getState().creditChips(res.amount, 'Heures du jackpot : bonus quotidien', 'reward');
      pushToast({ kind: 'event', icon: '🔥', text: `Bonus des heures du jackpot : +${res.amount} RC` });
      return { ok: true, rc: res.amount };
    },

    buyShopItem: (itemId) => {
      const s = get();
      const w = useWallet.getState();
      const season = currentSeason();
      const res = buyMetaItem(s.ownedItems, w.balance, itemId, season);
      if (!res.ok) return { ok: false, error: res.error, price: res.price };
      if (res.price > 0 && !w.spendChips(res.price, `Boutique : ${res.item?.name ?? itemId}`)) return { ok: false, error: 'Solde insuffisant.', price: res.price };
      let patch: Partial<MetaPersisted> = addOwned({}, res.owned);
      patch = applyEquipToPatch(get(), patch, itemId);
      persist(patch);
      pushToast({ kind: 'shop', icon: '🛍️', text: `${res.item?.name ?? 'Objet'} acheté et équipé (−${res.price} RC)` });
      return { ok: true, price: res.price };
    },

    equipMeta: (itemId) => {
      const s = get();
      const item = metaShopItem(itemId);
      if (!item) return { ok: false, error: 'Objet introuvable.' };
      if (!ownsMetaItem(s.ownedItems, itemId)) return { ok: false, error: 'Achetez ou gagnez cet objet avant de l’équiper.' };
      const patch = applyEquipToPatch(s, {}, itemId);
      persist(patch);
      return { ok: true };
    },

    setBio: (bio) => {
      persist({ showcase: { ...get().showcase, bio: bio.trim().slice(0, 80) } });
    },

    openCard: (source, minRarity) => {
      const g = grantCard(source, minRarity);
      persist(g.patch);
      return { cardId: g.cardId, isNew: g.isNew, fragments: g.fragments };
    },

    claimAlbumCompletion: (key) => {
      const s = get();
      const res = claimCompletion(s.album, key);
      if (!res.ok || !res.reward) return { ok: false, error: res.error };
      let patch: Partial<MetaPersisted> = { album: res.album };
      if (res.reward.rc) useWallet.getState().creditChips(res.reward.rc, `Album : ${res.reward.label}`, 'reward');
      if (res.reward.item) patch = addOwned(patch, [res.reward.item]);
      if (res.reward.passXp) patch = { ...patch, pass: { ...get().pass, xp: Math.min(30 * 150, get().pass.xp + res.reward.passXp) } };
      persist(patch);
      pushToast({ kind: 'album', icon: '📚', text: `${res.reward.label} : +${res.reward.rc} RC${res.reward.item ? ' + titre exclusif' : ''}` });
      return { ok: true, rc: res.reward.rc };
    },

    craftCommon: (cardId) => {
      const s = get();
      const res = craftCard(s.album, cardId);
      if (!res.ok || !res.card) return { ok: false, error: res.error };
      persist({ album: res.album });
      pushToast({ kind: 'card', icon: res.card.emoji, text: `Carte échangée : ${res.card.name} (−40 fragments)` });
      return { ok: true };
    },

    clearNotice: () => undefined,
    dismissToast: (id) => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),
  };
});

/** Dernière XP de profil vue par le store (pour ne convertir que les deltas). */
const useMetaProfileXp = { last: 0 };

/** Applique l'équipement d'un objet cosmétique à la vitrine (champs coin/cardBack/banner/frame/title/pinned). */
function applyEquipToPatch(s: MetaPersisted, patch: Partial<MetaPersisted>, itemId: string): Partial<MetaPersisted> {
  const item: MetaShopItem | undefined = metaShopItem(itemId);
  if (!item) return patch;
  const sh = { ...(patch.showcase ?? s.showcase) };
  if (item.category === 'coin') sh.coin = item.id;
  else if (item.category === 'cardback') sh.cardBack = item.id;
  else if (item.category === 'banner') sh.banner = item.id;
  else if (item.category === 'frame') sh.frame = item.value;
  else if (item.category === 'title') sh.title = item.value;
  else sh.pinned = item.id;
  return { ...patch, showcase: sh };
}

/** Aperçu d'achat : prix effectif après remise de saison. */
export function metaPrice(itemId: string, now: number = Date.now()): number {
  const item = metaShopItem(itemId);
  return item ? effectivePrice(item, SEASON_1, now) : 0;
}

export function metaOwns(itemId: string, owned: readonly string[]): boolean {
  return ownsMetaItem(owned, itemId);
}

export function metaCardTitle(cardId: string): string {
  return albumCard(cardId)?.name ?? '';
}

/** Niveau de compte courant (profil + serveur + pass). */
export function currentAccountLevel(): { level: number; into: number; need: number; ratio: number; xp: number } {
  const prof = useProfile.getState();
  const xp = accountXp(totalXp(prof.profile, prof.server), 0, useMeta.getState().pass.xp);
  return { ...accountLevel(xp), xp };
}

// ------------------------------------------------------------------ SYNCHRONISATION AUTOMATIQUE
// Les parties terminées (profil), les activités bonus et les coffres mettent à jour
// l'XP de pass, les compteurs de quête et les cartes de collection.
useMetaProfileXp.last = totalXp(useProfile.getState().profile, useProfile.getState().server);
useProfile.subscribe(() => useMeta.getState().syncProgress());
useBonusStore.subscribe(() => useMeta.getState().syncProgress());

/** Affiche le résumé du pass dans la console (debug / tests manuels). */
export function metaSummary(): { tier: number; xp: number; premium: boolean; cards: number; owned: number; multiplier: number } {
  const s = useMeta.getState();
  return { tier: passProgress(s.pass).tier, xp: s.pass.xp, premium: s.pass.premium, cards: s.album.owned.length, owned: s.ownedItems.length, multiplier: xpMultiplier().multiplier };
}
