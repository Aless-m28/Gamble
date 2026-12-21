import { create } from 'zustand';
import { bank, isDemoActive, setTableRoundBonusHook } from '../../economy/bank';
import { browserStorage } from '../../economy/walletPersistence';
import { useChallengesStore } from '../challengeStore';
import {
  CHIP_PALETTES,
  applyShop39Attributes,
  boutiqueHallStateFrom,
  equipShop39,
  loadShop39,
  purchaseShop39,
  saveShop39,
  shop39Item,
  themeAttrValue,
  unequipShop39,
  useShop39Consumable,
  type BoutiqueHallState,
  type CardBackLook,
  type ChipPalette,
  type DiceLook,
  type EquipSlot,
  type OutfitLook,
  type Shop39Data,
  type Shop39Item,
} from './shop39';

export type { BoutiqueHallState } from './shop39';

export const SHOP39_STORAGE_KEY = 'royale-casino:v2:boutique39';

export interface Shop39Notice {
  kind: 'ok' | 'err';
  text: string;
}

export interface Shop39Store extends Shop39Data {
  notice: Shop39Notice | null;
  jukeOn: boolean;
  scopeOn: boolean;
  buy: (id: string) => boolean;
  equip: (id: string) => boolean;
  unequip: (slot: EquipSlot) => void;
  useConsumable: (id: string) => boolean;
  /** Débite un consommable précis (ex. verre offert au bar). */
  consumeKind: (kind: 'verre' | 'chance' | 'defi' | 'vip' | 'xp') => boolean;
  /** Consomme l'entrée VIP armée (accès Prestige). */
  consumeVip: () => boolean;
  /** Multiplie l'XP gagnée si un boost est armé ; renvoie le bonus accordé. */
  consumeXpBoost: (xpGained: number) => number;
  toggleJuke: () => boolean;
  toggleScope: () => boolean;
  clearNotice: () => void;
}

function persistData(data: Shop39Data): void {
  saveShop39(browserStorage(), data, SHOP39_STORAGE_KEY);
}

function applyDom(data: Shop39Data): void {
  if (typeof document === 'undefined' || !document.documentElement) return;
  applyShop39Attributes(document.documentElement, data);
}

function pickData(state: Shop39Data): Shop39Data {
  return {
    owned: state.owned,
    equipped: state.equipped,
    consumables: state.consumables,
    spent: state.spent,
    luckyArmed: state.luckyArmed,
    vipArmed: state.vipArmed,
    xpBoostArmed: state.xpBoostArmed,
  };
}

const initialData = loadShop39(browserStorage(), SHOP39_STORAGE_KEY);

function effectNotice(item: Shop39Item, kind?: string): string {
  switch (kind) {
    case 'chance': return 'Jeton de chance activé : +10 % sur votre prochaine main de table gagnante (max 500 RC).';
    case 'defi': return 'Nouveau défi du jour tiré : progression remise à zéro.';
    case 'vip': return 'Entrée VIP activée : votre prochaine entrée en Salle Prestige sera offerte.';
    case 'xp': return 'Boost d’XP activé : votre prochaine partie rapporte le double d’XP.';
    default: return `${item.name} utilisé.`;
  }
}

export const useShop39Store = create<Shop39Store>((set, get) => ({
  ...initialData,
  notice: null,
  jukeOn: false,
  scopeOn: false,

  buy: (id) => {
    const item = shop39Item(id);
    const cur = pickData(get());
    const res = purchaseShop39(cur, id, bank().balance);
    if (!res.ok || !item) {
      set({ notice: { kind: 'err', text: res.error ?? 'Achat impossible.' } });
      return false;
    }
    if (item.price > 0 && !bank().spendChips(item.price, `Boutique : ${item.name}`, 'purchase')) {
      set({ notice: { kind: 'err', text: 'Solde insuffisant.' } });
      return false;
    }
    set({ ...res.data, notice: { kind: 'ok', text: item.consumable ? `${item.name} ajouté au stock (−${item.price} RC).` : `${item.name} acheté${item.equipSlot ? ' et équipé' : ''} (−${item.price} RC).` } });
    persistData(pickData(get()));
    applyDom(res.data);
    return true;
  },

  equip: (id) => {
    const res = equipShop39(pickData(get()), id);
    if (!res.ok || !res.item) {
      set({ notice: { kind: 'err', text: res.error ?? 'Équipement impossible.' } });
      return false;
    }
    set({ ...res.data, notice: { kind: 'ok', text: `${res.item.name} équipé.` } });
    persistData(pickData(get()));
    applyDom(res.data);
    return true;
  },

  unequip: (slot) => {
    const next = unequipShop39(pickData(get()), slot);
    set({ ...next, notice: { kind: 'ok', text: 'Article retiré (retour à l’équipement par défaut).' } });
    persistData(pickData(get()));
    applyDom(next);
  },

  useConsumable: (id) => {
    const item = shop39Item(id);
    const res = useShop39Consumable(pickData(get()), id);
    if (!res.ok || !item || !res.kind) {
      set({ notice: { kind: 'err', text: res.error ?? 'Utilisation impossible.' } });
      return false;
    }
    if (res.kind === 'defi') {
      const ok = useChallengesStore.getState().reroll();
      if (!ok) {
        set({ notice: { kind: 'err', text: 'Impossible de relancer le défi pour le moment.' } });
        return false;
      }
    }
    set({ ...res.data, notice: { kind: 'ok', text: effectNotice(item, res.kind) } });
    persistData(pickData(get()));
    applyDom(res.data);
    return true;
  },

  consumeKind: (kind) => {
    const data = pickData(get());
    const id = Object.keys(data.consumables).find((k) => shop39Item(k)?.consumable?.kind === kind && (data.consumables[k] ?? 0) > 0);
    if (!id) return false;
    const consumables = { ...data.consumables };
    const left = (consumables[id] ?? 0) - 1;
    if (left > 0) consumables[id] = left;
    else delete consumables[id];
    const next = { ...data, consumables };
    set(next);
    persistData(pickData(get()));
    return true;
  },

  consumeVip: () => {
    if (!get().vipArmed) return false;
    set({ vipArmed: false, notice: { kind: 'ok', text: 'Entrée VIP utilisée : bienvenue en Salle Prestige.' } });
    persistData(pickData(get()));
    return true;
  },

  consumeXpBoost: (xpGained) => {
    if (!get().xpBoostArmed || xpGained <= 0) return 0;
    set({ xpBoostArmed: false, notice: { kind: 'ok', text: `Boost d’XP consommé : +${xpGained} XP bonus.` } });
    persistData(pickData(get()));
    return xpGained;
  },

  toggleJuke: () => {
    const on = !get().jukeOn;
    set({ jukeOn: on, notice: { kind: 'ok', text: on ? 'Jukebox Néon 80 : la piste s’allume !' : 'Jukebox Néon 80 : musique coupée.' } });
    return on;
  },

  toggleScope: () => {
    const on = !get().scopeOn;
    set({ scopeOn: on, notice: { kind: 'ok', text: on ? 'Télescope : la ville scintille sous vos yeux.' : 'Télescope rangé.' } });
    return on;
  },

  clearNotice: () => set({ notice: null }),
}));

// Sync DOM initiale (thème, cadre, ambiance).
applyDom(initialData);

// ---------------------------------------------------------------- Hooks 3D
export function shop39FeltColor(): string | null {
  const s = useShop39Store.getState();
  const item = shop39Item(s.equipped.felt ?? '');
  return item?.felt ?? null;
}

export function shop39CardBack(): CardBackLook | null {
  const s = useShop39Store.getState();
  return shop39Item(s.equipped.cardback ?? '')?.cardback ?? null;
}

export function shop39Dice(): DiceLook | null {
  const s = useShop39Store.getState();
  return shop39Item(s.equipped.dice ?? '')?.dice ?? null;
}

export function shop39ChipColor(amount: number, base: number): number {
  const s = useShop39Store.getState();
  const palette: ChipPalette | undefined = shop39Item(s.equipped.chips ?? '')?.chips;
  if (!palette) return base;
  const table = CHIP_PALETTES[palette];
  return table[amount] ?? base;
}

export function shop39Outfit(): { tenue?: OutfitLook; chapeau?: OutfitLook; lunettes?: OutfitLook; montre?: OutfitLook; bijou?: OutfitLook } {
  const s = useShop39Store.getState();
  const look = (slot: EquipSlot) => shop39Item(s.equipped[slot] ?? '')?.outfit;
  return {
    tenue: look('tenue'),
    chapeau: look('chapeau'),
    lunettes: look('lunettes'),
    montre: look('montre'),
    bijou: look('bijou'),
  };
}

export function shop39Theme(slot: 'accent' | 'frame' | 'ambiance'): string {
  return themeAttrValue(pickData(useShop39Store.getState()), slot);
}

/** État compact pour le décor 3D du hall et des salles (HallScene.setBoutiqueDecor). */
export function boutiqueHallState(): BoutiqueHallState {
  return boutiqueHallStateFrom(pickData(useShop39Store.getState()));
}

// ---------------------------------------------------------------- Bonus « Jeton de chance »
// Petite aide (10 % du gain net, plafonnée à 500 RC), uniquement sur une main de table
// avec mise (les récompenses de défi sans mise sont exclues) : les RTP de base ne changent pas.
setTableRoundBonusHook((round) => {
  // Mode démo : aucun consommable réel n’est consommé, aucun bonus réel n’est versé.
  if (isDemoActive()) return null;
  if (round.staked <= 0) return null;
  const s = useShop39Store.getState();
  if (!s.luckyArmed) return null;
  const net = Math.round(round.returned - round.staked);
  if (net <= 0) return null;
  const bonus = Math.min(500, Math.max(1, Math.round(net * 0.1)));
  useShop39Store.setState({ luckyArmed: false, notice: { kind: 'ok', text: `Jeton de chance : +${bonus} RC sur votre main gagnante.` } });
  persistData(pickData(useShop39Store.getState()));
  return { bonus, label: 'Jeton de chance (Boutique)' };
});
