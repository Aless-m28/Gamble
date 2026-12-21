import { describe, expect, it, beforeEach } from 'vitest';
import {
  DEFAULT_EQUIPPED,
  FREE_SHOP39_IDS,
  LUXE_TIERS,
  SHOP39_CATEGORIES,
  SHOP39_ITEMS,
  applyShop39Attributes,
  boutiqueHallStateFrom,
  defaultShop39Data,
  equipShop39,
  loadShop39,
  luxeTierFor,
  ownedCountByCategory,
  purchaseShop39,
  sanitizeShop39,
  saveShop39,
  serializeShop39,
  shop39Item,
  themeAttrValue,
  unequipShop39,
  useShop39Consumable,
} from '../shop39';
import {
  SHOP39_STORAGE_KEY,
  boutiqueHallState,
  shop39CardBack,
  shop39ChipColor,
  shop39Dice,
  shop39FeltColor,
  shop39Outfit,
  useShop39Store,
} from '../shop39Store';
import { bank } from '../../../economy/bank';
import { useWallet } from '../../../economy/walletStore';
import { usePolish } from '../../../polish/polishStore';

function fakeStorage(): { data: Record<string, string>; getItem(k: string): string | null; setItem(k: string, v: string): void } {
  const data: Record<string, string> = {};
  return { data, getItem: (k) => data[k] ?? null, setItem: (k, v) => { data[k] = v; } };
}

describe('Phase 39 — catalogue de la boutique', () => {
  it('propose beaucoup d’articles variés, uniques, répartis dans les 6 catégories', () => {
    expect(SHOP39_ITEMS.length).toBeGreaterThanOrEqual(60);
    const ids = SHOP39_ITEMS.map((it) => it.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const cat of SHOP39_CATEGORIES) {
      const items = SHOP39_ITEMS.filter((it) => it.category === cat.id);
      expect(items.length, cat.id).toBeGreaterThanOrEqual(5);
    }
    for (const item of SHOP39_ITEMS) {
      expect(item.name.length, item.id).toBeGreaterThan(2);
      expect(item.desc.length, item.id).toBeGreaterThan(15);
      expect(item.icon.length, item.id).toBeGreaterThan(0);
      expect(item.preview.length, item.id).toBeGreaterThan(4);
      expect(item.price, item.id).toBeGreaterThanOrEqual(0);
      expect(Number.isInteger(item.price), item.id).toBe(true);
    }
  });

  it('couvre tous les types demandés : décors, tenues/accessoires, table, thèmes, consommables, luxe', () => {
    const byCat = (c: string) => SHOP39_ITEMS.filter((it) => it.category === c);
    // Décors : statue, fontaine, cheminée, enseigne, tapis, tableau, lustre.
    const decorSlots = new Set(byCat('decor').map((it) => it.decor?.slot));
    for (const slot of ['statue', 'fontaine', 'cheminee', 'enseigne', 'tapis', 'tableau', 'lustre', 'signature']) {
      expect(decorSlots.has(slot), slot).toBe(true);
    }
    // Tenues et accessoires.
    const outfitSlots = new Set<string | undefined>(byCat('outfit').map((it) => it.equipSlot));
    for (const slot of ['tenue', 'chapeau', 'lunettes', 'montre', 'bijou']) expect(outfitSlots.has(slot), slot).toBe(true);
    // Objets de table.
    const tableSlots = new Set<string | undefined>(byCat('table').map((it) => it.equipSlot));
    for (const slot of ['cardback', 'felt', 'dice', 'chips']) expect(tableSlots.has(slot), slot).toBe(true);
    expect(byCat('table').filter((it) => it.cardback).length).toBeGreaterThanOrEqual(4);
    expect(byCat('table').filter((it) => it.felt).length).toBeGreaterThanOrEqual(4);
    // Thèmes d'interface : accent, cadre, ambiance.
    for (const slot of ['accent', 'frame', 'ambiance']) {
      expect(byCat('theme').filter((it) => it.equipSlot === slot).length, slot).toBeGreaterThanOrEqual(4);
    }
    // Consommables : les 5 effets demandés.
    const kinds = new Set<string | undefined>(byCat('consumable').map((it) => it.consumable?.kind));
    for (const kind of ['verre', 'chance', 'defi', 'vip', 'xp']) expect(kinds.has(kind), kind).toBe(true);
    // Luxe : voiture, jet, suite privée + très gros prix.
    const luxeIds = byCat('luxe').map((it) => it.id);
    expect(luxeIds).toEqual(expect.arrayContaining(['luxe-voiture', 'luxe-jet', 'luxe-suite']));
    expect(Math.max(...SHOP39_ITEMS.map((it) => it.price))).toBeGreaterThanOrEqual(1_000_000);
    expect(Math.min(...SHOP39_ITEMS.filter((it) => it.price > 0).map((it) => it.price))).toBeLessThanOrEqual(50);
  });

  it('les articles gratuits sont possédés d’office et servent d’équipement par défaut', () => {
    const base = defaultShop39Data();
    for (const id of FREE_SHOP39_IDS) expect(base.owned[id], id).toBe(true);
    expect(base.equipped.tenue).toBe(DEFAULT_EQUIPPED.tenue);
    expect(base.equipped.felt).toBe(DEFAULT_EQUIPPED.felt);
    expect(base.equipped.accent).toBe(DEFAULT_EQUIPPED.accent);
    expect(shop39Item('inconnu')).toBeNull();
  });
});

describe('Phase 39 — achat, équipement et consommables (logique pure)', () => {
  it('achète un cosmétique, le débite et l’équipe ; refuse si solde insuffisant ou déjà possédé', () => {
    const base = defaultShop39Data();
    const item = shop39Item('hall-statue-argent')!;
    const poor = purchaseShop39(base, item.id, 100);
    expect(poor.ok).toBe(false);
    expect(poor.error).toMatch(/Solde/);
    const ok = purchaseShop39(base, item.id, 5000);
    expect(ok.ok).toBe(true);
    expect(ok.data.owned[item.id]).toBe(true);
    expect(ok.data.equipped['decor-statue']).toBe(item.id);
    expect(ok.data.spent).toBe(item.price);
    expect(purchaseShop39(ok.data, item.id, 5000).ok).toBe(false);
  });

  it('équipe, remplace par emplacement et retire vers l’article gratuit', () => {
    let data = defaultShop39Data();
    data = purchaseShop39(data, 'hall-statue-argent', 999999).data;
    data = purchaseShop39(data, 'hall-statue-or', 999999).data;
    expect(data.equipped['decor-statue']).toBe('hall-statue-or');
    const eq = equipShop39(data, 'hall-statue-argent');
    expect(eq.ok).toBe(true);
    expect(eq.data.equipped['decor-statue']).toBe('hall-statue-argent');
    // Non possédé refusé.
    expect(equipShop39(data, 'hall-tableau-nuit').ok).toBe(false);
    // Retrait : retour à l'équipement par défaut (ou suppression pour un décor).
    const afterDecor = unequipShop39(data, 'decor-statue');
    expect(afterDecor.equipped['decor-statue']).toBeUndefined();
    data = purchaseShop39(data, 'felt-bordeaux', 999999).data;
    expect(data.equipped.felt).toBe('felt-bordeaux');
    const afterFelt = unequipShop39(data, 'felt');
    expect(afterFelt.equipped.felt).toBe('felt-classique');
    // Un consommable n'est pas équipable.
    expect(equipShop39(defaultShop39Data(), 'conso-chance').ok).toBe(false);
  });

  it('les consommables s’empilent, s’utilisent et arment leur effet (sans doublon actif)', () => {
    let data = defaultShop39Data();
    data = purchaseShop39(data, 'conso-chance', 10000).data;
    data = purchaseShop39(data, 'conso-chance', 10000).data;
    expect(data.consumables['conso-chance']).toBe(2);
    expect(data.spent).toBe(300);
    const used = useShop39Consumable(data, 'conso-chance');
    expect(used.ok).toBe(true);
    expect(used.kind).toBe('chance');
    expect(used.data.luckyArmed).toBe(true);
    expect(used.data.consumables['conso-chance']).toBe(1);
    // Déjà actif : refusé, le stock n'est pas consommé.
    const again = useShop39Consumable(used.data, 'conso-chance');
    expect(again.ok).toBe(false);
    expect(again.data.consumables['conso-chance']).toBe(1);
    // Le verre offert ne s'utilise que depuis le bar.
    let d2 = purchaseShop39(defaultShop39Data(), 'conso-verre', 10000).data;
    expect(useShop39Consumable(d2, 'conso-verre').ok).toBe(false);
    d2 = purchaseShop39(d2, 'conso-vip', 10000).data;
    expect(useShop39Consumable(d2, 'conso-vip').data.vipArmed).toBe(true);
    let d3 = purchaseShop39(defaultShop39Data(), 'conso-xp', 10000).data;
    expect(useShop39Consumable(d3, 'conso-xp').data.xpBoostArmed).toBe(true);
    let d4 = purchaseShop39(defaultShop39Data(), 'conso-defi', 10000).data;
    expect(useShop39Consumable(d4, 'conso-defi').kind).toBe('defi');
    expect(useShop39Consumable(defaultShop39Data(), 'conso-chance').ok).toBe(false);
  });

  it('paliers de luxe : seuils croissants et calcul sur les dépenses', () => {
    expect(LUXE_TIERS[0]!.threshold).toBe(0);
    for (let i = 1; i < LUXE_TIERS.length; i++) expect(LUXE_TIERS[i]!.threshold).toBeGreaterThan(LUXE_TIERS[i - 1]!.threshold);
    expect(luxeTierFor(0).name).toBe('Invité');
    expect(luxeTierFor(50_000).name).toBe('Bronze');
    expect(luxeTierFor(800_000).name).toBe('Or');
    expect(luxeTierFor(3_500_000).tier).toBe(5);
    expect(luxeTierFor(3_500_000).next).toBeUndefined();
    expect(luxeTierFor(10).next?.name).toBe('Bronze');
  });
});

describe('Phase 39 — persistance et thèmes', () => {
  it('sérialise, recharge et nettoie les données invalides (sauvegarde royale-casino:v2:boutique39)', () => {
    const storage = fakeStorage();
    let data = defaultShop39Data();
    data = purchaseShop39(data, 'hall-statue-or', 999999).data;
    data = purchaseShop39(data, 'tenue-neon', 999999).data;
    data = purchaseShop39(data, 'chapeau-couronne', 999999).data;
    data = purchaseShop39(data, 'conso-chance', 999999).data;
    data = { ...data, luckyArmed: true };
    saveShop39(storage, data, SHOP39_STORAGE_KEY);
    expect(storage.data[SHOP39_STORAGE_KEY]).toBeTruthy();
    const loaded = loadShop39(storage, SHOP39_STORAGE_KEY);
    expect(loaded.owned['hall-statue-or']).toBe(true);
    expect(loaded.equipped.tenue).toBe('tenue-neon');
    expect(loaded.equipped.chapeau).toBe('chapeau-couronne');
    expect(loaded.consumables['conso-chance']).toBe(1);
    expect(loaded.spent).toBe(9000 + 6500 + 12000 + 150);
    expect(loaded.luckyArmed).toBe(true);
    // Round-trip texte identique après rechargement.
    expect(serializeShop39(loaded)).toBe(serializeShop39(data));

    // Nettoyage : ids inconnus, équipement non possédé, mauvais emplacement, nombres invalides.
    const dirty = sanitizeShop39({
      owned: ['hall-statue-or', 'bidon', 42],
      equipped: { tenue: 'tenue-neon', chapeau: 'hall-statue-or', felt: 12, accent: 'accent-neon' },
      consumables: { 'conso-chance': -3, 'conso-verre': 4, 'hall-statue-or': 2, 'conso-xp': 'x' },
      spent: -50,
      luckyArmed: 'oui',
    });
    expect(dirty.owned['hall-statue-or']).toBe(true);
    expect(dirty.owned['bidon']).toBeUndefined();
    expect(dirty.equipped.tenue).toBe('tenue-costume');
    expect(dirty.equipped.chapeau).toBeUndefined();
    expect(dirty.equipped.felt).toBe('felt-classique');
    expect(dirty.equipped.accent).toBe('accent-or');
    expect(dirty.consumables['conso-verre']).toBe(4);
    expect(dirty.consumables['conso-chance']).toBeUndefined();
    expect(dirty.consumables['hall-statue-or']).toBeUndefined();
    expect(dirty.spent).toBe(0);
    expect(dirty.luckyArmed).toBe(false);
    // Stockage absent ou corrompu : valeurs par défaut.
    const broken = fakeStorage();
    broken.data[SHOP39_STORAGE_KEY] = '{oups';
    expect(loadShop39(broken, SHOP39_STORAGE_KEY).spent).toBe(0);
    expect(loadShop39(null, SHOP39_STORAGE_KEY).equipped.tenue).toBe('tenue-costume');
  });

  it('applique les attributs de thème (accent, cadre, ambiance, table, avatar) sur la racine', () => {
    let data = defaultShop39Data();
    data = purchaseShop39(data, 'accent-neon', 99999).data;
    data = purchaseShop39(data, 'frame-cristal', 99999).data;
    data = purchaseShop39(data, 'ambiance-cinema', 99999).data;
    data = purchaseShop39(data, 'cb-dragon', 99999).data;
    data = purchaseShop39(data, 'felt-nuit', 99999).data;
    data = purchaseShop39(data, 'dice-or', 99999).data;
    data = purchaseShop39(data, 'chips-platine', 99999).data;
    data = purchaseShop39(data, 'tenue-neon', 99999).data;
    data = purchaseShop39(data, 'chapeau-couronne', 99999).data;
    const attrs = new Map<string, string>();
    const el = { setAttribute: (k: string, v: string) => { attrs.set(k, v); }, removeAttribute: (k: string) => { attrs.delete(k); } };
    applyShop39Attributes(el, data);
    expect(attrs.get('data-p39-accent')).toBe('neon');
    expect(attrs.get('data-p39-frame')).toBe('cristal');
    expect(attrs.get('data-p39-ambiance')).toBe('cinema');
    expect(attrs.get('data-p39-cardback')).toBe('dragon');
    expect(attrs.get('data-p39-felt')).toBe('nuit');
    expect(attrs.get('data-p39-dice')).toBe('or');
    expect(attrs.get('data-p39-chips')).toBe('platine');
    expect(attrs.get('data-p39-avatar')).toBe('tenue-neon|chapeau-couronne|||');
    expect(themeAttrValue(defaultShop39Data(), 'accent')).toBe('or');
    const counts = ownedCountByCategory(data);
    expect(counts.outfit).toBeGreaterThanOrEqual(2);
    expect(counts.luxe).toBe(0);
  });
});

describe('Phase 39 — boutique en jeu (store branché sur le portefeuille)', () => {
  beforeEach(() => {
    useWallet.setState({ balance: 2_000_000 });
    useShop39Store.setState({
      ...defaultShop39Data(),
      notice: null,
      jukeOn: false,
      scopeOn: false,
    });
  });

  it('achète avec les Royal Chips du portefeuille, équipe et persiste l’état en mémoire', () => {
    const before = bank().balance;
    const ok = useShop39Store.getState().buy('tenue-smoking-noir');
    expect(ok).toBe(true);
    const s = useShop39Store.getState();
    expect(s.owned['tenue-smoking-noir']).toBe(true);
    expect(s.equipped.tenue).toBe('tenue-smoking-noir');
    expect(s.spent).toBe(800);
    expect(bank().balance).toBe(before - 800);
    expect(s.notice?.kind).toBe('ok');
    // Achat d'un consommable : stock +1, pas d'équipement.
    expect(useShop39Store.getState().buy('conso-chance')).toBe(true);
    expect(useShop39Store.getState().consumables['conso-chance']).toBe(1);
    // Utilisation : arme le jeton et vide le stock.
    expect(useShop39Store.getState().useConsumable('conso-chance')).toBe(true);
    expect(useShop39Store.getState().luckyArmed).toBe(true);
    expect(useShop39Store.getState().consumables['conso-chance']).toBeUndefined();
    // Stock vide : refus.
    expect(useShop39Store.getState().useConsumable('conso-chance')).toBe(false);
  });

  it('expose les hooks 3D de table : tapis, dos de cartes, dés, jetons et tenue', () => {
    expect(shop39FeltColor()).toBeNull();
    expect(shop39CardBack()).toBeNull();
    expect(shop39Dice()).toBeNull();
    expect(shop39ChipColor(5, 0xc8102e)).toBe(0xc8102e);
    expect(useShop39Store.getState().buy('felt-bordeaux')).toBe(true);
    expect(shop39FeltColor()).toBe('#5a0f1e');
    expect(useShop39Store.getState().buy('cb-dragon')).toBe(true);
    expect(shop39CardBack()).toEqual({ bg: '#3a0a10', accent: '#ffb347', pattern: 'check' });
    expect(useShop39Store.getState().buy('dice-or')).toBe(true);
    expect(shop39Dice()).toEqual({ bg: '#d4af37', pip: '#1a1206', edge: '#fff3c4' });
    expect(useShop39Store.getState().buy('chips-platine')).toBe(true);
    expect(shop39ChipColor(50, 0)).toBe(0x8fb8ff);
    expect(useShop39Store.getState().buy('tenue-emeraude')).toBe(true);
    expect(useShop39Store.getState().buy('chapeau-haut-de-forme')).toBe(true);
    expect(shop39Outfit().tenue?.suit).toBe(0x0c4a34);
    expect(shop39Outfit().chapeau?.kind).toBe('hat');
    const hall = boutiqueHallState();
    expect(hall.avatar.tenue).toBe('tenue-emeraude');
    expect(hall.avatar.chapeau).toBe('chapeau-haut-de-forme');
    // État du hall dérivé d'un état pur (décors + luxe).
    let data = defaultShop39Data();
    data = purchaseShop39(data, 'hall-statue-or', 999999).data;
    data = purchaseShop39(data, 'luxe-voiture', 999999).data;
    const pureHall = boutiqueHallStateFrom(data);
    expect(pureHall.decor['hall:statue']).toBe('hall-statue-or');
    expect(pureHall.luxe).toContain('luxe-voiture');
  });

  it('entrée VIP consommée une seule fois et boost d’XP consommé sur une partie', () => {
    useShop39Store.getState().buy('conso-vip');
    expect(useShop39Store.getState().useConsumable('conso-vip')).toBe(true);
    expect(useShop39Store.getState().vipArmed).toBe(true);
    expect(useShop39Store.getState().consumeVip()).toBe(true);
    expect(useShop39Store.getState().vipArmed).toBe(false);
    expect(useShop39Store.getState().consumeVip()).toBe(false);
    useShop39Store.getState().buy('conso-xp');
    expect(useShop39Store.getState().useConsumable('conso-xp')).toBe(true);
    expect(useShop39Store.getState().consumeXpBoost(0)).toBe(0);
    expect(useShop39Store.getState().xpBoostArmed).toBe(true);
    expect(useShop39Store.getState().consumeXpBoost(60)).toBe(60);
    expect(useShop39Store.getState().xpBoostArmed).toBe(false);
    expect(useShop39Store.getState().consumeXpBoost(60)).toBe(0);
  });

  it('jeton de chance : bonus de 10 % plafonné à 500 RC sur une main gagnante avec mise, RTP de base inchangé', () => {
    // Sans jeton : aucune variation.
    const start = bank().balance;
    const base = bank().settleTableRound({ game: 'roulette', tableId: 't', tableName: 'Test', detail: '', staked: 100, returned: 200 });
    expect(base.returned).toBe(200);
    expect(bank().balance).toBe(start + 200);
    // Avec jeton armé : la main gagnante crédite 10 % du gain net en plus (entrée de base inchangée).
    useShop39Store.getState().buy('conso-chance');
    useShop39Store.getState().useConsumable('conso-chance');
    expect(useShop39Store.getState().luckyArmed).toBe(true);
    const before = bank().balance;
    const win = bank().settleTableRound({ game: 'roulette', tableId: 't', tableName: 'Test', detail: '', staked: 100, returned: 300 });
    expect(win.returned).toBe(300);
    expect(win.net).toBe(200);
    expect(bank().balance).toBe(before + 300 + 20);
    expect(useShop39Store.getState().luckyArmed).toBe(false);
    // Plafond : gain net 10 000 → bonus limité à 500 RC.
    useShop39Store.getState().buy('conso-chance');
    useShop39Store.getState().useConsumable('conso-chance');
    const beforeBig = bank().balance;
    bank().settleTableRound({ game: 'roulette', tableId: 't', tableName: 'Test', detail: '', staked: 100, returned: 10_100 });
    expect(bank().balance).toBe(beforeBig + 10_100 + 500);
    // Main perdante : le jeton reste armé.
    useShop39Store.getState().buy('conso-chance');
    useShop39Store.getState().useConsumable('conso-chance');
    bank().settleTableRound({ game: 'roulette', tableId: 't', tableName: 'Test', detail: '', staked: 100, returned: 0 });
    expect(useShop39Store.getState().luckyArmed).toBe(true);
    // Récompense de défi sans mise : jamais de bonus ni de consommation.
    const beforeChallenge = bank().balance;
    bank().settleTableRound({ game: 'challenge', tableId: 'daily', tableName: 'Défi', detail: '', staked: 0, returned: 150 });
    expect(bank().balance).toBe(beforeChallenge + 150);
    expect(useShop39Store.getState().luckyArmed).toBe(true);
  });

  it('mode démo : le jeton de chance réel n’est ni consommé ni crédité', () => {
    useShop39Store.getState().buy('conso-chance');
    useShop39Store.getState().useConsumable('conso-chance');
    expect(useShop39Store.getState().luckyArmed).toBe(true);
    const beforeDemo = usePolish.getState().demo.balance;
    usePolish.getState().enterDemo();
    try {
      bank().settleTableRound({ game: 'roulette', tableId: 't', tableName: 'Test', detail: '', staked: 100, returned: 300 });
      expect(useShop39Store.getState().luckyArmed).toBe(true);
      expect(usePolish.getState().demo.balance).toBe(beforeDemo + 300);
    } finally {
      usePolish.getState().leaveDemo();
    }
  });

  it('le jukebox et le télescope basculent leur état (interactions des nouvelles salles)', () => {
    expect(useShop39Store.getState().toggleJuke()).toBe(true);
    expect(useShop39Store.getState().jukeOn).toBe(true);
    expect(useShop39Store.getState().toggleJuke()).toBe(false);
    expect(useShop39Store.getState().toggleScope()).toBe(true);
    expect(useShop39Store.getState().scopeOn).toBe(true);
  });
});
