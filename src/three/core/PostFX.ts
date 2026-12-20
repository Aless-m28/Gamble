import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import type { QualityPreset } from '../../config/settings';

/**
 * Phase 32 — Étalonnage final : vignette douce, contraste, saturation et teinte
 * chaude « palace ». Le pass s'exécute avant OutputPass (espace linéaire HDR) :
 * le tone mapping ACES et la conversion sRGB restent inchangés.
 */
const GradeVignetteShader = {
  uniforms: {
    tDiffuse: { value: null as THREE.Texture | null },
    uVignette: { value: 0.4 },
    uSaturation: { value: 1.1 },
    uContrast: { value: 1.06 },
    uWarmth: { value: 0.5 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float uVignette;
    uniform float uSaturation;
    uniform float uContrast;
    uniform float uWarmth;
    varying vec2 vUv;
    void main() {
      vec4 texel = texture2D(tDiffuse, vUv);
      vec3 c = texel.rgb;
      float luma = dot(c, vec3(0.2126, 0.7152, 0.0722));
      // Saturation préservée autour de la luminance.
      c = mix(vec3(luma), c, uSaturation);
      // Contraste doux autour du gris moyen (sans écraser les noirs).
      c = max(vec3(0.0), (c - vec3(0.18)) * uContrast + vec3(0.18));
      // Teinte chaude sur les hautes lumières, ombres légèrement froides.
      vec3 warm = c * vec3(1.045, 0.995, 0.94);
      vec3 cool = c * vec3(0.96, 0.985, 1.05);
      c = mix(c, mix(cool, warm, smoothstep(0.02, 0.7, luma)), uWarmth);
      // Vignette elliptique douce.
      vec2 d = (vUv - 0.5) * vec2(1.08, 1.0);
      float vig = smoothstep(0.86, 0.3, length(d));
      c *= mix(1.0 - uVignette, 1.0, vig);
      gl_FragColor = vec4(c, texel.a);
    }
  `,
};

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
  private readonly gradePass: ShaderPass;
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
      0.44,
      1.22,
    );
    // Le bloom travaille à résolution réduite : moins de pixels, même rendu.
    const originalSetSize = this.bloomPass.setSize.bind(this.bloomPass);
    this.bloomPass.setSize = (width: number, height: number) => {
      originalSetSize(Math.max(1, Math.round(width * this.bloomScale)), Math.max(1, Math.round(height * this.bloomScale)));
    };
    this.outputPass = new OutputPass();
    this.gradePass = new ShaderPass(GradeVignetteShader);
    this.gradePass.uniforms.uVignette!.value = 0.42;
    this.gradePass.uniforms.uSaturation!.value = 1.07;
    this.gradePass.uniforms.uContrast!.value = 1.05;
    this.gradePass.uniforms.uWarmth!.value = 0.4;
    this.bloomEnabled = preset.bloom;
    this.bloomPass.enabled = preset.bloom;

    this.composer.addPass(this.renderPass);
    this.composer.addPass(this.bloomPass);
    this.composer.addPass(this.gradePass);
    this.composer.addPass(this.outputPass);
  }

  /** Règle l'étalonnage final (vignette, saturation, contraste). */
  setGrade(vignette: number, saturation = 1.07, contrast = 1.05, warmth = 0.4): void {
    this.gradePass.uniforms.uVignette!.value = vignette;
    this.gradePass.uniforms.uSaturation!.value = saturation;
    this.gradePass.uniforms.uContrast!.value = contrast;
    this.gradePass.uniforms.uWarmth!.value = warmth;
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
    this.gradePass.dispose();
    this.outputPass.dispose();
    this.renderPass.dispose();
  }
}
