import { PLAYER } from '../../config/settings';
import { wheelZoomDelta } from './zoom';

/**
 * Gestion unifiée des entrées PC (clavier + souris avec verrouillage du pointeur)
 * et mobile (joystick virtuel + glissement caméra alimentés par l'UI tactile).
 */
export class InputManager {
  private readonly keys = new Set<string>();
  private joystickX = 0;
  private joystickZ = 0;
  private lookX = 0;
  private lookY = 0;
  /** Phase 41 — accumulation de zoom (molette souris / pincement tactile). */
  private zoomDelta = 0;
  private interactRequested = false;
  private enabled = false;
  private locked = false;
  private readonly canvas: HTMLCanvasElement;

  onEscape: (() => void) | null = null;
  onPointerLockChange: ((locked: boolean) => void) | null = null;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('blur', this.handleBlur);
    document.addEventListener('pointerlockchange', this.handlePointerLockChange);
    document.addEventListener('mousemove', this.handleMouseMove);
    canvas.addEventListener('wheel', this.handleWheel, { passive: false });
    canvas.addEventListener('click', this.handleCanvasClick);
    canvas.addEventListener('contextmenu', this.preventContextMenu);
  }

  setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    if (!enabled) {
      this.keys.clear();
      this.joystickX = 0;
      this.joystickZ = 0;
      this.lookX = 0;
      this.lookY = 0;
      this.zoomDelta = 0;
      this.interactRequested = false;
    }
  }

  private handleKeyDown = (e: KeyboardEvent): void => {
    if (e.code === 'Escape') {
      this.onEscape?.();
      return;
    }
    if (!this.enabled) return;
    if (e.code === 'KeyE' && !e.repeat) {
      this.interactRequested = true;
      e.preventDefault();
      return;
    }
    if (MOVEMENT_CODES.has(e.code)) {
      this.keys.add(e.code);
      e.preventDefault();
    }
  };

  private handleKeyUp = (e: KeyboardEvent): void => {
    this.keys.delete(e.code);
  };

  private handleBlur = (): void => {
    this.keys.clear();
  };

  private handleCanvasClick = (): void => {
    if (!this.enabled) return;
    if (!this.locked && !isCoarsePointer()) {
      this.requestPointerLock();
    }
  };

  private preventContextMenu = (e: Event): void => {
    e.preventDefault();
  };

  private handleMouseMove = (e: MouseEvent): void => {
    if (!this.enabled || !this.locked) return;
    this.lookX += e.movementX * PLAYER.mouseSensitivity;
    this.lookY += e.movementY * PLAYER.mouseSensitivity;
  };

  /** Phase 41 — la molette zoome la vue (deltaY > 0 = dézoomer, deltaY < 0 = zoomer). */
  private handleWheel = (e: WheelEvent): void => {
    if (!this.enabled) return;
    e.preventDefault();
    this.zoomDelta += wheelZoomDelta(e.deltaY);
  };

  private handlePointerLockChange = (): void => {
    const nowLocked = document.pointerLockElement === this.canvas;
    const wasLocked = this.locked;
    this.locked = nowLocked;
    this.onPointerLockChange?.(nowLocked);
    // Perte du verrou (Échap ou clic ailleurs) alors qu'on joue : on ouvre la pause.
    if (wasLocked && !nowLocked && this.enabled) {
      this.onEscape?.();
    }
  };

  requestPointerLock(): void {
    if (document.pointerLockElement === this.canvas) return;
    try {
      const result = this.canvas.requestPointerLock() as unknown as Promise<void> | undefined;
      if (result && typeof result.catch === 'function') result.catch(() => undefined);
    } catch {
      // Certains navigateurs refusent sans geste utilisateur : le joueur peut cliquer.
    }
  }

  exitPointerLock(): void {
    if (document.pointerLockElement === this.canvas) document.exitPointerLock();
  }

  isPointerLocked(): boolean {
    return this.locked;
  }

  // --- API tactile (appelée par les contrôles à l'écran) ---
  setJoystick(x: number, z: number): void {
    if (!this.enabled) return;
    this.joystickX = x;
    this.joystickZ = z;
  }

  addTouchLook(dx: number, dy: number): void {
    if (!this.enabled) return;
    this.lookX += dx * PLAYER.touchLookSensitivity;
    this.lookY += dy * PLAYER.touchLookSensitivity;
  }

  /** Phase 41 — zoom tactile (pincement) ou molette, en delta de FOV. */
  addZoom(delta: number): void {
    if (!this.enabled || !Number.isFinite(delta)) return;
    this.zoomDelta += delta;
  }

  consumeZoom(): number {
    const z = this.zoomDelta;
    this.zoomDelta = 0;
    return z;
  }

  triggerInteract(): void {
    if (this.enabled) this.interactRequested = true;
  }

  /** Axes de déplacement : x = droite (+1) / gauche (-1), z = avant (+1) / arrière (-1). */
  getMoveAxes(): { x: number; z: number } {
    let x = 0;
    let z = 0;
    if (this.keys.has('KeyD')) x += 1;
    if (this.keys.has('KeyA') || this.keys.has('KeyQ')) x -= 1;
    if (this.keys.has('KeyW') || this.keys.has('KeyZ')) z += 1;
    if (this.keys.has('KeyS')) z -= 1;
    x += this.joystickX;
    z += this.joystickZ;
    const len = Math.hypot(x, z);
    if (len > 1) {
      x /= len;
      z /= len;
    }
    return { x, z };
  }

  consumeLook(): { x: number; y: number } {
    const look = { x: this.lookX, y: this.lookY };
    this.lookX = 0;
    this.lookY = 0;
    return look;
  }

  consumeInteract(): boolean {
    const r = this.interactRequested;
    this.interactRequested = false;
    return r;
  }

  dispose(): void {
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('blur', this.handleBlur);
    document.removeEventListener('pointerlockchange', this.handlePointerLockChange);
    document.removeEventListener('mousemove', this.handleMouseMove);
    this.canvas.removeEventListener('wheel', this.handleWheel);
    this.canvas.removeEventListener('click', this.handleCanvasClick);
    this.canvas.removeEventListener('contextmenu', this.preventContextMenu);
  }
}

const MOVEMENT_CODES = new Set([
  'KeyW',
  'KeyZ',
  'KeyA',
  'KeyQ',
  'KeyS',
  'KeyD',
  'ArrowUp',
  'ArrowDown',
  'ArrowLeft',
  'ArrowRight',
]);

export function isCoarsePointer(): boolean {
  return window.matchMedia('(pointer: coarse)').matches;
}
