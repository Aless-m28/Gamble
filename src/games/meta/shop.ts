/**
 * Boutique étendue (Phase bonus 9) : nouveaux rayons cosmétiques — skins de
 * jetons, bannières, dos de cartes, cadres, titres, tapis, émotes, effets de
 * victoire. Les objets s'achètent uniquement en Royal Chips virtuels ; certains
 * sont réservés au battle pass. Remise de saison : −20 % sur les objets marqués.
 */
import type { SeasonDef } from './season';
import { seasonDiscount } from './season';
import { PASS_EXCLUSIVE_ITEMS } from './battlePass';

export type MetaCategory = 'coin' | 'banner' | 'cardback' | 'frame' | 'title' | 'table' | 'emote' | 'victory';

export interface MetaShopItem {
  id: string;
  category: MetaCategory;
  /** Libellé du rayon (pour les filtres). */
  rayon: string;
  name: string;
  description: string;
  price: number;
  emoji: string;
  /** Valeur d'aperçu (couleur, dégradé, libellé…). */
  value: string;
  seasonal?: boolean;
  /** Réservé au pass : non achetable, obtenu par les paliers. */
  passOnly?: boolean;
}

export const META_CATEGORIES: Array<{ id: MetaCategory; label: string; icon: string }> = [
  { id: 'coin', label: 'Skins de jetons', icon: '🪙' },
  { id: 'banner', label: 'Bannières', icon: '🎏' },
  { id: 'cardback', label: 'Dos de cartes', icon: '🃏' },
  { id: 'frame', label: 'Cadres de profil', icon: '🖼️' },
  { id: 'title', label: 'Titres', icon: '🏷️' },
  { id: 'table', label: 'Tapis de table', icon: '🎱' },
  { id: 'emote', label: 'Émotes', icon: '😀' },
  { id: 'victory', label: 'Effets de victoire', icon: '🎆' },
];

export const RAYON_LABELS: Record<MetaCategory, string> = {
  coin: 'Rayon Jetons',
  banner: 'Rayon Bannières',
  cardback: 'Rayon Cartes',
  frame: 'Rayon Cadres',
  title: 'Rayon Titres',
  table: 'Rayon Tapis',
  emote: 'Rayon Émotes',
  victory: 'Rayon Effets',
};

/** 24 objets premium + les objets exclusifs du pass (affichés « Pass »). */
export const META_SHOP_ITEMS: readonly MetaShopItem[] = [
  // Skins de jetons
  { id: 'coin-gold', category: 'coin', rayon: RAYON_LABELS.coin, name: 'Jeton Or classique', description: 'Le jeton doré d’origine, équipé par défaut.', price: 0, emoji: '🪙', value: 'linear-gradient(135deg,#ffe08a,#e7b64a 55%,#8a6220)' },
  { id: 'coin-neon', category: 'coin', rayon: RAYON_LABELS.coin, name: 'Jeton Néon', description: 'Un jeton rose néon qui brille dans le portefeuille.', price: 300, emoji: '🪙', value: 'linear-gradient(135deg,#ff9fc4,#ff3d6e 55%,#7a1030)', seasonal: true },
  { id: 'coin-rose', category: 'coin', rayon: RAYON_LABELS.coin, name: 'Jeton Rose poudré', description: 'Doux et élégant.', price: 350, emoji: '🪙', value: 'linear-gradient(135deg,#ffd3e4,#ff8fb8 55%,#a33a66)' },
  { id: 'coin-ocean', category: 'coin', rayon: RAYON_LABELS.coin, name: 'Jeton Océan', description: 'Bleu profond et reflets turquoise.', price: 350, emoji: '🪙', value: 'linear-gradient(135deg,#9fe8ff,#2f8fe0 55%,#0d3a66)' },
  { id: 'coin-obsidian', category: 'coin', rayon: RAYON_LABELS.coin, name: 'Jetons Obsidienne', description: 'Noir mat et liseré violet.', price: 450, emoji: '⚫', value: 'linear-gradient(135deg,#7b6bff,#231a3d 55%,#08060f)' },
  { id: 'coin-prism', category: 'coin', rayon: RAYON_LABELS.coin, name: 'Jetons Prisme', description: 'Reflets arc-en-ciel, réservé au pass premium.', price: 0, emoji: '💠', value: 'linear-gradient(135deg,#7ff0ff,#b07bff 35%,#ff7bd0 70%,#ffe08a)', passOnly: true },
  // Bannières
  { id: 'banner-emerald', category: 'banner', rayon: RAYON_LABELS.banner, name: 'Bannière Émeraude', description: 'Une bannière verte lumineuse pour votre vitrine.', price: 400, emoji: '🎏', value: 'linear-gradient(135deg,#0f5a3c,#39c98a)' },
  { id: 'banner-sunset', category: 'banner', rayon: RAYON_LABELS.banner, name: 'Bannière Crépuscule', description: 'Orange et pourpre, comme un coucher de soleil sur Vegas.', price: 450, emoji: '🌇', value: 'linear-gradient(135deg,#ff9d4d,#b03a6e 60%,#3a1c5c)', seasonal: true },
  { id: 'banner-aurora', category: 'banner', rayon: RAYON_LABELS.banner, name: 'Bannière Aurore', description: 'Vert et violet dansants.', price: 550, emoji: '🌌', value: 'linear-gradient(135deg,#39c98a,#5b9dff 55%,#a78bfa)' },
  { id: 'banner-royal', category: 'banner', rayon: RAYON_LABELS.banner, name: 'Bannière Couronne', description: 'Pourpre et or pour les rois du hall.', price: 700, emoji: '👑', value: 'linear-gradient(135deg,#7a1030,#e7b64a)', seasonal: true },
  { id: 'banner-galaxy', category: 'banner', rayon: RAYON_LABELS.banner, name: 'Bannière Galaxie', description: 'Étoiles et nébuleuses, réservée au pass premium.', price: 0, emoji: '🌠', value: 'linear-gradient(135deg,#1b1b4b,#6a4dff 50%,#ff7bd0)', passOnly: true },
  // Dos de cartes
  { id: 'back-classic', category: 'cardback', rayon: RAYON_LABELS.cardback, name: 'Dos classique', description: 'Le dos bordeaux d’origine.', price: 0, emoji: '🃏', value: 'linear-gradient(135deg,#3a1220,#7a1f38)' },
  { id: 'back-gold', category: 'cardback', rayon: RAYON_LABELS.cardback, name: 'Dos doré', description: 'Un dos or et noir.', price: 350, emoji: '🃏', value: 'linear-gradient(135deg,#3a2c10,#e7b64a)' },
  { id: 'back-neon', category: 'cardback', rayon: RAYON_LABELS.cardback, name: 'Dos néon', description: 'Rayures roses et bleues.', price: 400, emoji: '🃏', value: 'linear-gradient(135deg,#ff3d6e,#3fd8d8)', seasonal: true },
  { id: 'back-dragon', category: 'cardback', rayon: RAYON_LABELS.cardback, name: 'Dos dragon', description: 'Écailles de dragon.', price: 500, emoji: '🐉', value: 'linear-gradient(135deg,#7a1f10,#ff7b54 55%,#e7b64a)' },
  { id: 'back-cosmos', category: 'cardback', rayon: RAYON_LABELS.cardback, name: 'Dos Cosmos', description: 'Nébuleuse violette, réservé au pass premium.', price: 0, emoji: '🌌', value: 'linear-gradient(135deg,#14143a,#6a4dff 55%,#ff7bd0)', passOnly: true },
  { id: 'coin-amethyst', category: 'coin', rayon: RAYON_LABELS.coin, name: 'Jeton Améthyste', description: 'Violet profond et reflets dorés.', price: 380, emoji: '🪙', value: 'linear-gradient(135deg,#d9c4ff,#8a5cf6 55%,#3a1c7a)' },
  { id: 'banner-lagoon', category: 'banner', rayon: RAYON_LABELS.banner, name: 'Bannière Lagon', description: 'Turquoise et sable chaud.', price: 480, emoji: '🏝️', value: 'linear-gradient(135deg,#3fd8d8,#2f8fe0 55%,#0d3a66)' },
  { id: 'back-ocean', category: 'cardback', rayon: RAYON_LABELS.cardback, name: 'Dos Océan', description: 'Vagues bleues et écume.', price: 420, emoji: '🌊', value: 'linear-gradient(135deg,#0d3a66,#2f8fe0 55%,#9fe8ff)' },
  { id: 'title-highroller', category: 'title', rayon: RAYON_LABELS.title, name: 'Roi des rouleaux', description: 'Pour ceux qui ne quittent jamais les machines.', price: 800, emoji: '🎰', value: 'Roi des rouleaux' },
  // Cadres
  { id: 'frame-crystal', category: 'frame', rayon: RAYON_LABELS.frame, name: 'Cadre Cristal', description: 'Un cadre de glace et de lumière.', price: 900, emoji: '💎', value: 'crystal' },  { id: 'frame-aurora', category: 'frame', rayon: RAYON_LABELS.frame, name: 'Cadre Aurore', description: 'Un cadre animé vert et violet, réservé au pass premium.', price: 0, emoji: '🖼️', value: 'aurora', passOnly: true },
  { id: 'frame-inferno', category: 'frame', rayon: RAYON_LABELS.frame, name: 'Cadre Inferno', description: 'Braises et flammes autour de l’avatar, réservé au pass premium.', price: 0, emoji: '🔥', value: 'inferno', passOnly: true },
  // Titres
  { id: 'title-season1', category: 'title', rayon: RAYON_LABELS.title, name: 'Néon Royal', description: 'Titre de la saison 1, offert au palier 10 (piste gratuite).', price: 0, emoji: '🏷️', value: 'Néon Royal', passOnly: true },
  { id: 'title-legend-pass', category: 'title', rayon: RAYON_LABELS.title, name: 'Légende du Pass', description: 'Titre ultime du pass premium, palier 30.', price: 0, emoji: '🏆', value: 'Légende du Pass', passOnly: true },
  { id: 'title-collector', category: 'title', rayon: RAYON_LABELS.title, name: 'Collectionneur d’élite', description: 'Récompense de complétion de l’album de cartes.', price: 0, emoji: '📚', value: 'Collectionneur d’élite', passOnly: true },
  { id: 'title-event', category: 'title', rayon: RAYON_LABELS.title, name: 'Champion d’événement', description: 'Récompense de la quête d’événement.', price: 0, emoji: '🎪', value: 'Champion d’événement', passOnly: true },
  { id: 'frame-ember', category: 'frame', rayon: RAYON_LABELS.frame, name: 'Cadre Braise', description: 'Lueur rougeoyante autour de l’avatar.', price: 950, emoji: '🔥', value: 'ember' },
  // Tapis de table
  { id: 'table-emerald', category: 'table', rayon: RAYON_LABELS.table, name: 'Tapis Émeraude', description: 'Vert émeraude profond.', price: 650, emoji: '💚', value: 'emerald' },  { id: 'table-ocean', category: 'table', rayon: RAYON_LABELS.table, name: 'Tapis Océan', description: 'Bleu profond pour vos tables.', price: 700, emoji: '🌊', value: 'ocean' },
  { id: 'table-sunset', category: 'table', rayon: RAYON_LABELS.table, name: 'Tapis Crépuscule', description: 'Orange et pourpre.', price: 700, emoji: '🌇', value: 'sunset', seasonal: true },
  { id: 'table-galaxy', category: 'table', rayon: RAYON_LABELS.table, name: 'Tapis Galaxie', description: 'Bleu nuit étoilé, réservé au pass premium.', price: 0, emoji: '🌌', value: 'galaxy', passOnly: true },
  // Émotes
  { id: 'emote-pass', category: 'emote', rayon: RAYON_LABELS.emote, name: 'Émotes du Pass', description: '5 émotes scintillantes, réservées au pass premium.', price: 0, emoji: '😀', value: 'pass', passOnly: true },
  // Effets de victoire
  { id: 'victory-tempest', category: 'victory', rayon: RAYON_LABELS.victory, name: 'Effet Tempête', description: 'Éclairs et pluie dorée à chaque gain, réservé au pass premium.', price: 0, emoji: '⛈️', value: 'tempest', passOnly: true },
];

/** Rayons achetables (hors objets passOnly), avec leurs objets. */
export function metaShopItem(id: string): MetaShopItem | undefined {
  return META_SHOP_ITEMS.find((i) => i.id === id);
}

export function effectivePrice(item: MetaShopItem, season: SeasonDef, now: number = Date.now()): number {
  if (item.price <= 0) return 0;
  const pct = seasonDiscount(item, season, now);
  return Math.max(1, Math.round(item.price * (1 - pct / 100)));
}

export function ownsMetaItem(owned: readonly string[], itemId: string): boolean {
  if (itemId === 'coin-gold' || itemId === 'back-classic') return true;
  return owned.includes(itemId);
}

export function buyMetaItem(
  owned: readonly string[],
  balance: number,
  itemId: string,
  season: SeasonDef,
  now: number = Date.now(),
): { ok: boolean; error?: string; price: number; owned: string[]; item?: MetaShopItem } {
  const item = metaShopItem(itemId);
  if (!item) return { ok: false, error: 'Objet introuvable.', price: 0, owned: [...owned] };
  if (item.passOnly) return { ok: false, error: 'Objet réservé au battle pass.', price: 0, owned: [...owned] };
  if (ownsMetaItem(owned, itemId)) return { ok: false, error: 'Objet déjà possédé.', price: 0, owned: [...owned] };
  const price = effectivePrice(item, season, now);
  if (balance < price) return { ok: false, error: 'Solde insuffisant.', price, owned: [...owned] };
  return { ok: true, price, owned: [...owned, itemId], item };
}

export type ShopSort = 'price-asc' | 'price-desc' | 'name' | 'new';

export interface ShopQuery {
  category?: MetaCategory | 'all' | 'owned' | 'pass';
  sort?: ShopSort;
  /** Masque les objets possédés et les objets du pass. */
  affordableOnly?: boolean;
  balance?: number;
  owned?: readonly string[];
  maxPrice?: number;
  season: SeasonDef;
  now?: number;
}

export interface ShopRow {
  item: MetaShopItem;
  price: number;
  discountPct: number;
  owned: boolean;
  affordable: boolean;
}

/** Filtre + tri de la boutique (pure, testée). */
export function filterShop(q: ShopQuery): ShopRow[] {
  const now = q.now ?? Date.now();
  const owned = q.owned ?? [];
  let rows: ShopRow[] = META_SHOP_ITEMS.filter((item) => {
    if (q.category === 'all' || q.category === undefined) return !item.passOnly;
    if (q.category === 'owned') return !item.passOnly && ownsMetaItem(owned, item.id);
    if (q.category === 'pass') return !!item.passOnly;
    return item.category === q.category && !item.passOnly;
  }).map((item) => {
    const price = effectivePrice(item, q.season, now);
    const discountPct = item.price > 0 ? seasonDiscount(item, q.season, now) : 0;
    return { item, price, discountPct, owned: ownsMetaItem(owned, item.id), affordable: q.balance === undefined || ownsMetaItem(owned, item.id) || price <= q.balance };
  });
  if (q.maxPrice !== undefined) rows = rows.filter((r) => r.price <= (q.maxPrice as number));
  if (q.affordableOnly) rows = rows.filter((r) => !r.owned && (q.balance === undefined || r.price <= q.balance));
  const sort = q.sort ?? 'price-asc';
  rows.sort((a, b) => {
    if (sort === 'price-desc') return b.price - a.price;
    if (sort === 'name') return a.item.name.localeCompare(b.item.name, 'fr');
    if (sort === 'new') return Number(!!b.item.seasonal) - Number(!!a.item.seasonal) || a.item.price - b.item.price;
    return a.price - b.price;
  });
  return rows;
}

/** Aperçu d’un objet (couleur/dégradé/libellé) — utilisé par la modale d’aperçu avant achat. */
export interface ShopPreview {
  title: string;
  subtitle: string;
  swatch: string;
  kind: MetaCategory;
}

export function previewItem(item: MetaShopItem): ShopPreview {
  const swatch = item.category === 'title' ? 'linear-gradient(135deg,#2a2214,#e7b64a)' : item.value.startsWith('linear-gradient') ? item.value : 'linear-gradient(135deg,#2b2440,#8a6f2a)';
  return { title: item.name, subtitle: item.description, swatch, kind: item.category };
}

export { PASS_EXCLUSIVE_ITEMS };
