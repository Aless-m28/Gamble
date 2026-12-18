import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import type { QualityPreset } from '../../config/settings';

/**
 * Post-processing : bloom sur les enseignes, lustres et néons, puis sortie
 * tone-mappée (ACES + sRGB). Le bloom se désactive sur les appareils faibles.
 */
export class PostFX {
  private readonly composer: EffectComposer;
  private readonly renderPass: RenderPass;
  private readonly bloomPass: UnrealBloomPass;
  private readonly outputPass: OutputPass;
  private bloomEnabled: boolean;

  constructor(
    renderer: THREE.WebGLRenderer,
    scene: THREE.Scene,
    camera: THREE.PerspectiveCamera,
    preset: QualityPreset,
  ) {
    const size = renderer.getDrawingBufferSize(new THREE.Vector2());
    this.composer = new EffectComposer(renderer);
    this.composer.setPixelRatio(renderer.getPixelRatio());
    this.renderPass = new RenderPass(scene, camera);
    this.bloomPass = new UnrealBloomPass(
      new THREE.Vector2(size.x || 1, size.y || 1),
      preset.bloomStrength,
      0.45,
      1.05,
    );
    this.outputPass = new OutputPass();
    this.bloomEnabled = preset.bloom;
    this.bloomPass.enabled = preset.bloom;

    this.composer.addPass(this.renderPass);
    this.composer.addPass(this.bloomPass);
    this.composer.addPass(this.outputPass);
  }

  setSize(width: number, height: number): void {
    this.composer.setPixelRatio(this.composer.renderer.getPixelRatio());
    this.composer.setSize(width, height);
  }

  setBloom(enabled: boolean, strength?: number): void {
    this.bloomEnabled = enabled;
    this.bloomPass.enabled = enabled;
    if (strength !== undefined) this.bloomPass.strength = strength;
  }

  render(): void {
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
