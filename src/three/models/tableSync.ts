import * as THREE from 'three';
import type { BaccaratRoundResult } from '../../games/baccarat';
import type { BlackjackRound, Card } from '../../games/blackjack';
import type { PokerHand } from '../../games/poker';
import { shop39ChipColor } from '../../games/phase39/shop39Store';
import { useGameStore } from '../../game/store';

/**
 * Phase 47 — synchronisation des cartes et jetons 3D des tables (blackjack, baccarat, poker).
 * Déclenche aussi les animations du croupier : distribution (dealT), ramassage (collectT)
 * et poussette des jetons (pushT).
 */

const TABLE_TOP = 0.925;
const DEAL_TIME = 0.72;
const COLLECT_TIME = 0.85;
export const POKER_SEAT_POS: ReadonlyArray<{ x: number; z: number }> = [
  { x: 0, z: 0.66 },
  { x: -0.88, z: 0.36 },
  { x: -0.46, z: -0.78 },
  { x: 0.46, z: -0.78 },
  { x: 0.88, z: 0.36 },
];
/** Étape 8 — écart entre les deux cartes du joueur (0,30 m de large : pas de chevauchement). */
export const POKER_HOLE_SPACING = 0.17;
/** Étape 8 — écart entre les cartes du tableau (0,30 m de large : 0,01 m de marge). */
export const POKER_BOARD_SPACING = 0.31;
/** Étape 8 — tableau centré devant le pot, au-dessus du HUD dans les deux vues. */
export const POKER_BOARD_Z = 0.14;
/** Étape 8 — pot placé derrière le tableau (côté croupier). */
export const POKER_POT_Z = -0.42;
/** Étape 10 — rayon d'un jeton du pot (m) et agrandissement en qualité faible. */
export const POKER_POT_CHIP_RADIUS = 0.058;
export const POKER_POT_LOW_SCALE = 1.45;
/** Lot 11 — cartes du joueur franchement devant lui, près du bord du tapis côté joueur. */
export const POKER_SELF_CARD_Z = 0.92;
/**
 * Lot 11 — emplacement des piles de mise de chaque siège, hors des cartes du tableau,
 * des cartes du joueur et du pot dans les deux vues (dessus et siège).
 */
export const POKER_BET_SPOTS: ReadonlyArray<{ x: number; z: number }> = [
  { x: 0.62, z: 0.92 },
  { x: -1.06, z: 0.44 },
  { x: -0.56, z: -0.95 },
  { x: 0.56, z: -0.95 },
  { x: 1.06, z: 0.44 },
];
export function pokerBetSpot(seat: number): { x: number; z: number } {
  return POKER_BET_SPOTS[seat] ?? POKER_BET_SPOTS[0]!;
}
/** Étape 8 — décalage latéral des cartes des sièges 1 et 4 pour ne pas toucher le tableau. */
const POKER_SIDE_CARD_SHIFT = 0.06;

/**
 * Lot 16 — positions des cartes d'un siège : chaque joueur (masqué ou révélé) a
 * deux cartes petites devant son siège, côte à côte (ou légèrement décalées pour
 * les sièges latéraux), sans chevauchement ni collision avec le tableau. Le
 * joueur local garde ses deux cartes face visible.
 */
export function pokerCardPositions(seat: number, _revealed = false): Array<{ x: number; z: number }> {
  const pos = POKER_SEAT_POS[seat] ?? POKER_SEAT_POS[0]!;
  if (seat === 0) {
    return [-POKER_HOLE_SPACING, POKER_HOLE_SPACING].map((dx) => ({ x: pos.x + dx, z: POKER_SELF_CARD_Z }));
  }
  const side = Math.abs(pos.x) > 0.6;
  const ax = side ? pos.x + Math.sign(pos.x) * POKER_SIDE_CARD_SHIFT : pos.x;
  if (side) return [{ x: ax, z: pos.z - 0.22 }, { x: ax, z: pos.z + 0.22 }];
  return [{ x: ax - POKER_HOLE_SPACING, z: pos.z }, { x: ax + POKER_HOLE_SPACING, z: pos.z }];
}

export interface CardSlot {
  mesh: THREE.Mesh;
  front: THREE.MeshBasicMaterial;
  back: THREE.MeshBasicMaterial;
  card: Card;
  hidden: boolean;
  x: number;
  z: number;
  phase: 'wait' | 'waitflip' | 'fly' | 'flip' | 'idle';
  t: number;
  delay: number;
  from: THREE.Vector3;
  to: THREE.Vector3;
  flipped: boolean;
}

interface FlyingChip {
  mesh: THREE.Mesh;
  from: THREE.Vector3;
  to: THREE.Vector3;
  t: number;
  delay: number;
  duration: number;
  lift: number;
}

const CHIP_COLORS: Record<number, number> = {
  5: 0xc8102e, 10: 0x1d4ed8, 20: 0x0f8a3c, 25: 0x1d4ed8, 40: 0x0f8a3c,
  50: 0xd4a53a, 100: 0x111114, 200: 0xd4a53a, 250: 0x111114, 500: 0x7a1fa2,
};
function chipColorFor(amount: number): number {
  let base: number;
  if (CHIP_COLORS[amount] !== undefined) base = CHIP_COLORS[amount] as number;
  else if (amount >= 500) base = 0x7a1fa2;
  else if (amount >= 100) base = 0x111114;
  else if (amount >= 50) base = 0xd4a53a;
  else if (amount >= 20) base = 0x0f8a3c;
  else base = 0xc8102e;
  return shop39ChipColor(amount, base);
}

export interface TableSyncHost {
  activeGroup: THREE.Group | null;
  activeKind: 'roulette' | 'blackjack' | 'baccarat' | 'poker' | 'craps' | null;
  cards: CardSlot[];
  cardByKey: Map<string, CardSlot>;
  chips: THREE.Mesh[];
  flying: FlyingChip[];
  pokerBots: Array<{ seat: number; gesture: number; lastBet: number; folded: boolean; out: boolean; turn: boolean; winner: boolean }>;
  lastBjSettled: boolean;
  lastPokerComplete: boolean;
  lastSeatBets: number[];
  lastHandKey: number | null;
  dealT: number;
  collectT: number;
  pushT: number;
  /** Geste de paiement des jetons (optionnel : les hôtes sans ce champ restent compatibles). */
  payT?: number;
  cardGeo: THREE.PlaneGeometry;
  chipGeo: THREE.CylinderGeometry;
  backMat: THREE.MeshBasicMaterial;
  shoePos: THREE.Vector3;
  frontMat(card: Card): THREE.MeshBasicMaterial;
  chipMat(color: number): THREE.MeshStandardMaterial;
  clearCards(): void;
  clearChips(): void;
}

export function syncBlackjack(h: TableSyncHost, round: BlackjackRound | null): void {
if (!h.activeGroup || h.activeKind !== 'blackjack') return;
if (!round) {
if (h.cards.length > 0) h.collectT = Math.max(h.collectT, COLLECT_TIME);
h.clearCards();
h.lastBjSettled = false;
return;
}
if (round.phase !== 'settled' && h.lastBjSettled) h.collectT = Math.max(h.collectT, COLLECT_TIME);
if (round.phase === 'settled' && !h.lastBjSettled) {
h.pushT = Math.max(h.pushT, 0.95);
if (round.totalReturned > round.totalStaked && h.payT !== undefined) h.payT = Math.max(h.payT, 0.9);
}
h.lastBjSettled = round.phase === 'settled';
const desired = new Map<string, { card: Card; hidden: boolean; x: number; z: number }>();
round.dealer.forEach((card, i) => {
desired.set(`d-${i}`, { card, hidden: i === 1 && round.holeHidden, x: -0.48 + i * 0.3, z: -0.44 });
});
const handCount = round.hands.length;
round.hands.forEach((hand, hi) => {
const center = (hi - (handCount - 1) / 2) * 1.0;
const len = hand.cards.length;
const spacing = len > 3 ? 0.16 : 0.32;
hand.cards.forEach((card, i) => {
const x = center + (i - (len - 1) / 2) * spacing;
desired.set(`p-${hi}-${i}`, { card, hidden: false, x, z: 0.56 });
});
});
reconcileCards(h, desired);
}
export function syncBaccarat(h: TableSyncHost, round: BaccaratRoundResult | null, fresh = false): void {
if (!h.activeGroup || h.activeKind !== 'baccarat') return;
if (!round) {
if (h.cards.length > 0) h.collectT = Math.max(h.collectT, COLLECT_TIME);
h.clearCards();
return;
}
// Lot 50 — nouvelle donate : on retire toujours les cartes de la main précédente
// avant de poser celles de la nouvelle main (aucune carte fantôme, animation rejouée).
if (fresh && h.cards.length > 0) {
h.collectT = Math.max(h.collectT, COLLECT_TIME);
h.clearCards();
}
if (round.player.length === 0 && round.banker.length === 0 && h.cards.length > 0) h.collectT = Math.max(h.collectT, COLLECT_TIME);
const desired = new Map<string, { card: Card; hidden: boolean; x: number; z: number }>();
round.player.forEach((card, i) => {
desired.set(`bp-${i}`, { card, hidden: false, x: -0.62 + i * 0.31, z: 0.5 });
});
round.banker.forEach((card, i) => {
desired.set(`bb-${i}`, { card, hidden: false, x: -0.9 + i * 0.31, z: -0.5 });
});
reconcileCards(h, desired);
}
export function syncPoker(h: TableSyncHost, hand: PokerHand | null): void {
if (!h.activeGroup || h.activeKind !== 'poker') return;
if (!hand) {
if (h.cards.length > 0) h.collectT = Math.max(h.collectT, COLLECT_TIME);
h.lastHandKey = null;
h.clearCards();
h.clearChips();
return;
}
const handKey = hand.handNumber;
if (h.lastHandKey !== null && h.lastHandKey !== handKey && h.cards.length > 0) {
h.collectT = Math.max(h.collectT, COLLECT_TIME);
}
h.lastHandKey = handKey;
const desired = new Map<string, { card: Card; hidden: boolean; x: number; z: number }>();
hand.community.forEach((card, i) => {
const offset = (i - (hand.community.length - 1) / 2) * POKER_BOARD_SPACING;
desired.set(`c-${handKey}-${i}`, { card, hidden: false, x: offset, z: POKER_BOARD_Z });
});
const reveal = new Set(hand.outcome?.reveal ?? []);
hand.players.forEach((p, seat) => {
const isRevealed = seat === 0 || reveal.has(seat);
const slots = pokerCardPositions(seat, isRevealed);
p.cards.forEach((card, j) => {
// Lot 16 : deux cartes devant chaque siège, masquées tant que l'adversaire n'est pas dévoilé.
const slot = slots[j] ?? slots[slots.length - 1]!;
desired.set(`h-${handKey}-${seat}-${j}`, { card, hidden: seat !== 0 && !isRevealed, x: slot.x, z: slot.z });
});
});
reconcileCards(h, desired);
h.clearChips();
const pot = hand.players.reduce((sum, p) => sum + p.totalBet, 0);
const mat = h.chipMat(chipColorFor(Math.max(20, pot)));
// Étape 8 : en qualité faible, un seul jeton de pot et pas de piles de mise (budget < 60 appels).
const lowQ = useGameStore.getState().quality === 'low';
const potStack = lowQ ? 1 : Math.min(7, Math.max(1, Math.round(pot / 40)));
for (let k = 0; k < potStack; k++) {
const chip = new THREE.Mesh(h.chipGeo, mat);
chip.position.set(0.05 + (k % 2) * 0.04, TABLE_TOP + 0.012 + k * 0.026, POKER_POT_Z);
// Qualité faible : un seul jeton de pot, légèrement agrandi pour rester lisible.
if (lowQ) chip.scale.setScalar(POKER_POT_LOW_SCALE);
h.activeGroup.add(chip);
h.chips.push(chip);
}
const complete = hand.phase === 'complete';
hand.players.forEach((p) => {
const prev = h.lastSeatBets[p.index] ?? 0;
if (p.bet > prev && !complete) {
const source = pokerBetSpot(p.index);
const n = Math.min(4, Math.max(1, Math.round((p.bet - prev) / 40)));
for (let k = 0; k < n; k++) {
spawnFlyingChip(h, 
chipColorFor(Math.max(20, p.bet)),
new THREE.Vector3(source.x, TABLE_TOP + 0.03, source.z),
new THREE.Vector3(0.05 + (k % 2) * 0.04, TABLE_TOP + 0.012 + (potStack + k) * 0.024, POKER_POT_Z),
k * 0.07,
0.55,
);
}
}
});
h.lastSeatBets = hand.players.map((p) => p.bet);
for (const bot of h.pokerBots) {
const p = hand.players[bot.seat];
if (!p) continue;
if (p.bet > bot.lastBet && !complete) bot.gesture = 0.7;
bot.lastBet = p.bet;
bot.folded = p.folded;
bot.out = p.out;
bot.turn = hand.phase === 'betting' && hand.toAct === p.index;
bot.winner = complete && (hand.outcome?.winnings[p.index] ?? 0) > 0;
}
if (!lowQ) for (const p of hand.players) {
if (p.bet <= 0) continue;
const spot = pokerBetSpot(p.index);
const stack = Math.min(4, Math.max(1, Math.round(p.bet / 40)));
const m = h.chipMat(chipColorFor(Math.max(20, p.bet)));
for (let k = 0; k < stack; k++) {
const chip = new THREE.Mesh(h.chipGeo, m);
chip.position.set(spot.x, TABLE_TOP + 0.014 + k * 0.026, spot.z);
h.activeGroup.add(chip);
h.chips.push(chip);
}
}
if (complete && !h.lastPokerComplete && hand.outcome) {
h.pushT = Math.max(h.pushT, 1.0);
const entries = Object.entries(hand.outcome.winnings).filter(([, amount]) => amount > 0);
if (entries.length > 0 && h.payT !== undefined) h.payT = Math.max(h.payT, 0.9);
entries.forEach(([idx], w) => {
const winner = hand.players[Number(idx)];
const dest = pokerBetSpot(winner ? winner.index : 0);
const stack = Math.min(8, potStack);
for (let k = 0; k < stack; k++) {
spawnFlyingChip(h, 
chipColorFor(Math.max(20, pot)),
new THREE.Vector3(0.05, TABLE_TOP + 0.02 + k * 0.024, POKER_POT_Z),
new THREE.Vector3(dest.x + (k % 2) * 0.045, TABLE_TOP + 0.02 + (k % 3) * 0.026, dest.z),
w * 0.18 + k * 0.055,
0.62,
);
}
});
}
h.lastPokerComplete = complete;
}
function spawnFlyingChip(h: TableSyncHost, color: number, from: THREE.Vector3, to: THREE.Vector3, delay: number, duration: number): void {
if (!h.activeGroup) return;
const mesh = new THREE.Mesh(h.chipGeo, h.chipMat(color));
mesh.position.copy(from);
mesh.castShadow = false;
h.activeGroup.add(mesh);
h.flying.push({
mesh,
from: from.clone(),
to: to.clone(),
t: 0,
delay,
duration: Math.max(0.2, duration),
lift: 0.16 + Math.max(0, delay) * 0.1,
});
}
export function reconcileCards(h: TableSyncHost, desired: Map<string, { card: Card; hidden: boolean; x: number; z: number }>): void {
if (!h.activeGroup) return;
const seen = new Set<string>();
let newIndex = 0;
let revealIndex = 0;
for (const [key, want] of desired) {
seen.add(key);
const existing = h.cardByKey.get(key);
if (existing) {
const cardChanged = existing.card.rank !== want.card.rank || existing.card.suit !== want.card.suit;
if (cardChanged) {
existing.card = want.card;
existing.front = h.frontMat(want.card);
}
if (existing.hidden && !want.hidden) {
existing.hidden = false;
existing.phase = 'waitflip';
existing.delay = 0.08 + revealIndex * 0.16;
revealIndex += 1;
existing.t = 0;
existing.flipped = false;
existing.mesh.material = existing.back;
} else if (!existing.hidden && want.hidden) {
existing.hidden = true;
existing.mesh.material = existing.back;
existing.mesh.rotation.x = Math.PI / 2;
existing.phase = 'idle';
existing.t = 0;
existing.flipped = false;
} else if (!want.hidden && cardChanged) {
existing.mesh.material = existing.front;
existing.mesh.rotation.x = -Math.PI / 2;
existing.phase = 'idle';
existing.t = 0;
existing.flipped = true;
} else if (want.hidden) {
existing.mesh.material = existing.back;
}
existing.x = want.x;
existing.z = want.z;
existing.to.set(want.x, existing.to.y, want.z);
if (existing.phase === 'idle') {
existing.mesh.position.copy(existing.to);
existing.mesh.scale.setScalar(1);
existing.mesh.rotation.x = existing.hidden ? Math.PI / 2 : -Math.PI / 2;
}
continue;
}
const front = h.frontMat(want.card);
const mesh = new THREE.Mesh(h.cardGeo, want.hidden ? h.backMat : front);
mesh.renderOrder = 3;
const from = h.shoePos.clone();
from.x += newIndex * 0.012;
const to = new THREE.Vector3(want.x, TABLE_TOP + 0.012 + newIndex * 0.0015, want.z);
mesh.position.copy(from);
mesh.rotation.x = Math.PI / 2;
mesh.scale.setScalar(0.75);
h.activeGroup.add(mesh);
const slot: CardSlot = {
mesh,
front,
back: h.backMat,
card: want.card,
hidden: want.hidden,
x: want.x,
z: want.z,
phase: 'wait',
t: 0,
delay: newIndex * 0.13,
from,
to,
flipped: false,
};
h.cards.push(slot);
h.cardByKey.set(key, slot);
newIndex += 1;
}
if (newIndex > 0) h.dealT = Math.max(h.dealT, DEAL_TIME);
for (let i = h.cards.length - 1; i >= 0; i--) {
const slot = h.cards[i] as CardSlot;
const key = [...h.cardByKey.entries()].find(([, s]) => s === slot)?.[0];
if (key && !seen.has(key)) {
h.activeGroup.remove(slot.mesh);
h.cardByKey.delete(key);
h.cards.splice(i, 1);
}
}
}
