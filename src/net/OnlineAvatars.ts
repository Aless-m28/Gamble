import * as THREE from 'three';
import { instantiateModel, tintCharacter } from '../three/assets/ModelLibrary';
import { avatarAccent, lerpAngle, planarDistance, smoothFactor, uniquePresence } from './onlineLogic';
import { useOnlineStore, type PresencePlayer } from './onlineStore';

/**
 * Avatars des autres joueurs en ligne dans la scène 3D (uniquement dans la salle
 * courante). Modèles Blender existants (`patron.glb`), teintés par avatar, pseudo
 * au-dessus de la tête, déplacements interpolés et animation de marche.
 * Aucun impact quand personne n'est en ligne : le groupe reste vide.
 */

const PALETTES: Record<string, { suit: number; vest: number; hair: number }> = {
  fox: { suit: 0x6e3410, vest: 0xff9d4d, hair: 0x2c1b10 },
  wolf: { suit: 0x25324a, vest: 0x8fa8c8, hair: 0x1a1612 },
  owl: { suit: 0x3a2a14, vest: 0xc9a36b, hair: 0x241a14 },
  tiger: { suit: 0x5a2a08, vest: 0xffb347, hair: 0x2c1b10 },
  panda: { suit: 0x1c1c22, vest: 0xe8e4dc, hair: 0x0e0c0c },
  falcon: { suit: 0x123a52, vest: 0x7fd0ff, hair: 0x0e0c0c },
  shark: { suit: 0x1b2c4a, vest: 0x5c8fe0, hair: 0x101014 },
  viper: { suit: 0x103b2e, vest: 0x7ddc7d, hair: 0x1a1420 },
};
const SKIN = 0xe7b891;

interface Parts {
  head: THREE.Object3D | null;
  armL: THREE.Object3D | null;
  armR: THREE.Object3D | null;
  legL: THREE.Object3D | null;
  legR: THREE.Object3D | null;
}

interface AvatarEntry {
  group: THREE.Group;
  label: THREE.Sprite;
  texture: THREE.CanvasTexture;
  parts: Parts;
  x: number;
  z: number;
  yaw: number;
  targetX: number;
  targetZ: number;
  targetYaw: number;
  phase: number;
  walk: number;
  avatar: string;
  name: string;
  proc: boolean;
}

function findParts(root: THREE.Object3D): Parts {
  return {
    head: root.getObjectByName('Head') ?? null,
    armL: root.getObjectByName('ArmL') ?? null,
    armR: root.getObjectByName('ArmR') ?? null,
    legL: root.getObjectByName('LegL') ?? null,
    legR: root.getObjectByName('LegR') ?? null,
  };
}

function makeLabel(name: string, accent: string): { sprite: THREE.Sprite; texture: THREE.CanvasTexture } {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.font = 'bold 56px "Segoe UI", system-ui, sans-serif';
    const textWidth = Math.min(460, ctx.measureText(name).width);
    const w = textWidth + 64;
    const x = (canvas.width - w) / 2;
    ctx.fillStyle = 'rgba(10, 8, 14, 0.78)';
    ctx.beginPath();
    ctx.roundRect(x, 26, w, 76, 38);
    ctx.fill();
    ctx.lineWidth = 4;
    ctx.strokeStyle = accent;
    ctx.stroke();
    ctx.fillStyle = '#fff6e2';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(name, canvas.width / 2, 66, 440);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const material = new THREE.SpriteMaterial({ map: texture, transparent: true, depthWrite: false });
  const sprite = new THREE.Sprite(material);
  sprite.scale.set(1.9, 0.475, 1);
  sprite.position.set(0, 2.12, 0);
  return { sprite, texture };
}

/** Repli procédural si le modèle Blender n'est pas chargé (même silhouette simple). */
function fallbackBody(accent: number): { group: THREE.Group; parts: Parts } {
  const group = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({ color: 0x1c2333, roughness: 0.7 });
  const vest = new THREE.MeshStandardMaterial({ color: accent, roughness: 0.6 });
  const skin = new THREE.MeshStandardMaterial({ color: SKIN, roughness: 0.7 });
  const limb = (x: number, y: number, w: number, h: number, m: THREE.Material, name: string): THREE.Mesh => {
    const pivot = new THREE.Group();
    pivot.name = name;
    pivot.position.set(x, y, 0);
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, w), m);
    mesh.position.y = -h / 2;
    mesh.castShadow = false;
    pivot.add(mesh);
    group.add(pivot);
    return mesh;
  };
  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.23, 0.62, 10), vest);
  torso.position.y = 1.12;
  group.add(torso);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.145, 14, 10), skin);
  head.position.y = 1.62;
  group.add(head);
  limb(0.24, 1.4, 0.09, 0.56, mat, 'ArmR');
  limb(-0.24, 1.4, 0.09, 0.56, mat, 'ArmL');
  limb(0.1, 0.8, 0.13, 0.78, mat, 'LegR');
  limb(-0.1, 0.8, 0.13, 0.78, mat, 'LegL');
  return { group, parts: findParts(group) };
}

export class OnlineAvatars {
  readonly group = new THREE.Group();
  private readonly entries = new Map<string, AvatarEntry>();
  private readonly materialCache = new Map<string, THREE.Material>();

  constructor() {
    this.group.name = 'OnlineAvatars';
  }

  update(dt: number, elapsed: number): void {
    const state = useOnlineStore.getState();
    const others: PresencePlayer[] = state.status === 'online' ? uniquePresence(state.presence.filter((p) => !p.bot)) : [];
    const wanted = new Set<string>();

    for (const p of others) {
      wanted.add(p.socketId);
      let entry = this.entries.get(p.socketId);
      if (!entry) {
        entry = this.createEntry(p);
        this.entries.set(p.socketId, entry);
        this.group.add(entry.group);
      } else if (entry.name !== p.name || entry.avatar !== p.avatar) {
        // Changement de profil : on recrée proprement l'avatar.
        this.removeEntry(p.socketId, entry);
        entry = this.createEntry(p);
        this.entries.set(p.socketId, entry);
        this.group.add(entry.group);
      }
      entry.targetX = p.x;
      entry.targetZ = p.z;
      entry.targetYaw = p.yaw;
    }

    for (const [id, entry] of this.entries) {
      if (!wanted.has(id)) {
        this.removeEntry(id, entry);
        continue;
      }
      const beforeX = entry.x;
      const beforeZ = entry.z;
      const f = smoothFactor(dt, 9);
      entry.x += (entry.targetX - entry.x) * f;
      entry.z += (entry.targetZ - entry.z) * f;
      const moved = planarDistance(beforeX, beforeZ, entry.x, entry.z);
      const speed = dt > 0 ? moved / dt : 0;
      // Le modèle regarde vers +Z ; le joueur regarde vers (-sin yaw, -cos yaw).
      const modelTargetYaw = entry.targetYaw + Math.PI;
      entry.yaw = lerpAngle(entry.yaw, modelTargetYaw, smoothFactor(dt, 8));
      entry.group.position.set(entry.x, 0, entry.z);
      entry.group.rotation.y = entry.yaw;

      // Animation de marche : jambes et bras en opposition, retour au repos à l'arrêt.
      const targetWalk = speed > 0.35 ? 1 : 0;
      entry.walk += (targetWalk - entry.walk) * Math.min(1, dt * 10);
      entry.phase += dt * 7.4 * entry.walk;
      const swing = Math.sin(entry.phase) * entry.walk;
      const parts = entry.parts;
      if (parts.legL) parts.legL.rotation.x = swing * 0.55;
      if (parts.legR) parts.legR.rotation.x = -swing * 0.55;
      if (parts.armL) parts.armL.rotation.x = -swing * 0.42;
      if (parts.armR) parts.armR.rotation.x = swing * 0.42;
      if (parts.head) {
        parts.head.rotation.y = Math.sin(elapsed * 0.6 + entry.phase * 0.2) * 0.1;
        parts.head.rotation.x = 0;
      }
      entry.group.position.y = Math.abs(swing) * 0.03;
    }
  }

  private createEntry(p: PresencePlayer): AvatarEntry {
    const palette = PALETTES[p.avatar] ?? PALETTES.fox!;
    const accent = new THREE.Color(avatarAccent(p.avatar)).getHex();
    const glb = instantiateModel('patron', false);
    let group: THREE.Group;
    let parts: Parts;
    let proc = false;
    if (glb) {
      tintCharacter(glb, { Suit: palette.suit, Vest: palette.vest, Skin: SKIN, Hair: palette.hair, Hat: palette.hair, Shoe: 0x0d0c0e, Shirt: 0xf4f1ea }, this.materialCache);
      group = glb;
      parts = findParts(glb);
    } else {
      const fb = fallbackBody(accent);
      group = fb.group;
      parts = fb.parts;
      proc = true;
    }
    const { sprite, texture } = makeLabel(p.name, avatarAccent(p.avatar));
    group.add(sprite);
    return {
      group, label: sprite, texture, parts, x: p.x, z: p.z, yaw: p.yaw + Math.PI,
      targetX: p.x, targetZ: p.z, targetYaw: p.yaw, phase: Math.random() * 6, walk: 0,
      avatar: p.avatar, name: p.name, proc,
    };
  }

  private removeEntry(id: string, entry: AvatarEntry): void {
    this.group.remove(entry.group);
    entry.texture.dispose();
    (entry.label.material as THREE.SpriteMaterial).dispose();
    if (entry.proc) {
      entry.group.traverse((obj) => {
        const mesh = obj as THREE.Mesh;
        if (mesh.isMesh) {
          mesh.geometry.dispose();
          (mesh.material as THREE.Material).dispose();
        }
      });
    }
    this.entries.delete(id);
  }

  dispose(): void {
    for (const [id, entry] of [...this.entries]) this.removeEntry(id, entry);
    for (const mat of this.materialCache.values()) mat.dispose();
    this.materialCache.clear();
  }
}
