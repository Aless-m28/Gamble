import type { Object3D } from 'three';

/**
 * Étape 10 — retire le médaillon central (disque + anneau + losange dorés) des GLB
 * de table de poker. Ce décor était cuit dans le modèle Blender et se dessinait
 * par-dessus la carte centrale du tableau. Les modèles sont régénérés sans ces
 * nœuds ; ce garde-fou protège aussi les GLB plus anciens.
 */
export function stripPokerCenterMedallion(root: Object3D): number {
  const doomed: Object3D[] = [];
  root.traverse((obj) => {
    if (/^medaillon/i.test(obj.name)) doomed.push(obj);
  });
  let removed = 0;
  for (const obj of doomed) {
    if (!obj.parent) continue;
    obj.parent.remove(obj);
    removed += 1;
  }
  return removed;
}
