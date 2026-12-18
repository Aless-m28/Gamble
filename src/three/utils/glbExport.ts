import * as THREE from 'three';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';

/**
 * Exporte un objet Three.js (meshes + matériaux PBR) en fichier GLB binaire.
 * Les modèles du jeu sont construits par code ; cette fonction permet de les
 * sortir en .glb pour les ouvrir dans Blender ou les réutiliser tels quels.
 */
export async function exportObjectToGLB(object: THREE.Object3D): Promise<Blob> {
  const exporter = new GLTFExporter();
  const result = await exporter.parseAsync(object, { binary: true, onlyVisible: true });
  if (!(result instanceof ArrayBuffer)) {
    throw new Error('Export GLB inattendu : sortie non binaire');
  }
  return new Blob([result], { type: 'model/gltf-binary' });
}

/** Déclenche le téléchargement d'un objet au format .glb. */
export async function downloadObjectAsGLB(object: THREE.Object3D, filename: string): Promise<void> {
  const blob = await exportObjectToGLB(object);
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename.endsWith('.glb') ? filename : `${filename}.glb`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
