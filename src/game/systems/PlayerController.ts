import * as THREE from 'three';
import { PLAYER } from '../../config/settings';
import { PLAYER_SPAWN } from '../../data/hall';
import type { InputManager } from '../input/InputManager';
import type { CollisionSystem } from './CollisionSystem';

/**
 * Contrôleur du joueur : caméra à la première personne, déplacement fluide avec
 * accélération, amortissement, léger balancement de marche et collisions avec glissement.
 */
export class PlayerController {
  readonly position = new THREE.Vector2(PLAYER_SPAWN.x, PLAYER_SPAWN.z);
  yaw: number = PLAYER_SPAWN.yaw;
  pitch = 0;

  private readonly velocity = new THREE.Vector2();
  private bobTime = 0;
  private bobOffset = 0;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly forward = new THREE.Vector2();
  private readonly right = new THREE.Vector2();

  constructor(camera: THREE.PerspectiveCamera) {
    this.camera = camera;
    this.applyCamera();
  }

  reset(): void {
    this.position.set(PLAYER_SPAWN.x, PLAYER_SPAWN.z);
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

  /** Replace le joueur à une position et une orientation données (téléportation). */
  setPose(x: number, z: number, yaw: number, pitch = 0): void {
    this.position.set(x, z);
    this.yaw = yaw;
    this.pitch = pitch;
    this.velocity.set(0, 0);
    this.applyCamera();
  }

  private applyCamera(): void {
    this.camera.position.set(this.position.x, PLAYER.eyeHeight + this.bobOffset, this.position.y);
    this.camera.rotation.set(this.pitch, this.yaw, 0, 'YXZ');
  }
}
