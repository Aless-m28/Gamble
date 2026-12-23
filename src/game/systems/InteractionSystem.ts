import * as THREE from 'three';
import { PLAYER } from '../../config/settings';
import type { Interactable } from '../../three/scenes/HallScene';

const worldPos = new THREE.Vector3();
const forward = new THREE.Vector3();
const toTarget = new THREE.Vector3();

/**
 * Cherche l'objet interactif le plus aligné avec le regard du joueur,
 * dans la limite de distance et d'angle configurées.
 */
export function findInteractable(
  camera: THREE.Camera,
  interactables: Interactable[],
  maxDistance = PLAYER.interactDistance,
  minDot = PLAYER.interactAngle,
): Interactable | null {
  camera.getWorldPosition(worldPos);
  camera.getWorldDirection(forward);
  let best: Interactable | null = null;
  let bestScore = -Infinity;

  for (const item of interactables) {
    item.anchor.getWorldPosition(toTarget).add(item.anchorOffset);
    toTarget.sub(worldPos);
    const dist = toTarget.length();
    if (dist > maxDistance || dist < 0.01) continue;
    toTarget.divideScalar(dist);
    const dot = toTarget.dot(forward);
    // Phase 38 : s'asseoir au bar / entrer dans le bassin sont des cibles basses et
    // proches : cône d'angle élargi (+0,16) et priorité sur le comptoir décoratif
    // ou le décor voisin dès qu'elles sont dans le champ et à portée.
    const isSeat = item.seatBar !== undefined || item.poolEntry === true || item.seatSunbed !== undefined;
    if (dot < (isSeat ? minDot - 0.16 : minDot)) continue;
    // Priorité au meilleur alignement, puis à la proximité.
    const score = dot - dist * 0.04 + (isSeat ? 0.35 : 0);
    if (score > bestScore) {
      bestScore = score;
      best = item;
    }
  }
  return best;
}
