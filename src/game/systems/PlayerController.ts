import * as THREE from 'three';
import { PLAYER } from '../../config/settings';
import { PLAYER_SPAWN } from '../../data/hall';
import { STEP_DOWN, STEP_UP } from '../../data/rooms';
import type { InputManager } from '../input/InputManager';
import type { CollisionSystem } from './CollisionSystem';

export type FloorResolver = (x: number, z: number, currentY: number) => number;

const GRAVITY = 18;

/**
 * Contrôleur du joueur : caméra à la première personne, déplacement fluide avec
 * accélération, amortissement, léger balancement de marche et collisions avec glissement.
 * Étape 3 : hauteur aux pieds (`y`), marches de l'escalier, paliers et gravité.
 */
export class PlayerController {
  readonly position = new THREE.Vector2(PLAYER_SPAWN.x, PLAYER_SPAWN.z);
  /** Hauteur des pieds (0 = rez-de-chaussée, UPPER_Y = étage). */
  y = 0;
  yaw: number = PLAYER_SPAWN.yaw;
  pitch = 0;

  private readonly velocity = new THREE.Vector2();
  private vy = 0;
  private floorResolver: FloorResolver | null = null;
  private bobTime = 0;
  private bobOffset = 0;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly forward = new THREE.Vector2();
  private readonly right = new THREE.Vector2();

  constructor(camera: THREE.PerspectiveCamera) {
    this.camera = camera;
    this.applyCamera();
  }

  /** Branche le calcul de hauteur du sol (escalier, mezzanine, étage, cabine). */
  setFloorResolver(fn: FloorResolver | null): void {
    this.floorResolver = fn;
  }

  reset(): void {
    this.position.set(PLAYER_SPAWN.x, PLAYER_SPAWN.z);
    this.y = 0;
    this.vy = 0;
    this.yaw = PLAYER_SPAWN.yaw;
    this.pitch = 0;
    this.velocity.set(0, 0);
    this.applyCamera();
  }

  update(dt: number, input: InputManager, collision: CollisionSystem, active: boolean): void {
    const look = input.consumeLook();
    if (active) {
      this.yaw -= look.x;
      this.pitch = THREE.MathUtils.clamp(this.pitch - look.y, -PLAYER.pitchLimit, PLAYER.pitchLimit);
    }

    const axes = active ? input.getMoveAxes() : { x: 0, z: 0 };
    // Vecteurs de base au sol : forward = -Z tourné par yaw, right = +X tourné par yaw.
    this.forward.set(-Math.sin(this.yaw), -Math.cos(this.yaw));
    this.right.set(Math.cos(this.yaw), -Math.sin(this.yaw));

    const desiredX = (this.forward.x * axes.z + this.right.x * axes.x) * PLAYER.walkSpeed;
    const desiredZ = (this.forward.y * axes.z + this.right.y * axes.x) * PLAYER.walkSpeed;

    if (axes.x !== 0 || axes.z !== 0) {
      const k = 1 - Math.exp(-PLAYER.acceleration * dt);
      this.velocity.x += (desiredX - this.velocity.x) * k;
      this.velocity.y += (desiredZ - this.velocity.y) * k;
    } else {
      const damp = Math.exp(-PLAYER.damping * dt);
      this.velocity.multiplyScalar(damp);
      if (this.velocity.lengthSq() < 0.0004) this.velocity.set(0, 0);
    }

    const next = collision.move(
      { x: this.position.x, z: this.position.y },
      { x: this.velocity.x * dt, z: this.velocity.y * dt },
      PLAYER.radius,
    );
    this.position.set(next.x, next.z);

    // Vertical : suivre les marches de l'escalier, rester sur le palier, tomber proprement.
    const floor = this.floorResolver ? this.floorResolver(next.x, next.z, this.y) : 0;
    if (floor >= this.y - 1e-4) {
      if (floor <= this.y + STEP_UP + 1e-4) {
        this.y = floor;
        this.vy = 0;
      }
    } else if (this.y - floor <= STEP_DOWN) {
      // Descente d'une marche ou d'un plan incliné : on colle au sol.
      this.y = floor;
      this.vy = 0;
    } else {
      // Chute libre (bord, cabine) : gravité cohérente jusqu'au sol.
      this.vy -= GRAVITY * dt;
      this.y += this.vy * dt;
      if (this.y <= floor) {
        this.y = floor;
        this.vy = 0;
      }
    }

    // Balancement de marche, uniquement quand le joueur avance réellement.
    const speed = this.velocity.length();
    const moving = active && speed > 0.4;
    if (moving) {
      this.bobTime += dt * PLAYER.bobFrequency * Math.min(1.25, speed / PLAYER.walkSpeed);
      this.bobOffset = Math.sin(this.bobTime) * PLAYER.bobAmplitude;
    } else {
      this.bobOffset += (0 - this.bobOffset) * Math.min(1, dt * 10);
    }

    this.applyCamera();
  }

  /** Replace le joueur à une position, une orientation et une hauteur données. */
  setPose(x: number, z: number, yaw: number, pitch = 0, y = 0): void {
    this.position.set(x, z);
    this.y = y;
    this.vy = 0;
    this.yaw = yaw;
    this.pitch = pitch;
    this.velocity.set(0, 0);
    this.applyCamera();
  }

  /** Force la hauteur des pieds (cabine d'ascenseur en mouvement). */
  setY(y: number): void {
    this.y = y;
    this.vy = 0;
    this.applyCamera();
  }

  private applyCamera(): void {
    this.camera.position.set(this.position.x, this.y + PLAYER.eyeHeight + this.bobOffset, this.position.y);
    this.camera.rotation.set(this.pitch, this.yaw, 0, 'YXZ');
  }
}
