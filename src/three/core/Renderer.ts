import * as THREE from 'three';
import type { QualityPreset } from '../../config/settings';

/** Crée le moteur de rendu WebGL configuré pour un rendu PBR cinématographique. */
export function createRenderer(canvas: HTMLCanvasElement, preset: QualityPreset): THREE.WebGLRenderer {
  const renderer = new THREE.WebGLRenderer({
    canvas,
    // Antialiasing matériel toujours actif : la scène n'est construite qu'une fois
    // et on ne peut plus recréer le contexte selon la qualité.
    antialias: true,
    powerPreference: 'high-performance',
    stencil: false,
  });
  // Les compteurs (draw calls, triangles) sont remis à zéro une fois par image par la boucle de jeu,
  // pour inclure les passes d'ombre, les reflets et le post-traitement.
  renderer.info.autoReset = false;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.96;
  renderer.shadowMap.enabled = preset.shadows;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  // Ombres statiques : la shadow map n'est recalculée que sur demande
  // (démarrage, changement de qualité) et pas à chaque image.
  renderer.shadowMap.autoUpdate = false;
  renderer.shadowMap.needsUpdate = true;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, preset.pixelRatio));
  renderer.setSize(window.innerWidth, window.innerHeight, false);
  return renderer;
}
