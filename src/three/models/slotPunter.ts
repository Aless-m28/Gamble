import { buildSegmentedCharacter, SEGMENTED_HIP_Y, type SegmentedCharacter } from './SegmentedCharacter';
import type { SlotMachine } from './SlotMachine';

/**
 * Phase 47 (lot 2) — joueur devant une machine à sous.
 * Personnage segmenté (12 maillages, géométries/matériau partagés) posé devant la
 * machine active : il tire le bras au lancement, regarde les rouleaux tourner, puis
 * réagit brièvement au gain ou à la perte. Aucun impact sur la logique du jeu.
 */
type Mode = 'idle' | 'pull' | 'watch' | 'win' | 'lose';

function easeOut(t: number): number {
  return 1 - Math.pow(1 - t, 3);
}
function easeInOut(t: number): number {
  return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
}

export class SlotPunter {
  private readonly rig: SegmentedCharacter;
  private readonly machine: SlotMachine;
  private mode: Mode = 'idle';
  private t = 0;

  constructor(machine: SlotMachine, low: boolean) {
    this.machine = machine;
    // Look chemise : joueur de machine à sous, distinct du croupier à gilet.
    this.rig = buildSegmentedCharacter('walker', { palette: 4, variant: 2, low, look: 'shirt' });
    this.rig.group.name = 'SlotPunter';
    // Devant la machine (face +Z locale), légèrement décalé pour laisser voir les rouleaux.
    this.rig.group.position.set(0.66, 0, 0.98);
    this.rig.group.rotation.y = Math.PI + 0.18;
    machine.group.add(this.rig.group);
    this.pose(0);
  }

  /** Lancement du tour : le bras se lève vers le levier puis redescend d'un coup sec. */
  pull(): void {
    this.mode = 'pull';
    this.t = 0.7;
  }

  /** Résultat du tour : réaction courte de gain ou de perte. */
  react(win: boolean): void {
    this.mode = win ? 'win' : 'lose';
    this.t = win ? 0.95 : 0.85;
  }

  dispose(): void {
    this.machine.group.remove(this.rig.group);
  }

  update(dt: number, elapsed: number): void {
    if (this.t > 0) {
      this.t -= dt;
      if (this.t <= 0) {
        this.mode = this.mode === 'pull' ? 'watch' : this.mode === 'watch' ? 'idle' : 'idle';
        this.t = 0;
      }
    }
    this.pose(elapsed);
  }

  private pose(elapsed: number): void {
    const p = this.rig.parts;
    const base = Math.sin(elapsed * 1.5) * 0.006;
    let lean = 0.08 + Math.sin(elapsed * 1.1) * 0.015;
    let headPitch = 0.02 + Math.sin(elapsed * 0.7) * 0.03;
    let headYaw = Math.sin(elapsed * 0.45) * 0.16;
    let aRx = 0.04 + base;
    let aRy = 0;
    let aRz = 0.08;
    let fRx = -0.18;
    let handRx = 0;
    let aLx = 0.04 + base;
    let aLz = -0.08;
    let fLx = -0.18;
    let hop = 0;
    if (this.mode === 'pull' && this.t > 0) {
      const k = Math.min(1, Math.max(0, 1 - this.t / 0.7));
      const up = k < 0.35 ? easeOut(k / 0.35) : 1;
      const pull = k >= 0.35 ? easeInOut((k - 0.35) / 0.65) : 0;
      lean = 0.08 + up * 0.1 - pull * 0.05;
      aRx = 0.04 - up * 2.2 + pull * 1.55;
      aRz = 0.08 + up * 0.34;
      fRx = -0.18 - up * 0.5 + pull * 0.55;
      handRx = -0.25 * up + pull * 0.35;
      headPitch = 0.02 - up * 0.08 + pull * 0.12;
      headYaw = 0.26 * up - pull * 0.12;
      aLx = 0.04 - pull * 0.2;
    } else if (this.mode === 'watch' && this.t > 0) {
      lean = 0.14 + Math.sin(elapsed * 1.2) * 0.015;
      headPitch = -0.06 + Math.sin(elapsed * 1.8) * 0.03;
      headYaw = Math.sin(elapsed * 0.6) * 0.1;
      aLx = -0.72;
      aLz = -0.26;
      fLx = -0.82;
      aRx = -0.72 + Math.sin(elapsed * 1.4) * 0.03;
      aRz = 0.26;
      fRx = -0.82;
    } else if (this.mode === 'win' && this.t > 0) {
      const env = Math.sin(Math.min(1, 1 - this.t / 0.95) * Math.PI);
      hop = env * 0.045;
      lean = 0.08 - env * 0.1;
      headPitch = 0.02 - env * 0.12;
      aRx = 0.04 - env * 2.45;
      aRz = 0.08 + env * 0.28;
      fRx = -0.18 - env * 0.35;
      handRx = 0.2 * env;
      aLx = 0.04 - env * 0.3;
      fLx = -0.18 - env * 0.25;
    } else if (this.mode === 'lose' && this.t > 0) {
      const env = Math.sin(Math.min(1, 1 - this.t / 0.85) * Math.PI);
      lean = 0.08 + env * 0.1;
      headPitch = 0.02 + env * 0.32;
      headYaw *= 0.2;
      aRx = 0.04 + env * 0.12;
      aLx = 0.04 + env * 0.12;
      fRx = -0.18 - env * 0.1;
      fLx = -0.18 - env * 0.1;
    }
    p.torso.position.y = SEGMENTED_HIP_Y + base;
    p.torso.rotation.set(lean, 0, Math.sin(elapsed * 0.5) * 0.02);
    p.head.rotation.set(headPitch, headYaw, 0);
    p.armL.rotation.set(aLx, 0, aLz);
    p.armR.rotation.set(aRx, aRy, aRz);
    if (p.foreL) p.foreL.rotation.x = fLx;
    if (p.foreR) p.foreR.rotation.x = fRx;
    if (p.handL) p.handL.rotation.set(0, 0, 0);
    if (p.handR) p.handR.rotation.set(handRx, 0, 0.05);
    if (p.legL) p.legL.rotation.x = 0.02;
    if (p.legR) p.legR.rotation.x = -0.02;
    if (p.shinL) p.shinL.rotation.x = 0.04;
    if (p.shinR) p.shinR.rotation.x = 0.04;
    this.rig.group.position.y = hop;
  }
}
