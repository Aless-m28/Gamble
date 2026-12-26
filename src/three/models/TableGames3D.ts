import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { BaccaratRoundResult } from '../../games/baccarat';
import type { BlackjackRound, Card } from '../../games/blackjack';
import type { PokerHand } from '../../games/poker';
import { ROULETTE_WHEEL_ORDER, type RouletteBet } from '../../games/roulette';
import { createCardTexture, createDiceFaceTexture, createPlayingCardTexture } from '../materials/roomTextures';
import { shop39CardBack, shop39ChipColor, shop39Dice } from '../../games/phase39/shop39Store';
import type { RouletteSpin } from '../scenes/rooms/props';
import { useGameStore } from '../../game/store';
import { useTableStore } from '../../games/tableStore';
import { buildSegmentedCharacter, type SegmentedCharacter, type SegmentedLook } from './SegmentedCharacter';
import { animateDealer, animatePokerBots, animateRoulettePunter, type TableAnimHost } from './tableCharacterAnim';
import { reconcileCards, syncBlackjack, syncBaccarat, syncPoker, type CardSlot, type TableSyncHost } from './tableSync';
import type { StudRenderState } from '../../games/stud/studTableStore';
import type { CercleRenderState } from '../../games/cercle/cercleTableStore';
import { POKER_SEAT_POS, POKER_HOLE_SPACING, POKER_BOARD_SPACING, POKER_BOARD_Z, POKER_POT_Z, POKER_POT_CHIP_RADIUS, POKER_POT_LOW_SCALE, POKER_SELF_CARD_Z, POKER_BET_SPOTS, pokerBetSpot, pokerCardPositions } from './tableSync';
import { animCounters } from '../../game/perf/animCounters';
export { POKER_SEAT_POS, POKER_HOLE_SPACING, POKER_BOARD_SPACING, POKER_BOARD_Z, POKER_POT_Z, POKER_POT_CHIP_RADIUS, POKER_POT_LOW_SCALE, POKER_SELF_CARD_Z, POKER_BET_SPOTS, pokerBetSpot, pokerCardPositions };
const BOT_LOOKS: readonly SegmentedLook[] = ['navy', 'dress', 'burgundy', 'shirt'];
export interface RouletteRef extends RouletteSpin {
tableId?: string;
group?: THREE.Group;
wheel?: THREE.Group;
radius?: number;
}
interface RouletteAnim {
ref: RouletteRef;
spinning: boolean;
t: number;
duration: number;
startRotor: number;
targetRotor: number;
resultIndex: number;
ballStart: number;
kLand: number;
ballTurns: number;
landOffset: number;
landRadius: number;
onDone: (() => void) | null;
}
const ROULETTE_TWO_PI = Math.PI * 2;
const ROULETTE_MARKER_ANGLE = Math.PI / 2;
export const ROULETTE_POCKET_RATIO = 0.78;
export const ROULETTE_POCKET_Y = 0.236;
export function roulettePocketAngle(index: number): number {
const step = ROULETTE_TWO_PI / ROULETTE_WHEEL_ORDER.length;
return -Math.PI / 2 + (index + 0.5) * step;
}
function wrapAngle(a: number): number {
return Math.atan2(Math.sin(a), Math.cos(a));
}
const TABLE_TOP = 0.925;
const CRAPS_FELT = 0.904;
const DIE_HALF = 0.15;
const DICE_REST_EULER: Record<number, [number, number, number]> = {
1: [0, 0, 0],
2: [-Math.PI / 2, 0, 0],
3: [0, 0, Math.PI / 2],
4: [0, 0, -Math.PI / 2],
5: [Math.PI / 2, 0, 0],
6: [Math.PI, 0, 0],
};
interface CrapsAnim {
t: number;
duration: number;
die1: THREE.Mesh;
die2: THREE.Mesh;
from1: THREE.Vector3;
from2: THREE.Vector3;
to1: THREE.Vector3;
to2: THREE.Vector3;
e1: [number, number, number];
e2: [number, number, number];
onDone: (() => void) | null;
running: boolean;
}
interface FlyingChip {
mesh: THREE.Mesh;
from: THREE.Vector3;
to: THREE.Vector3;
t: number;
delay: number;
duration: number;
lift: number;
/** Lot 10 : inclinaison vers la caméra (les jetons de paiement restent face visible). */
tilt?: number;
}
interface PokerBotRig {
rig: SegmentedCharacter;
seat: number;
gesture: number;
lastBet: number;
folded: boolean;
out: boolean;
turn: boolean;
winner: boolean;
}
function easeOutCubic(t: number): number {
return 1 - Math.pow(1 - t, 3);
}
function easeInOut(t: number): number {
return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
}
const CHIP_COLORS: Record<number, number> = {
5: 0xc8102e,
10: 0x1d4ed8,
20: 0x0f8a3c,
25: 0x1d4ed8,
40: 0x0f8a3c,
50: 0xd4a53a,
100: 0x111114,
200: 0xd4a53a,
250: 0x111114,
500: 0x7a1fa2,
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
function rouletteChipPosition(bet: RouletteBet): { x: number; z: number } {
const numberPos = (n: number): { x: number; z: number } => {
if (n === 0) return { x: -1.48, z: -0.2 };
const col = Math.floor((n - 1) / 3);
const row = (n - 1) % 3;
return { x: -1.34 + col * 0.145, z: -0.52 + row * 0.19 };
};
switch (bet.type) {
case 'red':
return { x: -1.15, z: 0.4 };
case 'black':
return { x: -0.98, z: 0.4 };
case 'odd':
return { x: -0.66, z: 0.4 };
case 'even':
return { x: -0.49, z: 0.4 };
case 'low':
return { x: -1.34, z: 0.4 };
case 'high':
return { x: -0.3, z: 0.4 };
case 'dozen': {
const avg = bet.numbers.reduce((s, n) => s + n, 0) / Math.max(1, bet.numbers.length);
return { x: -1.34 + (Math.floor((avg - 1) / 3) + 0.5) * 0.145, z: 0.17 };
}
case 'column': {
const avgRow = bet.numbers.reduce((s, n) => s + ((n - 1) % 3), 0) / Math.max(1, bet.numbers.length);
return { x: -0.36, z: -0.52 + avgRow * 0.19 };
}
default: {
let sx = 0;
let sz = 0;
for (const n of bet.numbers) {
const p = numberPos(n);
sx += p.x;
sz += p.z;
}
const len = Math.max(1, bet.numbers.length);
const jitter = (bet.numbers[0] ?? 1) * 0.013;
return { x: sx / len + jitter, z: sz / len + jitter * 0.6 };
}
}
}
export class TableGames3D {
readonly group = new THREE.Group();
private readonly cardGeo = new THREE.PlaneGeometry(0.3, 0.42);
private readonly chipGeo = new THREE.CylinderGeometry(POKER_POT_CHIP_RADIUS, POKER_POT_CHIP_RADIUS, 0.024, 18);
private readonly backTex: THREE.CanvasTexture;
private readonly backMat: THREE.MeshBasicMaterial;
private readonly frontMats = new Map<string, THREE.MeshBasicMaterial>();
private readonly chipMats = new Map<number, THREE.MeshStandardMaterial>();
private activeTableId: string | null = null;
private activeKind: 'roulette' | 'blackjack' | 'baccarat' | 'poker' | 'craps' | 'threecard' | 'letitride' | 'caribbeanstud' | 'casinowar' | null = null;
private activeGroup: THREE.Group | null = null;
private hiddenStatics: THREE.Object3D[] = [];
private cards: CardSlot[] = [];
private cardByKey = new Map<string, CardSlot>();
private chips: THREE.Mesh[] = [];
private shoePos = new THREE.Vector3(0.72, TABLE_TOP + 0.06, -0.4);
private rouletteIdle = 0;
private roulette: RouletteAnim | null = null;
private craps: CrapsAnim | null = null;
private dealerRig: SegmentedCharacter | null = null;
private greetT = 0;
private payT = 0;
private punterRig: SegmentedCharacter | null = null;
private punterT = 0;
private punterMood: 'idle' | 'bet' | 'watch' | 'win' | 'lose' = 'idle';
private rouletteWatching = false;
private rouletteWon = false;
private tableClock = 0;
private dealT = 0;
private collectT = 0;
private lastHandKey: number | null = null;
private pushT = 0;
private lastBjSettled = false;
private pokerBots: PokerBotRig[] = [];
private botClock = 0;
private shuffleT = 0;
private shuffleA: THREE.Mesh | null = null;
private shuffleB: THREE.Mesh | null = null;
private flying: FlyingChip[] = [];
private lastPokerComplete = false;
private lastSeatBets: number[] = [];
private lastPaidToken = -1;
private studRoundKey: number | null = null;
private studLastSettled = false;
private cercleRoundKey: number | null = null;
private cercleLastSettled = false;
private readonly diceFaces: THREE.MeshStandardMaterial[];
private roulettes: RouletteRef[];
findTableRoot: (tableId: string) => THREE.Object3D | null = () => null;
constructor(roulettes: RouletteRef[]) {
this.roulettes = roulettes;
this.group.name = 'TableGames3D';
this.backTex = createCardTexture('back', shop39CardBack() ?? undefined);
this.backMat = new THREE.MeshBasicMaterial({ map: this.backTex, side: THREE.DoubleSide });
const diceLook = shop39Dice() ?? undefined;
this.diceFaces = [3, 4, 1, 6, 2, 5].map(
(pips) =>
new THREE.MeshStandardMaterial({
map: createDiceFaceTexture(pips, diceLook),
roughness: 0.35,
metalness: 0,
emissive: new THREE.Color(0xfff1d6),
emissiveIntensity: 0.08,
}),
);
}
private keepAnimFields(): void {
void [this.dealT, this.collectT, this.lastHandKey, this.pushT, this.lastBjSettled, this.botClock, this.shuffleT, this.lastPokerComplete, this.lastSeatBets, this.frontMat, this.greetT, this.payT, this.punterRig, this.punterT, this.punterMood, this.rouletteWatching, this.rouletteWon];
}
refreshBoutiqueLook(): void {
this.keepAnimFields();
const nextBack = createCardTexture('back', shop39CardBack() ?? undefined);
const oldBack = this.backMat.map;
this.backMat.map = nextBack;
this.backMat.needsUpdate = true;
if (oldBack && oldBack !== nextBack) oldBack.dispose();
const diceLook = shop39Dice() ?? undefined;
const order = [3, 4, 1, 6, 2, 5];
this.diceFaces.forEach((mat, i) => {
const old = mat.map;
mat.map = createDiceFaceTexture(order[i] ?? 1, diceLook);
mat.needsUpdate = true;
if (old) old.dispose();
});
for (const m of this.chipMats.values()) m.dispose();
this.chipMats.clear();
}
get activeTable(): string | null {
return this.activeTableId;
}
get activeGame(): 'roulette' | 'blackjack' | 'baccarat' | 'poker' | 'craps' | 'threecard' | 'letitride' | 'caribbeanstud' | 'casinowar' | null {
return this.activeKind;
}
handlesRoulette(tableId: string | undefined): boolean {
return !!tableId && this.activeTableId === tableId && this.activeKind === 'roulette';
}
private frontMat(card: Card): THREE.MeshBasicMaterial {
const key = `${card.rank}${card.suit}`;
let mat = this.frontMats.get(key);
if (!mat) {
const tex = createPlayingCardTexture(card.rank, card.suit);
mat = new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide });
this.frontMats.set(key, mat);
}
return mat;
}
private chipMat(color: number): THREE.MeshStandardMaterial {
let mat = this.chipMats.get(color);
if (!mat) {
mat = new THREE.MeshStandardMaterial({ color, roughness: 0.45, metalness: 0.15, emissive: color, emissiveIntensity: 0.12 });
this.chipMats.set(color, mat);
}
return mat;
}
private clearCards(): void {
if (this.activeGroup) {
for (const slot of this.cards) this.activeGroup.remove(slot.mesh);
}
this.cards = [];
this.cardByKey.clear();
}
private clearChips(): void {
if (this.activeGroup) {
for (const chip of this.chips) this.activeGroup.remove(chip);
for (const f of this.flying) this.activeGroup.remove(f.mesh);
}
this.chips = [];
this.flying = [];
}
enter(tableId: string, kind: 'roulette' | 'blackjack' | 'baccarat' | 'poker' | 'craps' | 'threecard' | 'letitride' | 'caribbeanstud' | 'casinowar', x: number, z: number, rotY: number): void {
this.leave();
this.activeTableId = tableId;
this.activeKind = kind;
const g = new THREE.Group();
g.name = 'ActiveTableGame';
g.position.set(x, 0, z);
g.rotation.y = rotY;
this.group.add(g);
this.activeGroup = g;
const root = this.findTableRoot(tableId);
if (root) {
root.traverse((obj) => {
if ((obj.name === 'static-card' || (kind === 'craps' && obj.name === 'static-die')) && obj.visible) {
obj.visible = false;
this.hiddenStatics.push(obj);
}
});
}
if (kind === 'blackjack') this.shoePos.set(0.72, TABLE_TOP + 0.07, -0.35);
if (kind === 'baccarat') this.shoePos.set(0.9, TABLE_TOP + 0.07, -0.55);
if (kind === 'poker') this.shoePos.set(-0.78, TABLE_TOP + 0.08, -0.55);
if (kind === 'craps') this.setupCraps();
this.setupDealer(kind);
this.lastPokerComplete = false;
this.lastSeatBets = [];
this.lastBjSettled = false;
this.dealT = 0;
this.collectT = 0;
this.lastHandKey = null;
this.pushT = 0;
this.botClock = 0;
this.greetT = 0;
this.payT = 0;
this.punterT = 0;
this.punterMood = 'idle';
this.rouletteWatching = false;
this.rouletteWon = false;
this.lastPaidToken = useTableStore.getState().roundToken;
this.studRoundKey = null;
this.studLastSettled = false;
this.cercleRoundKey = null;
this.cercleLastSettled = false;
}
private setupDealer(kind: 'roulette' | 'blackjack' | 'baccarat' | 'poker' | 'craps' | 'threecard' | 'letitride' | 'caribbeanstud' | 'casinowar'): void {
if (!this.activeGroup || this.dealerRig) return;
const low = useGameStore.getState().quality === 'low';
const palette = kind === 'roulette' ? 5 : kind === 'blackjack' ? 0 : kind === 'baccarat' ? 1 : kind === 'poker' ? 3 : kind === 'threecard' || kind === 'letitride' || kind === 'caribbeanstud' ? 2 : kind === 'casinowar' ? 1 : 4;
const look: SegmentedLook = 'vest';
const rig = buildSegmentedCharacter('dealer', { palette, variant: palette, low, look, shade: 0.55 });
const dealer = rig.group;
if (kind === 'craps') {
dealer.position.set(-2.55, 0, 0.05);
dealer.rotation.y = Math.PI / 2;
} else if (kind === 'roulette') {
dealer.position.set(0, 0, -2.05);
} else if (kind === 'blackjack') {
dealer.position.set(0, 0, -1.9);
} else if (kind === 'threecard' || kind === 'caribbeanstud') {
dealer.position.set(0, 0, -1.95);
} else {
dealer.position.set(0, 0, -2.08);
}
this.activeGroup.add(dealer);
this.dealerRig = rig;
// Invitation à miser à l'entrée dans la table (tous les jeux).
this.greetT = 1.6;
if (kind === 'roulette' || kind === 'baccarat' || kind === 'craps') {
// Phase 47 (lot 8/10) : joueur présent aussi en qualité faible (version allégée),
// à la roulette, au baccara et aux craps ; il porte le geste de gain (punterRig).
const punter = buildSegmentedCharacter('bot-sit', { palette: 3, variant: 2, low, look: 'shirt', girth: 1.04, height: 0.98, shade: 0.55 });
if (kind === 'roulette') {
punter.group.position.set(-1.72, 0.02, 0.62);
punter.group.rotation.y = Math.atan2(1.72, -0.62);
} else if (kind === 'baccarat') {
punter.group.position.set(-1.55, 0.02, 0.88);
punter.group.rotation.y = Math.atan2(1.55, -0.88);
} else {
punter.group.position.set(-1.8, 0.02, 0.9);
punter.group.rotation.y = Math.atan2(1.8, -0.9);
}
this.activeGroup.add(punter.group);
this.punterRig = punter;
}
this.setupPokerBots(low);
}
private setupPokerBots(low: boolean): void {
this.pokerBots = [];
if (!this.activeGroup || this.activeKind !== 'poker') return;
for (let seat = 1; seat <= 4; seat++) {
const p = POKER_SEAT_POS[seat] ?? POKER_SEAT_POS[0]!;
const len = Math.hypot(p.x, p.z) || 1;
// Étape 7 : les adversaires sont assis sur les chaises autour de la table (rayon 2,12 m),
// buste face au tapis, leurs cartes restent posées devant eux sur le feutre.
const rx = (p.x / len) * 2.12;
const rz = (p.z / len) * 2.12;
const look: SegmentedLook = BOT_LOOKS[(seat - 1) % BOT_LOOKS.length]!;
// Phase 47 (lot 8) : en vue de dessus les bots sont petits à l'écran → version allégée
// (~11 000 triangles économisés par bot) pour rester sous le budget de 150 000 triangles.
const rig = buildSegmentedCharacter('bot-sit', {
  palette: 1 + ((seat * 2 + 1) % 7), variant: seat + 1, low: true, look, shade: 0.55,
  girth: 0.94 + ((seat * 3) % 5) * 0.03, height: 0.965 + ((seat * 2) % 4) * 0.02,
});
rig.group.position.set(rx, 0.02, rz);
rig.group.rotation.y = Math.atan2(-rx, -rz);
const parts = rig.parts;
parts.armL.rotation.set(-0.95, 0.12, -0.22);
parts.armR.rotation.set(-0.95, -0.12, 0.24);
if (parts.foreL) parts.foreL.rotation.x = -1.05;
if (parts.foreR) parts.foreR.rotation.x = -1.05;
parts.head.rotation.x = 0.12;
if (low) {
  // Étape 7 — en qualité faible, chaque adversaire est fusionné en 1 seul maillage
  // (4 draw calls au total) pour rester dans le budget 60 appels / 70 000 triangles.
  rig.group.updateWorldMatrix(true, true);
  const inv = rig.group.matrixWorld.clone().invert();
  const geos: THREE.BufferGeometry[] = [];
  let mat: THREE.Material | null = null;
  rig.group.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh || !mesh.geometry) return;
    if (!mat) mat = mesh.material as THREE.Material;
    const g = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry.clone();
    g.applyMatrix4(inv.clone().multiply(mesh.matrixWorld));
    g.deleteAttribute('uv');
    geos.push(g);
  });
  const merged = geos.length ? mergeGeometries(geos, false) : null;
  for (const g of geos) g.dispose();
  if (merged && mat) {
    const botGroup = new THREE.Group();
    botGroup.position.copy(rig.group.position);
    botGroup.rotation.copy(rig.group.rotation);
    const mesh = new THREE.Mesh(merged, mat);
    mesh.castShadow = true;
    botGroup.add(mesh);
    this.activeGroup.add(botGroup);
    const dummy = new THREE.Object3D();
    const fakeRig = {
      group: botGroup, role: 'bot-sit' as const, low: true, segments: 1,
      parts: { head: dummy, torso: dummy, armL: dummy, armR: dummy, foreL: null, foreR: null, handL: null, handR: null },
    } as unknown as SegmentedCharacter;
    this.pokerBots.push({ rig: fakeRig, seat, gesture: 0, lastBet: 0, folded: false, out: false, turn: false, winner: false });
    continue;
  }
}
this.activeGroup.add(rig.group);
this.pokerBots.push({ rig, seat, gesture: 0, lastBet: 0, folded: false, out: false, turn: false, winner: false });
}
}
shuffle(): void {
if (!this.activeGroup) return;
this.shuffleT = 1.15;
if (!this.shuffleA) {
this.shuffleA = new THREE.Mesh(this.cardGeo, this.backMat);
this.shuffleA.renderOrder = 3;
this.shuffleB = new THREE.Mesh(this.cardGeo, this.backMat);
this.shuffleB.renderOrder = 3;
this.activeGroup.add(this.shuffleA);
this.activeGroup.add(this.shuffleB);
}
const a = this.shuffleA;
const b = this.shuffleB;
if (a && b) {
// Étape 8 : en qualité faible, le paquet n'est pas dessiné (2 appels économisés, < 60 draw calls).
const lowQ = useGameStore.getState().quality === 'low';
a.visible = !lowQ;
b.visible = !lowQ;
// Étape 8 : le paquet est empilé près du croupier (plus de deux cartes qui se chevauchent à gauche du pot).
a.position.set(this.shoePos.x, TABLE_TOP + 0.02, this.shoePos.z);
b.position.set(this.shoePos.x + 0.012, TABLE_TOP + 0.024, this.shoePos.z + 0.008);
for (const m of [a, b]) {
m.rotation.set(-Math.PI / 2, 0, 0);
m.scale.set(0.8, 0.8, 0.8);
}
}
}
private setupCraps(): void {
if (!this.activeGroup) return;
const dieGeo = new RoundedBoxGeometry(0.3, 0.3, 0.3, 3, 0.04);
const mkDie = (value: number, x: number, z: number): THREE.Mesh => {
const die = new THREE.Mesh(dieGeo, this.diceFaces);
die.castShadow = true;
die.position.set(x, CRAPS_FELT + DIE_HALF, z);
const e = DICE_REST_EULER[value] ?? DICE_REST_EULER[1]!;
die.rotation.set(e[0], e[1], e[2]);
this.activeGroup?.add(die);
return die;
};
const die1 = mkDie(1, 0.55, 0.16);
const die2 = mkDie(6, 0.95, -0.2);
this.craps = {
t: 0,
duration: 0,
die1,
die2,
from1: die1.position.clone(),
from2: die2.position.clone(),
to1: new THREE.Vector3(0.55, CRAPS_FELT + DIE_HALF, 0.16),
to2: new THREE.Vector3(0.95, CRAPS_FELT + DIE_HALF, -0.2),
e1: [0, 0, 0],
e2: [Math.PI, 0, 0],
onDone: null,
running: false,
};
}
rollDice(d1: number, d2: number, duration: number, onDone: () => void): void {
if (!this.craps || this.activeKind !== 'craps') return;
const c = this.craps;
c.t = 0;
c.duration = Math.max(0.4, duration);
c.from1.set(-0.1, CRAPS_FELT + DIE_HALF + 0.28, 0.05);
c.from2.set(0.5, CRAPS_FELT + DIE_HALF + 0.34, -0.32);
c.e1 = DICE_REST_EULER[Math.max(1, Math.min(6, Math.round(d1)))] ?? DICE_REST_EULER[1]!;
c.e2 = DICE_REST_EULER[Math.max(1, Math.min(6, Math.round(d2)))] ?? DICE_REST_EULER[1]!;
c.onDone = onDone;
c.running = true;
}
leave(): void {
if (this.roulette?.spinning) return;
this.clearCards();
this.clearChips();
for (const obj of this.hiddenStatics) obj.visible = true;
this.hiddenStatics = [];
if (this.activeGroup) {
this.group.remove(this.activeGroup);
this.activeGroup = null;
}
this.roulette = null;
this.rouletteIdle = 0;
this.craps = null;
this.dealerRig = null;
this.punterRig = null;
this.greetT = 0;
this.payT = 0;
this.punterT = 0;
this.punterMood = 'idle';
this.rouletteWatching = false;
this.rouletteWon = false;
this.pokerBots = [];
this.dealT = 0;
this.collectT = 0;
this.lastHandKey = null;
this.pushT = 0;
this.lastBjSettled = false;
this.shuffleT = 0;
this.shuffleA = null;
this.shuffleB = null;
this.lastPokerComplete = false;
this.lastSeatBets = [];
this.studRoundKey = null;
this.studLastSettled = false;
this.cercleRoundKey = null;
this.cercleLastSettled = false;
this.activeTableId = null;
this.activeKind = null;
}
spinRoulette(resultNumber: number, duration: number, onDone: () => void): boolean {
if (!this.activeTableId || this.activeKind !== 'roulette') return false;
const ref = this.roulettes.find((r) => r.tableId === this.activeTableId);
if (!ref || !ref.wheel) return false;
const index = ROULETTE_WHEEL_ORDER.indexOf(resultNumber);
if (index < 0) return false;
const rotor = ref.rotor;
const startRotor = rotor.rotation.y;
const base = roulettePocketAngle(index) - ROULETTE_MARKER_ANGLE;
const targetRotor = base + ROULETTE_TWO_PI * (Math.floor((startRotor - base) / ROULETTE_TWO_PI) - 8);
const bp = ref.ball.position;
const ballStart = Math.abs(bp.x) + Math.abs(bp.z) > 1e-4 ? Math.atan2(bp.z, bp.x) : -Math.PI / 2;
this.rouletteWatching = true;
if (this.punterRig) {
this.punterMood = 'watch';
this.punterT = 0;
}
this.roulette = {
ref,
spinning: true,
t: 0,
duration: Math.max(0.5, duration),
startRotor,
targetRotor,
resultIndex: index,
ballStart,
kLand: 0.66,
ballTurns: 8.5,
landOffset: 0,
landRadius: 0,
onDone,
};
return true;
}
syncBlackjack(round: BlackjackRound | null): void {
syncBlackjack(this as unknown as TableSyncHost, round);
}
syncBaccarat(round: BaccaratRoundResult | null, fresh = false): void {
syncBaccarat(this as unknown as TableSyncHost, round, fresh);
}
syncPoker(hand: PokerHand | null): void {
syncPoker(this as unknown as TableSyncHost, hand);
}

/** Phase 48 — Le Stud : cartes sur le tapis, jetons de mise, retournement du croupier et paiement. */
syncStud(state: StudRenderState | null): void {
  if (!this.activeGroup || (this.activeKind !== 'threecard' && this.activeKind !== 'letitride')) return;
  const h = this as unknown as TableSyncHost;
  if (!state) {
    if (this.cards.length > 0) this.collectT = Math.max(this.collectT, 0.85);
    this.clearCards();
    this.clearChips();
    this.studRoundKey = null;
    this.studLastSettled = false;
    return;
  }
  if (this.studRoundKey !== null && this.studRoundKey !== state.roundKey) {
    // Lot 50 — nouvelle main : les cartes de la main précédente sont retirées avant
    // la nouvelle donne (elles ne peuvent plus rester affichées sur le tapis).
    if (this.cards.length > 0) this.collectT = Math.max(this.collectT, 0.85);
    this.clearCards();
    this.clearChips();
  }
  this.studRoundKey = state.roundKey;
  const desired = new Map<string, { card: Card; hidden: boolean; x: number; z: number }>();
  const threeCard = state.game === 'threecard';
  const playerRow = threeCard ? 0.52 : 0.42;
  const spacing = threeCard ? 0.34 : 0.36;
  state.playerCards.forEach((card, i) => {
    desired.set(`sp-${i}`, { card, hidden: false, x: (i - 1) * spacing, z: playerRow });
  });
  state.dealerCards.forEach((card, i) => {
    const dealerX = threeCard ? (i - 1) * spacing : i === 0 ? -0.2 : 0.2;
    desired.set(`sd-${i}`, { card, hidden: i >= state.dealerRevealed, x: dealerX, z: -0.5 });
  });
  reconcileCards(h, desired);

  // Jetons de mise sur le tapis (retirés au règlement, comme aux autres tables).
  this.clearChips();
  if (state.stage !== 'result') {
    const spots: Array<{ amount: number; x: number; z: number }> = [];
    if (threeCard) {
      if (state.ante > 0) spots.push({ amount: state.ante, x: -0.55, z: 0.96 });
      if (state.pairPlus > 0) spots.push({ amount: state.pairPlus, x: 0.55, z: 0.96 });
    } else if (state.ante > 0) {
      spots.push({ amount: state.ante, x: -0.62, z: 0.99 });
      if (state.keepSecond !== false) spots.push({ amount: state.ante, x: 0, z: 0.99 });
      if (state.keepThird !== false) spots.push({ amount: state.ante, x: 0.62, z: 0.99 });
    }
    for (const spot of spots) {
      const stacks = 1 + Math.min(5, Math.floor((spot.amount - 1) / 25));
      const mat = this.chipMat(chipColorFor(spot.amount));
      for (let k = 0; k < stacks; k++) {
        const chip = new THREE.Mesh(this.chipGeo, mat);
        chip.position.set(spot.x, TABLE_TOP + 0.012 + k * 0.026, spot.z);
        chip.castShadow = false;
        this.activeGroup.add(chip);
        this.chips.push(chip);
      }
    }
  }

  // Règlement : le croupier pousse les jetons et paie si le joueur gagne.
  if (state.stage === 'result' && !this.studLastSettled) {
    this.pushT = Math.max(this.pushT, 0.95);
    if (state.won) {
      this.payT = Math.max(this.payT, 0.9);
      const count = Math.min(6, Math.max(2, Math.round(Math.abs(state.net) / 20)));
      for (let k = 0; k < count; k++) {
        const mesh = new THREE.Mesh(this.chipGeo, this.chipMat(chipColorFor(20)));
        const from = new THREE.Vector3(-0.24 + (k % 3) * 0.24, TABLE_TOP + 0.05 + k * 0.015, -0.12 - k * 0.03);
        const to = new THREE.Vector3(-0.32 + (k % 3) * 0.3, TABLE_TOP + 0.03 + (k % 2) * 0.02, 0.86 + (k % 2) * 0.05);
        mesh.position.copy(from);
        mesh.rotation.set(1.05, 0, 0);
        mesh.castShadow = false;
        this.activeGroup.add(mesh);
        this.flying.push({ mesh, from, to, t: 0, delay: 0.35 + k * 0.1, duration: 0.8, lift: 0.3, tilt: 1.05 });
      }
    }
  }
  this.studLastSettled = state.stage === 'result';
}

/** Étape 2 — Le Cercle : cartes de Caribbean Stud et de Casino War, jetons, révélation et paiement. */
syncCercle(state: CercleRenderState | null): void {
  if (!this.activeGroup || (this.activeKind !== 'caribbeanstud' && this.activeKind !== 'casinowar')) return;
  const h = this as unknown as TableSyncHost;
  if (!state) {
    if (this.cards.length > 0) this.collectT = Math.max(this.collectT, 0.85);
    this.clearCards();
    this.clearChips();
    this.cercleRoundKey = null;
    this.cercleLastSettled = false;
    return;
  }
  if (this.cercleRoundKey !== null && this.cercleRoundKey !== state.roundKey) {
    // Lot 50 — nouvelle main : les cartes de la main précédente sont retirées avant
    // la nouvelle donne (elles ne peuvent plus rester affichées sur le tapis).
    if (this.cards.length > 0) this.collectT = Math.max(this.collectT, 0.85);
    this.clearCards();
    this.clearChips();
  }
  this.cercleRoundKey = state.roundKey;
  const desired = new Map<string, { card: Card; hidden: boolean; x: number; z: number }>();
  if (state.game === 'caribbeanstud') {
    state.playerCards.forEach((card, i) => {
      desired.set(`cp-${i}`, { card, hidden: false, x: (i - 2) * 0.3, z: 0.46 });
    });
    state.dealerCards.forEach((card, i) => {
      desired.set(`cd-${i}`, { card, hidden: i >= state.dealerRevealed, x: (i - 2) * 0.3, z: -0.46 });
    });
  } else {
    const spread = (i: number, n: number) => (n <= 1 ? 0 : (i === 0 ? -0.24 : 0.24));
    state.playerCards.forEach((card, i) => {
      desired.set(`wp-${i}`, { card, hidden: false, x: spread(i, state.playerCards.length), z: i === 0 ? 0.46 : 0.44 });
    });
    state.dealerCards.forEach((card, i) => {
      desired.set(`wd-${i}`, { card, hidden: false, x: spread(i, state.dealerCards.length), z: i === 0 ? -0.46 : -0.44 });
    });
  }
  reconcileCards(h, desired);

  // Jetons de mise sur le tapis (retirés au règlement, comme aux autres tables).
  this.clearChips();
  if (state.stage !== 'result') {
    const spots: Array<{ amount: number; x: number; z: number }> = [];
    if (state.ante > 0) spots.push({ amount: state.ante, x: -0.55, z: 0.96 });
    if (state.game === 'casinowar' && state.tieBet > 0) spots.push({ amount: state.tieBet, x: 0.55, z: 0.96 });
    for (const spot of spots) {
      const stacks = 1 + Math.min(5, Math.floor((spot.amount - 1) / 25));
      const mat = this.chipMat(chipColorFor(spot.amount));
      for (let k = 0; k < stacks; k++) {
        const chip = new THREE.Mesh(this.chipGeo, mat);
        chip.position.set(spot.x, TABLE_TOP + 0.012 + k * 0.026, spot.z);
        chip.castShadow = false;
        this.activeGroup.add(chip);
        this.chips.push(chip);
      }
    }
  }

  // Règlement : le croupier pousse les jetons et paie si le joueur gagne.
  if (state.stage === 'result' && !this.cercleLastSettled) {
    this.pushT = Math.max(this.pushT, 0.95);
    if (state.won) {
      this.payT = Math.max(this.payT, 0.9);
      const count = Math.min(6, Math.max(2, Math.round(Math.abs(state.net) / 20)));
      for (let k = 0; k < count; k++) {
        const mesh = new THREE.Mesh(this.chipGeo, this.chipMat(chipColorFor(20)));
        const from = new THREE.Vector3(-0.24 + (k % 3) * 0.24, TABLE_TOP + 0.05 + k * 0.015, -0.12 - k * 0.03);
        const to = new THREE.Vector3(-0.32 + (k % 3) * 0.3, TABLE_TOP + 0.03 + (k % 2) * 0.02, 0.86 + (k % 2) * 0.05);
        mesh.position.copy(from);
        mesh.rotation.set(1.05, 0, 0);
        mesh.castShadow = false;
        this.activeGroup.add(mesh);
        this.flying.push({ mesh, from, to, t: 0, delay: 0.35 + k * 0.1, duration: 0.8, lift: 0.3, tilt: 1.05 });
      }
    }
  }
  this.cercleLastSettled = state.stage === 'result';
}

syncRouletteChips(bets: readonly RouletteBet[]): void {
if (!this.activeGroup || this.activeKind !== 'roulette') return;
this.clearChips();
for (const bet of bets) {
const pos = rouletteChipPosition(bet);
const stacks = 1 + Math.min(5, Math.floor(Math.max(0, bet.amount - 1) / 25));
const color = chipColorFor(bet.amount);
const mat = this.chipMat(color);
for (let k = 0; k < stacks; k++) {
const chip = new THREE.Mesh(this.chipGeo, mat);
chip.position.set(pos.x, 0.9 + 0.012 + k * 0.026, pos.z);
chip.castShadow = false;
this.activeGroup.add(chip);
this.chips.push(chip);
}
}
if (bets.length > 0 && this.punterRig && this.punterMood !== 'watch' && this.punterMood !== 'win' && this.punterMood !== 'lose') {
this.punterMood = 'bet';
this.punterT = 0.8;
}
}
syncBetChips(kind: 'blackjack' | 'baccarat' | 'craps', spots: readonly { amount: number; x: number; z: number }[]): void {
if (!this.activeGroup || this.activeKind !== kind) return;
this.clearChips();
const top = kind === 'craps' ? CRAPS_FELT : TABLE_TOP;
for (const spot of spots) {
if (spot.amount <= 0) continue;
const stacks = 1 + Math.min(5, Math.floor((spot.amount - 1) / 25));
const mat = this.chipMat(chipColorFor(spot.amount));
for (let k = 0; k < stacks; k++) {
const chip = new THREE.Mesh(this.chipGeo, mat);
chip.position.set(spot.x, top + 0.012 + k * 0.026, spot.z);
chip.castShadow = false;
this.activeGroup.add(chip);
this.chips.push(chip);
}
}
}
clearRouletteChips(): void {
// Lot 10 : retire les mises du tapis sans supprimer les jetons de paiement encore en vol.
if (this.activeGroup) {
for (const chip of this.chips) this.activeGroup.remove(chip);
}
this.chips = [];
}
/** Lot 10 : geste de paiement du croupier, geste de gain du joueur et jetons poussés vers lui (baccara, craps). */
private payoutWin(kind: 'roulette' | 'baccarat' | 'craps'): void {
if (!this.activeGroup) return;
this.payT = Math.max(this.payT, 0.9);
if (this.punterRig) {
this.punterMood = 'win';
this.punterT = 2.9;
}
// Jetons au-dessus du tapis, dans l'axe de la caméra de table (vers +z) et inclinés vers elle.
for (let k = 0; k < 4; k++) {
const mesh = new THREE.Mesh(this.chipGeo, this.chipMat(chipColorFor(20)));
let from: THREE.Vector3;
let to: THREE.Vector3;
if (kind === 'roulette') {
from = new THREE.Vector3((k % 2) * 0.06, 1.08 + k * 0.015, 0.12 - k * 0.04);
to = new THREE.Vector3(-1.4 + (k % 2) * 0.05, 1.03 + (k % 2) * 0.02, 0.5 + (k % 2) * 0.05);
} else if (kind === 'baccarat') {
from = new THREE.Vector3(0.18 + (k % 2) * 0.07, 1.07 + k * 0.015, 0.2 - k * 0.05);
to = new THREE.Vector3(0.4 + (k % 2) * 0.08, 1.04 + (k % 2) * 0.02, 1.02 + (k % 2) * 0.06);
} else {
from = new THREE.Vector3(0.55 + (k % 2) * 0.08, 1.0 + k * 0.015, 0.05 - k * 0.05);
to = new THREE.Vector3(0.55 + (k % 2) * 0.08, 1.0 + (k % 2) * 0.02, 0.95 + (k % 2) * 0.06);
}
mesh.position.copy(from);
mesh.rotation.set(1.05, 0, 0);
mesh.castShadow = false;
this.activeGroup.add(mesh);
this.flying.push({ mesh, from, to, t: 0, delay: 0.35 + k * 0.12, duration: 0.9, lift: 0.34, tilt: 1.05 });
}
}
update(dt: number): void {
for (const slot of this.cards) {
if (slot.phase === 'wait') {
slot.delay -= dt;
if (slot.delay <= 0) {
slot.phase = 'fly';
slot.t = 0;
}
continue;
}
if (slot.phase === 'waitflip') {
slot.delay -= dt;
if (slot.delay <= 0) {
slot.phase = 'flip';
slot.t = 0;
}
continue;
}
if (slot.phase === 'fly') {
slot.t += dt / 0.34;
const k = Math.min(1, slot.t);
const e = easeOutCubic(k);
slot.mesh.position.lerpVectors(slot.from, slot.to, e);
// Étape 4 : la carte décrit un arc plus haut, pivote en l'air et se pose en douceur.
slot.mesh.position.y += Math.sin(k * Math.PI) * 0.13;
slot.mesh.scale.setScalar(0.68 + 0.32 * e);
slot.mesh.rotation.y = (1 - e) * Math.PI * 0.55;
slot.mesh.rotation.z = Math.sin(k * Math.PI) * 0.35 + (1 - e) * 0.22;
if (k >= 1) {
slot.mesh.position.copy(slot.to);
slot.mesh.scale.setScalar(1);
slot.mesh.rotation.y = 0;
slot.mesh.rotation.z = 0;
if (slot.hidden) {
slot.phase = 'idle';
slot.mesh.rotation.x = Math.PI / 2;
} else {
slot.phase = 'flip';
slot.t = 0;
}
}
continue;
}
if (slot.phase === 'flip') {
slot.t += dt / 0.24;
const k = Math.min(1, slot.t);
const e = easeInOut(k);
slot.mesh.rotation.x = Math.PI / 2 - Math.PI * e;
slot.mesh.position.y = slot.to.y + Math.sin(k * Math.PI) * 0.09;
slot.mesh.rotation.z = Math.sin(k * Math.PI) * 0.12;
if (!slot.flipped && k >= 0.5) {
slot.mesh.material = slot.front;
slot.flipped = true;
}
if (k >= 1) {
slot.mesh.rotation.x = -Math.PI / 2;
slot.mesh.rotation.y = 0;
slot.mesh.rotation.z = 0;
slot.mesh.position.copy(slot.to);
slot.phase = 'idle';
}
}
}
for (let i = this.flying.length - 1; i >= 0; i--) {
const f = this.flying[i] as FlyingChip;
if (f.delay > 0) {
f.delay -= dt;
f.mesh.visible = false;
continue;
}
f.mesh.visible = true;
f.t += dt / f.duration;
const k = Math.min(1, f.t);
const e = easeInOut(k);
f.mesh.position.lerpVectors(f.from, f.to, e);
f.mesh.position.y += Math.sin(k * Math.PI) * f.lift;
if (f.tilt !== undefined) {
// Lot 10 : jeton incliné vers la caméra de table, face visible, léger tour sur lui-même.
f.mesh.rotation.set(f.tilt, k * Math.PI * 3, 0);
} else {
f.mesh.rotation.x = k * Math.PI * 2;
}
if (k >= 1) {
f.mesh.position.copy(f.to);
f.mesh.rotation.set(f.tilt ?? 0, 0, 0);
if (this.activeGroup) this.activeGroup.remove(f.mesh);
this.flying.splice(i, 1);
}
}
this.tableClock += dt;
// Phase 47 (lot 8) : nombre de personnages de table animés à cette image (0 après la sortie).
{
const botsVisible = useTableStore.getState().cameraView === 'top' ? this.pokerBots.length : 0;
animCounters.tableChars = (this.dealerRig ? 1 : 0) + (this.punterRig ? 1 : 0) + botsVisible;
}
// Phase 47 (lot 10) : au baccara et aux craps, un gain du joueur déclenche le paiement du croupier,
// le geste de gain du joueur et les jetons poussés vers lui (même rendu que le blackjack).
if (this.activeGroup) {
const st = useTableStore.getState();
const wonBaccarat = this.activeKind === 'baccarat' && st.kind === 'baccarat' && st.baPhase === 'result' && !!st.banner && st.banner.net > 0;
const wonCraps = this.activeKind === 'craps' && st.kind === 'craps' && st.crapsPhase === 'result' && !!st.banner && st.banner.net > 0;
if ((wonBaccarat || wonCraps) && st.roundToken !== this.lastPaidToken) {
this.lastPaidToken = st.roundToken;
this.payoutWin(wonBaccarat ? 'baccarat' : 'craps');
}
}
if (this.dealerRig) animateDealer(this as unknown as TableAnimHost, dt);
if (this.punterRig) animateRoulettePunter(this as unknown as TableAnimHost, dt);
if (this.pokerBots.length > 0) animatePokerBots(this as unknown as TableAnimHost, dt);
if (this.activeKind === 'craps') {
const c = this.craps;
if (c && c.running) {
c.t += dt;
const k = Math.min(1, c.t / c.duration);
const e = easeOutCubic(k);
const bounce = Math.abs(Math.sin(k * Math.PI * 3)) * 0.55 * (1 - k);
c.die1.position.lerpVectors(c.from1, c.to1, e);
c.die1.position.y += bounce;
c.die2.position.lerpVectors(c.from2, c.to2, e);
c.die2.position.y += bounce * 0.85;
const spin = 1 - e;
c.die1.rotation.set(c.e1[0] + spin * Math.PI * 4, c.e1[1] + spin * Math.PI * 2, c.e1[2] + spin * Math.PI * 3);
c.die2.rotation.set(c.e2[0] + spin * Math.PI * 5, c.e2[1] + spin * Math.PI * 2, c.e2[2] + spin * Math.PI * 2);
if (k >= 1) {
c.die1.position.copy(c.to1);
c.die2.position.copy(c.to2);
c.die1.rotation.set(c.e1[0], c.e1[1], c.e1[2]);
c.die2.rotation.set(c.e2[0], c.e2[1], c.e2[2]);
c.running = false;
const cb = c.onDone;
c.onDone = null;
cb?.();
}
}
return;
}
if (this.activeKind !== 'roulette' || !this.activeTableId) return;
const ref = this.roulettes.find((r) => r.tableId === this.activeTableId);
if (!ref || !ref.wheel) return;
const R = ref.radius ?? 0.56;
if (this.roulette && this.roulette.spinning) {
const anim = this.roulette;
anim.t += dt / anim.duration;
const k = Math.min(1, anim.t);
const rotorEase = 1 - Math.pow(1 - k, 4);
const rotorRot = anim.startRotor + (anim.targetRotor - anim.startRotor) * rotorEase;
ref.rotor.rotation.y = rotorRot;
const pocketLocal = roulettePocketAngle(anim.resultIndex);
const pocketWorld = pocketLocal - rotorRot;
const pocketR = R * ROULETTE_POCKET_RATIO;
if (k < anim.kLand) {
const u = k / anim.kLand;
const slow = 1 - Math.pow(1 - u, 2.2);
const angle = anim.ballStart + slow * anim.ballTurns * ROULETTE_TWO_PI;
const radius = R * (0.98 - 0.12 * easeInOut(u));
ref.ball.position.set(Math.cos(angle) * radius, 0.242 - 0.006 * u, Math.sin(angle) * radius);
const rotorAtLand = anim.startRotor + (anim.targetRotor - anim.startRotor) * (1 - Math.pow(1 - anim.kLand, 4));
anim.landOffset = wrapAngle(angle - (pocketLocal - rotorAtLand));
anim.landRadius = radius;
} else {
const s = Math.min(1, (k - anim.kLand) / (1 - anim.kLand));
const ease = easeInOut(s);
const angle = pocketWorld + anim.landOffset * (1 - ease);
const radius = anim.landRadius + (pocketR - anim.landRadius) * easeOutCubic(s);
const bounce = Math.abs(Math.sin(s * Math.PI * 2.5)) * 0.028 * (1 - s);
const y = ROULETTE_POCKET_Y + bounce + 0.006 * (1 - ease);
ref.ball.position.set(Math.cos(angle) * radius, y, Math.sin(angle) * radius);
if (k >= 1) {
const restAngle = pocketLocal - anim.targetRotor;
ref.ball.position.set(Math.cos(restAngle) * pocketR, ROULETTE_POCKET_Y, Math.sin(restAngle) * pocketR);
ref.rotor.rotation.y = anim.targetRotor;
anim.spinning = false;
this.rouletteWatching = false;
const rres = useTableStore.getState().rouletteResult;
this.rouletteWon = !!rres && rres.totalReturned > 0;
if (this.punterRig) {
this.punterMood = this.rouletteWon ? 'win' : 'lose';
// Lot 9 : le geste de gain dure 2,9 s (redressement, mains vers les jetons, pause, ramassage).
this.punterT = this.rouletteWon ? 2.9 : 1.0;
}
if (this.rouletteWon) {
// Lot 9/10 : geste de paiement, geste de gain et jetons poussés vers le joueur (inclinés vers la caméra).
this.payoutWin('roulette');
} else this.greetT = Math.max(this.greetT, 1.1);
const cb = anim.onDone;
anim.onDone = null;
cb?.();
}
}
return;
}
if (this.roulette && !this.roulette.spinning) return;
this.rouletteIdle += dt;
ref.rotor.rotation.y -= dt * 0.35;
const a = this.rouletteIdle * 1.3;
ref.ball.position.set(Math.cos(a) * R * 0.9, 0.24, Math.sin(a) * R * 0.9);
}
setRouletteOutcome(won: boolean): void {
this.rouletteWon = won;
}
resetRouletteSpin(): void {
this.rouletteWatching = false;
if (this.punterRig) {
this.punterMood = 'idle';
this.punterT = 0;
}
if (this.roulette) {
this.roulette.spinning = false;
this.roulette.onDone = null;
}
this.roulette = null;
if (this.craps) {
this.craps.running = false;
this.craps.onDone = null;
this.craps = null;
}
}
dispose(): void {
this.leave();
this.cardGeo.dispose();
this.chipGeo.dispose();
this.backTex.dispose();
this.backMat.dispose();
for (const m of this.frontMats.values()) {
m.map?.dispose();
m.dispose();
}
for (const m of this.chipMats.values()) m.dispose();
for (const m of this.diceFaces) {
m.map?.dispose();
m.dispose();
}
this.frontMats.clear();
this.chipMats.clear();
}
}
