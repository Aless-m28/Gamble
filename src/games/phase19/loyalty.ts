/**
 * Phase 19 — Progression du joueur dans le casino (monnaie virtuelle).
 * Niveau basé sur les Royal Chips joués, paliers avec titres, prime
 * quotidienne croissante, jetons de fidélité échangeables contre des
 * cosmétiques ou des parties gratuites. Fonctions pures, testées.
 */
export interface LoyaltyTier {
  id: string;
  minWagered: number;
  fr: string;
  en: string;
  icon: string;
  color: string;
}

export const LOYALTY_TIERS: readonly LoyaltyTier[] = [
  { id: 'nouveau', minWagered: 0, fr: 'Nouveau venu', en: 'Newcomer', icon: '🎲', color: '#8fa8c8' },
  { id: 'habitue', minWagered: 1_000, fr: 'Habitué', en: 'Regular', icon: '🎩', color: '#39c98a' },
  { id: 'confirme', minWagered: 5_000, fr: 'Habitué confirmé', en: 'Seasoned regular', icon: '🃏', color: '#5b9dff' },
  { id: 'high-roller', minWagered: 20_000, fr: 'High roller', en: 'High roller', icon: '💎', color: '#a78bfa' },
  { id: 'vip', minWagered: 100_000, fr: 'VIP Royal', en: 'Royal VIP', icon: '👑', color: '#e7b64a' },
  { id: 'legende', minWagered: 500_000, fr: 'Légende du casino', en: 'Casino legend', icon: '🏆', color: '#ff7b54' },
];

export const LOYALTY_MAX_LEVEL = 50;

export function sanitizeWagered(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0 ? Math.floor(value) : 0;
}

/** Palier courant selon les Royal Chips joués au total. */
export function tierForWagered(wagered: number): LoyaltyTier {
  const w = sanitizeWagered(wagered);
  let current = LOYALTY_TIERS[0] as LoyaltyTier;
  for (const tier of LOYALTY_TIERS) if (w >= tier.minWagered) current = tier;
  return current;
}

export function nextTier(wagered: number): LoyaltyTier | null {
  const w = sanitizeWagered(wagered);
  const current = tierForWagered(w);
  const idx = LOYALTY_TIERS.findIndex((t) => t.id === current.id);
  return LOYALTY_TIERS[idx + 1] ?? null;
}

/** Minimum de Royal Chips joués pour atteindre le niveau n (niveau 1 = 0). */
export function wageredForLevel(level: number): number {
  const n = Math.max(1, Math.min(LOYALTY_MAX_LEVEL, Math.floor(level)));
  return (n - 1) * (n - 1) * 100;
}

/** Niveau (1 à 50) déduit des Royal Chips joués : 100 → niv. 2, 400 → 3, 1 000 → 4, 10 000 → 11. */
export function levelFromWagered(wagered: number): number {
  const w = sanitizeWagered(wagered);
  const raw = 1 + Math.floor(Math.sqrt(w / 100));
  return Math.max(1, Math.min(LOYALTY_MAX_LEVEL, raw));
}

export function levelProgressFromWagered(wagered: number): { level: number; into: number; need: number; ratio: number } {
  const w = sanitizeWagered(wagered);
  const level = levelFromWagered(w);
  const base = wageredForLevel(level);
  const cap = wageredForLevel(LOYALTY_MAX_LEVEL);
  if (level >= LOYALTY_MAX_LEVEL) return { level, into: w - base, need: 0, ratio: 1 };
  const next = wageredForLevel(level + 1);
  const into = Math.max(0, w - base);
  const need = next - base;
  return { level, into, need, ratio: need > 0 ? Math.min(1, into / need) : 1, ...(cap ? {} : {}) };
}

/** Prime quotidienne qui augmente avec le niveau (en Royal Chips virtuels). */
export function dailyPrimeForLevel(level: number): number {
  const n = Math.max(1, Math.min(LOYALTY_MAX_LEVEL, Math.floor(level)));
  return 100 + (n - 1) * 25 + Math.floor((n - 1) / 5) * 50;
}

/** Jetons de fidélité gagnés : 1 par 100 RC joués. */
export function loyaltyPointsEarned(wagered: number): number {
  return Math.floor(sanitizeWagered(wagered) / 100);
}

export type LoyaltyShopCategory = 'cosmetic' | 'freeplay';

export interface LoyaltyShopItem {
  id: string;
  category: LoyaltyShopCategory;
  nameFr: string;
  nameEn: string;
  cost: number;
  descFr: string;
  descEn: string;
  /** Identifiant d'objet cosmétique du profil, le cas échéant. */
  grantItemId?: string;
  /** Montant de partie gratuite crédité (Royal Chips virtuels), le cas échéant. */
  grantChips?: number;
  icon: string;
}

export const LOYALTY_SHOP: readonly LoyaltyShopItem[] = [
  { id: 'loy-frame-neon', category: 'cosmetic', nameFr: 'Cadre Néon Royal', nameEn: 'Royal Neon frame', cost: 60, descFr: 'Cadre de profil néon lumineux.', descEn: 'Glowing neon profile frame.', grantItemId: 'frame-neon', icon: '🖼️' },
  { id: 'loy-title-hall', category: 'cosmetic', nameFr: 'Titre Légende du Hall', nameEn: 'Hall Legend title', cost: 100, descFr: 'Titre prestigieux affiché sur votre profil.', descEn: 'Prestigious title shown on your profile.', grantItemId: 'title-hall', icon: '🎖️' },
  { id: 'loy-table-bordeaux', category: 'cosmetic', nameFr: 'Tapis Bordeaux royal', nameEn: 'Royal Bordeaux felt', cost: 70, descFr: 'Tapis de table bordeaux profond.', descEn: 'Deep bordeaux table felt.', grantItemId: 'table-bordeaux', icon: '🟥' },
  { id: 'loy-freeplay-100', category: 'freeplay', nameFr: 'Partie gratuite 100 RC', nameEn: '100 RC free play', cost: 40, descFr: 'Crédite 100 RC virtuels pour jouer librement.', descEn: 'Credits 100 virtual RC for free play.', grantChips: 100, icon: '🎟️' },
  { id: 'loy-freeplay-250', category: 'freeplay', nameFr: 'Partie gratuite 250 RC', nameEn: '250 RC free play', cost: 90, descFr: 'Crédite 250 RC virtuels pour jouer librement.', descEn: 'Credits 250 virtual RC for free play.', grantChips: 250, icon: '🎟️' },
];

export function loyaltyShopItem(id: string): LoyaltyShopItem | undefined {
  return LOYALTY_SHOP.find((i) => i.id === id);
}

/** Points disponibles = points gagnés − points dépensés (jamais négatif). */
export function loyaltyAvailable(wagered: number, spent: number): number {
  return Math.max(0, loyaltyPointsEarned(wagered) - Math.max(0, Math.floor(spent || 0)));
}

export function canBuyLoyaltyItem(id: string, wagered: number, spent: number, owned: readonly string[] = []): { ok: boolean; error?: string; item?: LoyaltyShopItem } {
  const item = loyaltyShopItem(id);
  if (!item) return { ok: false, error: 'Objet introuvable.' };
  if (owned.includes(id)) return { ok: false, error: 'Objet déjà obtenu.', item };
  if (loyaltyAvailable(wagered, spent) < item.cost) return { ok: false, error: 'Jetons de fidélité insuffisants.', item };
  return { ok: true, item };
}

export function localDayKey(at: number = Date.now()): string {
  const d = new Date(at);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function canClaimDailyPrime(lastClaimDay: string | null, now: number = Date.now()): boolean {
  return lastClaimDay !== localDayKey(now);
}

export function formatPlayTime(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  if (h > 0) return `${h}h ${String(m).padStart(2, '0')}m`;
  if (m > 0) return `${m}m ${String(sec).padStart(2, '0')}s`;
  return `${sec}s`;
}
