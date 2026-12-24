import * as THREE from 'three';
import { SEGMENTED_HIP_Y, type SegmentedCharacter } from './SegmentedCharacter';
import { useTableStore } from '../../games/tableStore';

/**
 * Phase 47 — animations des personnages de table : croupier (respiration, distribution
 * en deux temps, ramassage, poussette de jetons, mêlée, dés) et bots assis (respiration,
 * inclinaison, tour, pousser des jetons, victoire discrète).
 * Fonctions pures appliquées au squelette segmenté (pivots épaules/coudes/poignets).
 */

const SIT_TORSO_Y = 0.56;
const DEAL_TIME = 0.72;
const COLLECT_TIME = 0.85;

export interface TableAnimHost {
  dealerRig: SegmentedCharacter | null;
  pokerBots: Array<{ rig: SegmentedCharacter; seat: number; gesture: number; folded: boolean; out: boolean; turn: boolean; winner: boolean }>;
  tableClock: number;
  botClock: number;
  dealT: number;
  pushT: number;
  collectT: number;
  shuffleT: number;
  shuffleA: THREE.Mesh | null;
  shuffleB: THREE.Mesh | null;
  shoePos: THREE.Vector3;
  activeKind: 'roulette' | 'blackjack' | 'baccarat' | 'poker' | 'craps' | null;
  craps: { running: boolean; t: number; duration: number } | null;
  /** Geste d'invitation à miser joué à l'entrée dans la table. */
  greetT: number;
  /** Geste de paiement des jetons (gain du joueur). */
  payT: number;
  /** Joueur assis à la table de roulette (mise, observation du cylindre, gain/perte). */
  punterRig: SegmentedCharacter | null;
  punterT: number;
  punterMood: 'idle' | 'bet' | 'watch' | 'win' | 'lose';
  /** Le cylindre tourne : le croupier de roulette suit la bille. */
  rouletteWatching: boolean;
}

function easeInOut(t: number): number {
  return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
}

const TABLE_TOP = 0.925;

export function animateDealer(h: TableAnimHost, dt: number): void {
const rig = h.dealerRig;
if (!rig) return;
const p = rig.parts;
const t = h.tableClock;
if (h.dealT > 0) h.dealT = Math.max(0, h.dealT - dt);
if (h.pushT > 0) h.pushT = Math.max(0, h.pushT - dt);
if (h.collectT > 0) h.collectT = Math.max(0, h.collectT - dt);
if (h.greetT > 0) h.greetT = Math.max(0, h.greetT - dt);
if (h.payT > 0) h.payT = Math.max(0, h.payT - dt);
const breath = Math.sin(t * 2.1) * 0.011;
rig.group.position.y = breath * 0.35;
let lean = Math.sin(t * 1.05) * 0.018;
let headYaw = Math.sin(t * 0.52) * 0.34 + Math.sin(t * 0.19 + 1) * 0.12;
let headPitch = 0.14 + Math.sin(t * 0.7) * 0.05;
let aLx = -0.98 + Math.sin(t * 1.3) * 0.035 + breath * 0.5;
let aLy = 0.1;
let aLz = -0.16;
let fLx = -0.78 + Math.sin(t * 1.3 + 0.4) * 0.04;
let aRx = -0.82 + Math.sin(t * 1.25 + 0.8) * 0.05 + breath * 0.5;
let aRy = -0.12;
let aRz = 0.16;
let fRx = -0.92 + Math.sin(t * 1.25) * 0.045;
let handR = -0.1;
let handRz = 0.05;
p.torso.position.y = (rig.role === 'bot-sit' ? SIT_TORSO_Y : SEGMENTED_HIP_Y) - breath * 0.35;
if (h.shuffleT > 0) {
h.shuffleT = Math.max(0, h.shuffleT - dt);
const k = 1 - h.shuffleT / 1.15;
const riffle = Math.sin(k * Math.PI * 8);
const env = Math.sin(Math.min(1, k) * Math.PI);
const beat = Math.sin(k * Math.PI * 4);
lean = 0.13 * env;
headPitch = 0.3 + Math.abs(beat) * 0.05;
headYaw = Math.sin(k * Math.PI * 2) * 0.14;
aRx = -1.0 - 0.12 * env + beat * 0.12;
aRy = 0.18 * env;
aRz = 0.12 - beat * 0.08;
fRx = -0.82 + riffle * 0.34;
aLx = -1.0 - 0.12 * env - beat * 0.12;
aLy = -0.18 * env;
aLz = -0.12 + beat * 0.08;
fLx = -0.82 - riffle * 0.34;
handR = -0.1 + riffle * 0.35;
if (h.shuffleA && h.shuffleB) {
const mid = h.shoePos.x - 0.08;
h.shuffleA.position.x = mid - 0.1 + Math.max(0, riffle) * 0.06;
h.shuffleA.position.y = TABLE_TOP + 0.02 + Math.abs(riffle) * 0.035;
h.shuffleB.position.x = mid + 0.1 - Math.max(0, -riffle) * 0.06;
h.shuffleB.position.y = TABLE_TOP + 0.02 + Math.abs(riffle) * 0.035;
h.shuffleA.rotation.z = riffle * 0.25;
h.shuffleB.rotation.z = -riffle * 0.25;
}
if (h.shuffleT === 0) {
if (h.shuffleA) h.shuffleA.visible = false;
if (h.shuffleB) h.shuffleB.visible = false;
}
} else if (h.activeKind === 'craps' && h.craps?.running) {
const c = h.craps;
const k = Math.min(1, c.t / c.duration);
const wind = k < 0.28 ? k / 0.28 : 1;
const thr = k >= 0.28 ? Math.min(1, (k - 0.28) / 0.4) : 0;
aRx = -2.1 + wind * 1.4 + thr * 1.9;
fRx = -1.5 + wind * 0.5 + thr * 1.0;
handR = -0.4 + thr * 0.7;
lean = -0.06 * wind + 0.16 * thr;
headPitch = 0.22 + 0.1 * thr;
headYaw = -0.28 * thr;
} else if (h.collectT > 0) {
const k = 1 - h.collectT / COLLECT_TIME;
const reach = easeInOut(Math.min(1, k / 0.45));
const pull = easeInOut(k > 0.45 ? Math.min(1, (k - 0.45) / 0.55) : 0);
aRx = -0.82 - reach * 0.32 + pull * 0.9;
aRy = -0.12 + reach * 0.26 - pull * 0.36;
aRz = 0.16 - reach * 0.2;
fRx = -0.92 + reach * 0.64 - pull * 0.95;
handR = -0.1 - reach * 0.35 - pull * 0.5;
handRz = -0.25 * reach + 0.4 * pull;
aLx = -1.04 + Math.sin(t * 1.3) * 0.03;
fLx = -0.94;
lean = 0.06 + reach * 0.16 - pull * 0.05;
headPitch = 0.27 + reach * 0.1;
headYaw = -0.22 * reach + 0.12 * pull + Math.sin(t * 0.52) * 0.08;
} else if (h.dealT > 0) {
const k = 1 - h.dealT / DEAL_TIME;
const reach = easeInOut(Math.min(1, k / 0.4));
const sweep = easeInOut(k > 0.4 ? Math.min(1, (k - 0.4) / 0.6) : 0);
const env = Math.sin(Math.min(1, k) * Math.PI);
const flick = Math.sin(k * Math.PI * 2);
aRx = -0.82 - reach * 0.55 + sweep * 0.92;
aRy = -0.1 + reach * 0.28 - sweep * 0.34;
aRz = 0.16 - reach * 0.12;
fRx = -0.92 + reach * 0.56 - sweep * 0.78;
handR = -0.1 - reach * 0.45 + sweep * 0.5;
handRz = -0.3 * reach + 0.45 * sweep - flick * 0.15;
aLx = -1.0 + Math.sin(t * 1.3 + 0.4) * 0.035;
fLx = -0.9;
lean = 0.05 + reach * 0.09 + sweep * 0.11;
headYaw = 0.14 * reach + 0.28 * sweep + Math.sin(t * 0.52) * 0.09;
headPitch = 0.26 + reach * 0.06 + sweep * 0.05;
if (env > 0.95) aRx += 0.015;
} else if (h.pushT > 0) {
const k = 1 - h.pushT / 1.0;
const env = Math.sin(Math.min(1, k) * Math.PI);
aRx = -0.82 - env * 0.5;
aRy = -0.1 + env * 0.3;
fRx = -0.92 + env * 0.62;
handR = -0.1 - env * 0.25;
handRz = -0.35 * env;
aLx = -0.98 - env * 0.42;
aLy = 0.1 - env * 0.28;
fLx = -0.78 + env * 0.56;
lean = 0.1 + env * 0.1;
headPitch = 0.3 + env * 0.08;
headYaw *= 0.3;
} else if (h.activeKind === 'roulette' && h.rouletteWatching) {
// Roulette : le croupier suit la bille, avant-bras posés sur le rebord.
lean = 0.12 + Math.sin(t * 1.1) * 0.02;
headPitch = 0.3 + Math.sin(t * 1.4) * 0.04;
headYaw = Math.sin(t * 0.85) * 0.3;
aLx = -0.7 + Math.sin(t * 1.5) * 0.03;
aLy = 0.16;
aLz = -0.3;
fLx = -0.92;
aRx = -0.7 + Math.sin(t * 1.5 + 0.5) * 0.03;
aRy = -0.16;
aRz = 0.3;
fRx = -0.92;
} else if (h.payT > 0) {
// Paiement des jetons : les deux mains poussent la pile vers le joueur puis se retirent.
const k = 1 - h.payT / 0.9;
const env = Math.sin(Math.min(1, k) * Math.PI);
const pat = k > 0.6 ? Math.sin((k - 0.6) * Math.PI * 7.5) * 0.06 : 0;
aRx = -0.82 - env * 0.48;
aRy = -0.12 + env * 0.24;
aRz = 0.16 - env * 0.1;
fRx = -0.92 + env * 0.76 + pat;
handR = -0.1 - env * 0.2;
handRz = -0.25 * env;
aLx = -0.96 - env * 0.42;
aLy = 0.1 - env * 0.22;
fLx = -0.8 + env * 0.62 + pat;
lean = 0.08 + env * 0.12;
headPitch = 0.26 + env * 0.05;
headYaw = Math.sin(t * 0.52) * 0.06 + env * 0.12 + pat * 0.5;
} else if (h.greetT > 0) {
// Invitation à miser : le bras droit s'ouvre vers le tapis, paume offerte, léger salut.
const k = 1 - h.greetT / 1.6;
const env = Math.sin(Math.min(1, k) * Math.PI);
const sweep = Math.sin(Math.min(1, k) * Math.PI * 2.2);
aRx = -0.82 - env * 0.5;
aRy = -0.12 + env * 0.34;
aRz = 0.16 + env * 0.46;
fRx = -0.92 + env * 0.78;
handR = -0.1 - env * 0.55;
handRz = 0.38 * env + sweep * 0.12;
aLx = -0.96;
fLx = -0.9;
lean = 0.05 + env * 0.13;
headPitch = 0.16 + env * 0.12;
headYaw = -0.16 * env + Math.sin(t * 0.52) * 0.08;
}
p.torso.rotation.x = lean;
p.head.rotation.set(headPitch, headYaw, Math.sin(t * 0.4) * 0.03);
p.armL.rotation.set(aLx, aLy, aLz);
p.armR.rotation.set(aRx, aRy, aRz);
if (p.foreL) p.foreL.rotation.x = fLx;
if (p.foreR) p.foreR.rotation.x = fRx;
if (p.handL) p.handL.rotation.set(-0.08, 0, 0.04);
if (p.handR) p.handR.rotation.set(handR, 0, handRz);
}
export function animatePokerBots(h: TableAnimHost, dt: number): void {
h.botClock += dt;
const t = h.botClock;
const topView = useTableStore.getState().cameraView === 'top';
for (const bot of h.pokerBots) {
bot.rig.group.visible = topView;
if (!topView) continue;
const p = bot.rig.parts;
const ph = bot.seat * 1.3;
const breath = Math.sin(t * 1.55 + ph) * 0.006;
if (bot.gesture > 0) bot.gesture = Math.max(0, bot.gesture - dt);
let lean = 0.11 + Math.sin(t * 1.1 + ph) * 0.022;
let headYaw = Math.sin(t * 0.5 + ph) * 0.3;
let headPitch = 0.13 + Math.sin(t * 0.8 + ph) * 0.03;
let aLx = -0.95 + breath * 0.8;
let aLy = 0.12;
const aLz = -0.22;
let aRx = -0.95 + breath * 0.8;
let aRy = -0.12;
let aRz = 0.22;
let fLx = -1.05;
let fRx = -1.05;
const handLx = -0.1;
let handRx = -0.1;
let handRz = 0.05;
let rise = 0;
if (bot.out) {
lean = 0.02;
headPitch = 0.32;
headYaw = 0;
aLx = -0.15;
aRx = -0.15;
fLx = -0.25;
fRx = -0.25;
} else if (bot.folded) {
lean = -0.16;
headPitch = 0.34;
headYaw *= 0.25;
aLy = 0.55;
aRy = -0.55;
fLx = -1.45;
fRx = -1.45;
} else if (bot.winner) {
const nod = Math.sin(t * 2.6 + ph);
rise = 0.025 + Math.abs(Math.sin(t * 2.2 + ph)) * 0.012;
lean = -0.02;
headPitch = -0.06 + nod * 0.08;
headYaw = Math.sin(t * 1.6 + ph) * 0.22;
aRx = -1.55 + Math.sin(t * 3 + ph) * 0.1;
aRy = -0.18;
aRz = 0.28;
fRx = -1.35 + Math.sin(t * 3 + ph) * 0.16;
handRx = 0.25 + Math.sin(t * 3 + ph) * 0.15;
handRz = 0.2;
aLx = -0.85;
fLx = -1.0;
} else if (bot.gesture > 0) {
const k = 1 - bot.gesture / 0.7;
const env = Math.sin(Math.min(1, k) * Math.PI);
lean = 0.12 + env * 0.11;
aRx = -0.95 - env * 0.3;
aRy = -0.12 + env * 0.25;
fRx = -1.05 + env * 0.76;
handRx = -0.1 - env * 0.3;
handRz = -0.3 * env;
headPitch = 0.24;
headYaw = 0.12 * env;
} else if (bot.turn) {
headYaw = Math.sin(t * 0.9 + ph) * 0.14;
headPitch = 0.1 + Math.sin(t * 0.7 + ph) * 0.12;
aRx = -1.3 + Math.sin(t * 5.2) * 0.15;
fRx = -0.76 + Math.sin(t * 5.2 + 1) * 0.2;
handRx = -0.25 + Math.sin(t * 5.2 + 0.5) * 0.18;
handRz = 0.2;
lean = 0.16 + Math.sin(t * 1.4 + ph) * 0.02;
}
p.torso.position.y = SIT_TORSO_Y + breath;
p.torso.rotation.x = lean;
p.head.rotation.set(headPitch, headYaw, Math.sin(t * 0.5 + ph) * 0.03);
p.armL.rotation.set(aLx, aLy, aLz + breath * 0.6);
p.armR.rotation.set(aRx, aRy, aRz - breath * 0.6);
if (p.foreL) p.foreL.rotation.x = fLx;
if (p.foreR) p.foreR.rotation.x = fRx;
if (p.handL) p.handL.rotation.set(handLx, 0, 0.06);
if (p.handR) p.handR.rotation.set(handRx, 0, handRz);
bot.rig.group.position.y = 0.02 + rise;
}
}
/** Phase 47 (lot 2) — joueur assis à la roulette : mise vers les cases, observation du cylindre, gain ou perte. */
export function animateRoulettePunter(h: TableAnimHost, dt: number): void {
const rig = h.punterRig;
if (!rig) return;
const p = rig.parts;
const t = h.tableClock;
if (h.punterT > 0) {
h.punterT = Math.max(0, h.punterT - dt);
if (h.punterT === 0 && (h.punterMood === 'win' || h.punterMood === 'lose' || h.punterMood === 'bet')) {
h.punterMood = h.rouletteWatching ? 'watch' : 'idle';
}
}
const breath = Math.sin(t * 1.6 + 0.7) * 0.006;
let lean = 0.16 + Math.sin(t * 1.05) * 0.02;
let headYaw = Math.sin(t * 0.42 + 1) * 0.18 - 0.18;
let headPitch = 0.2 + Math.sin(t * 0.7) * 0.04;
let aLx = -0.9 + breath;
let aLy = 0.16;
let aLz = -0.24;
let fLx = -1.05;
let aRx = -0.9 + breath;
let aRy = -0.16;
let aRz = 0.24;
let fRx = -1.05;
let handRx = -0.1;
let handRz = 0.05;
let rise = 0;
if (h.punterMood === 'bet' && h.punterT > 0) {
const k = 1 - h.punterT / 0.8;
const env = Math.sin(Math.min(1, k) * Math.PI);
lean = 0.16 + env * 0.14;
aRx = -0.9 - env * 0.3;
aRy = -0.16 + env * 0.5;
aRz = 0.24 + env * 0.2;
fRx = -1.05 + env * 0.85;
handRx = -0.1 - env * 0.25;
handRz = -0.3 * env;
headPitch = 0.24 + env * 0.1;
headYaw = -0.1 + env * 0.35;
} else if (h.punterMood === 'watch') {
lean = 0.2 + Math.sin(t * 1.2) * 0.015;
headPitch = 0.26 + Math.sin(t * 1.6) * 0.03;
headYaw = Math.sin(t * 0.75) * 0.3 - 0.1;
aLx = -0.72;
aLz = -0.3;
fLx = -0.92;
aRx = -0.72;
aRz = 0.3;
fRx = -0.92;
} else if (h.punterMood === 'win' && h.punterT > 1.1) {
// Lot 9 — gain clairement distinct de la perte : le joueur se redresse (épaules droites, tête relevée),
// tend les deux mains vers les jetons, marque une courte pause, puis ramène les jetons vers lui.
const k = Math.min(1, 1 - (h.punterT - 1.1) / 1.8);
const straight = Math.sin(Math.min(1, k / 0.3) * (Math.PI / 2));
const reach = easeInOut(Math.min(1, k / 0.3));
const hold = easeInOut(Math.min(1, (k - 0.3) / 0.25));
const pull = easeInOut(Math.min(1, (k - 0.55) / 0.45));
rise = 0.055 * straight - 0.015 * pull;
lean = 0.16 - 0.2 * straight - 0.05 * pull;
aRx = -0.9 - 0.18 * straight - 0.14 * reach + 0.34 * pull;
aRy = -0.16 + 0.36 * reach - 0.2 * pull;
aRz = 0.24 - 0.16 * reach;
fRx = -1.05 + 0.95 * reach - 0.4 * pull;
handRx = -0.1 - 0.3 * reach - 0.15 * pull;
handRz = 0.15 * reach;
aLx = -0.9 - 0.16 * straight - 0.1 * reach + 0.28 * pull;
aLy = 0.16 + 0.3 * reach - 0.16 * pull;
aLz = -0.24 + 0.2 * reach;
fLx = -1.05 + 0.95 * reach - 0.4 * pull;
headPitch = 0.2 - 0.26 * straight + 0.14 * reach - 0.1 * pull;
headYaw = -0.18 * straight + 0.24 * reach + Math.sin(t * 2.2) * 0.04 * straight;
if (hold < 1) {
// courte pause : les mains restent tendues au-dessus des jetons avant de ramasser.
rise = 0.055 * straight;
}
} else if (h.punterMood === 'win' && h.punterT > 0) {
// Fin du geste : retour progressif à la position assise.
const k = Math.min(1, 1 - h.punterT / 1.1);
const env = 1 - easeInOut(k);
rise = 0.03 * env;
lean = 0.16 - env * 0.18;
aRx = -0.9 - env * 0.75;
aRy = -0.16 + env * 0.1;
aRz = 0.24 + env * 0.2;
fRx = -1.05 + env * 0.9;
handRx = 0.2;
handRz = 0.2;
aLx = -0.9 - env * 0.25;
fLx = -1.05 + env * 0.4;
headPitch = 0.2 - env * 0.18;
headYaw = Math.sin(t * 2.2) * 0.1;
} else if (h.punterMood === 'lose' && h.punterT > 0) {
const env = Math.sin(Math.min(1, 1 - h.punterT / 1.0) * Math.PI);
lean = 0.16 + env * 0.02;
headPitch = 0.2 + env * 0.32;
headYaw *= 0.2;
aLx = -0.9 + env * 0.15;
aRx = -0.9 + env * 0.15;
fLx = -1.05 - env * 0.25;
fRx = -1.05 - env * 0.25;
}
p.torso.position.y = SIT_TORSO_Y + breath;
p.torso.rotation.x = lean;
p.head.rotation.set(headPitch, headYaw, Math.sin(t * 0.5) * 0.03);
p.armL.rotation.set(aLx, aLy, aLz + breath * 0.6);
p.armR.rotation.set(aRx, aRy, aRz - breath * 0.6);
if (p.foreL) p.foreL.rotation.x = fLx;
if (p.foreR) p.foreR.rotation.x = fRx;
if (p.handL) p.handL.rotation.set(-0.08, 0, 0.06);
if (p.handR) p.handR.rotation.set(handRx, 0, handRz);
rig.group.position.y = 0.02 + rise;
}
