import { create } from 'zustand';
import { useProfile } from '../../progression/profileStore';
import { useDecorStore } from '../phase26/decorStore';
import { AUCTION_LOTS, auctionLot, type AuctionLotDef } from './lots';

/**
 * Phase 35 — Les Enchères : collection des lots remportés.
 * Persistance `royale-casino:v2:auction` (sauvegardes v2 existantes intactes).
 * Les lots exclusifs débloquent leur décoration dans la boutique (decorStore.grant) ;
 * aucune décoration exclusive n'est achetable en boutique.
 */
export const AUCTION_STORAGE_KEY = 'royale-casino:v2:auction';

export interface AuctionSaleRecord {
  lotId: string;
  price: number;
  wonByPlayer: boolean;
  at: number;
}

export interface AuctionState {
  ownedLotIds: string[];
  sales: AuctionSaleRecord[];
  spent: number;
  stats: { played: number; bids: number; won: number; exclusiveWon: number };
  /** Enregistre un lot remporté par le joueur ; renvoie false si déjà possédé. */
  ownLot: (lot: AuctionLotDef, price: number) => boolean;
  /** Journalise une vente terminée (gagnée par le joueur ou par une IA). */
  recordSale: (lotId: string, price: number, wonByPlayer: boolean) => void;
  resetAll: () => void;
}

interface PersistedAuction {
  ownedLotIds: string[];
  sales: AuctionSaleRecord[];
  spent: number;
  stats: { played: number; bids: number; won: number; exclusiveWon: number };
}

function emptyPersist(): PersistedAuction {
  return { ownedLotIds: [], sales: [], spent: 0, stats: { played: 0, bids: 0, won: 0, exclusiveWon: 0 } };
}

function sanitize(raw: unknown): PersistedAuction {
  const base = emptyPersist();
  if (!raw || typeof raw !== 'object') return base;
  const d = raw as Partial<PersistedAuction>;
  const owned = Array.isArray(d.ownedLotIds) ? d.ownedLotIds.filter((id) => typeof id === 'string' && !!auctionLot(id)) : [];
  base.ownedLotIds = Array.from(new Set(owned));
  base.sales = Array.isArray(d.sales)
    ? d.sales
        .filter((s): s is AuctionSaleRecord => !!s && typeof s === 'object' && typeof s.lotId === 'string' && !!auctionLot(s.lotId))
        .slice(0, 80)
        .map((s) => ({ lotId: s.lotId, price: Math.max(0, Math.round(Number(s.price) || 0)), wonByPlayer: !!s.wonByPlayer, at: Number(s.at) || 0 }))
    : [];
  base.spent = Math.max(0, Math.round(Number(d.spent) || 0));
  const st = (d.stats ?? {}) as Partial<PersistedAuction['stats']>;
  base.stats = {
    played: Math.max(0, Math.floor(Number(st.played) || 0)),
    bids: Math.max(0, Math.floor(Number(st.bids) || 0)),
    won: Math.max(0, Math.floor(Number(st.won) || 0)),
    exclusiveWon: Math.max(0, Math.floor(Number(st.exclusiveWon) || 0)),
  };
  return base;
}

function load(): PersistedAuction {
  try {
    if (typeof localStorage === 'undefined') return emptyPersist();
    const raw = localStorage.getItem(AUCTION_STORAGE_KEY);
    return raw ? sanitize(JSON.parse(raw)) : emptyPersist();
  } catch {
    return emptyPersist();
  }
}

function save(s: PersistedAuction): void {
  try {
    if (typeof localStorage === 'undefined') return;
    localStorage.setItem(AUCTION_STORAGE_KEY, JSON.stringify(s));
  } catch {
    /* stockage indisponible : la collection reste en mémoire */
  }
}

const initial = load();

export const useAuctionStore = create<AuctionState>((set, get) => ({
  ...initial,
  ownLot: (lot, price) => {
    if (get().ownedLotIds.includes(lot.id)) return false;
    set((s) => {
      const next: PersistedAuction = {
        ownedLotIds: [...s.ownedLotIds, lot.id],
        sales: [{ lotId: lot.id, price: Math.max(0, Math.round(price)), wonByPlayer: true, at: Date.now() }, ...s.sales].slice(0, 80),
        spent: s.spent + Math.max(0, Math.round(price)),
        stats: {
          ...s.stats,
          won: s.stats.won + 1,
          exclusiveWon: s.stats.exclusiveWon + (lot.exclusive ? 1 : 0),
        },
      };
      save(next);
      return next;
    });
    // Lot exclusif : la décoration correspondante est débloquée dans la boutique.
    if (lot.decorationId) useDecorStore.getState().grant(lot.decorationId);
    useProfile.getState().pushToast({ kind: 'reward', icon: '🔨', text: `Lot remporté aux Enchères : ${lot.nameFr} (collection ${get().ownedLotIds.length}/18)` });
    return true;
  },
  recordSale: (lotId, price, wonByPlayer) => {
    if (wonByPlayer || !auctionLot(lotId)) return;
    set((s) => {
      const next: PersistedAuction = {
        ownedLotIds: s.ownedLotIds,
        sales: [{ lotId, price: Math.max(0, Math.round(price)), wonByPlayer: false, at: Date.now() }, ...s.sales].slice(0, 80),
        spent: s.spent,
        stats: { ...s.stats, played: s.stats.played + 1 },
      };
      save(next);
      return next;
    });
  },
  resetAll: () => {
    const next = emptyPersist();
    save(next);
    set(next);
  },
}));

/** Lots qui ne sont pas encore dans la collection du joueur. */
export function unownedLots(owned: readonly string[]): AuctionLotDef[] {
  return AUCTION_LOTS.filter((l) => !owned.includes(l.id));
}

/** Nombre total de lots remportés (collection complète sur les 18 lots). */
export function auctionCollectionCount(owned: readonly string[]): number {
  return AUCTION_LOTS.filter((l) => owned.includes(l.id)).length;
}
