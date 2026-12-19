import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import type { QualityPreset } from '../../config/settings';

/**
 * Post-processing : bloom sur les enseignes, lustres et néons, puis sortie
 * tone-mappée (ACES + sRGB). Quand le bloom est désactivé, la scène est rendue
 * directement (aucun passage par EffectComposer ni par les render targets).
 * Le bloom est calculé à résolution réduite (voir `preset.bloomScale`).
 */
export class PostFX {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly composer: EffectComposer;
  private readonly renderPass: RenderPass;
  private readonly bloomPass: UnrealBloomPass;
  private readonly outputPass: OutputPass;
  private bloomEnabled: boolean;
  private bloomScale: number;

  constructor(
    renderer: THREE.WebGLRenderer,
    scene: THREE.Scene,
    camera: THREE.PerspectiveCamera,
    preset: QualityPreset,
  ) {
    this.renderer = renderer;
    this.scene = scene;
    this.camera = camera;
    const size = renderer.getDrawingBufferSize(new THREE.Vector2());
    this.bloomScale = preset.bloomScale;
    this.composer = new EffectComposer(renderer);
    this.composer.setPixelRatio(renderer.getPixelRatio());
    // Phase 22 : MSAA 4× sur les cibles du compositeur. Sans cela, le rendu via
    // EffectComposer perdait l'antialiasing matériel et les lignes fines scintillaient.
    const targets = this.composer as unknown as {
      renderTarget1?: THREE.WebGLRenderTarget;
      renderTarget2?: THREE.WebGLRenderTarget;
    };
    if (targets.renderTarget1) targets.renderTarget1.samples = 4;
    if (targets.renderTarget2) targets.renderTarget2.samples = 4;
    this.renderPass = new RenderPass(scene, camera);
    this.bloomPass = new UnrealBloomPass(
      new THREE.Vector2((size.x || 1) * this.bloomScale, (size.y || 1) * this.bloomScale),
      preset.bloomStrength,
      0.32,
      1.18,
    );
    // Le bloom travaille à résolution réduite : moins de pixels, même rendu.
    const originalSetSize = this.bloomPass.setSize.bind(this.bloomPass);
    this.bloomPass.setSize = (width: number, height: number) => {
      originalSetSize(Math.max(1, Math.round(width * this.bloomScale)), Math.max(1, Math.round(height * this.bloomScale)));
    };
    this.outputPass = new OutputPass();
    this.bloomEnabled = preset.bloom;
    this.bloomPass.enabled = preset.bloom;

    this.composer.addPass(this.renderPass);
    this.composer.addPass(this.bloomPass);
    this.composer.addPass(this.outputPass);
  }

  setSize(width: number, height: number): void {
    this.composer.setPixelRatio(this.renderer.getPixelRatio());
    this.composer.setSize(width, height);
    const targets = this.composer as unknown as {
      renderTarget1?: THREE.WebGLRenderTarget;
      renderTarget2?: THREE.WebGLRenderTarget;
    };
    if (targets.renderTarget1) targets.renderTarget1.samples = 4;
    if (targets.renderTarget2) targets.renderTarget2.samples = 4;
  }

  setBloom(enabled: boolean, strength?: number, scale?: number): void {
    this.bloomEnabled = enabled;
    this.bloomPass.enabled = enabled;
    if (strength !== undefined) this.bloomPass.strength = strength;
    if (scale !== undefined && scale !== this.bloomScale) {
      this.bloomScale = scale;
      const size = this.renderer.getDrawingBufferSize(new THREE.Vector2());
      this.bloomPass.setSize(size.x, size.y);
    }
  }

  render(): void {
    if (!this.bloomEnabled) {
      // Rendu direct : tone mapping ACES et sRGB sont appliqués par le renderer.
      this.renderer.setRenderTarget(null);
      this.renderer.render(this.scene, this.camera);
      return;
    }
    this.composer.render();
  }

  isBloomEnabled(): boolean {
    return this.bloomEnabled;
  }

  dispose(): void {
    this.composer.dispose();
    this.bloomPass.dispose();
    this.outputPass.dispose();
    this.renderPass.dispose();
  }
}
