import { useEffect, useRef } from 'react';
import { cappedPixelRatio } from '../config/settings';
import * as THREE from 'three';
import { instantiateModel } from './assets/ModelLibrary';

/**
 * Scène 3D réelle (Three.js) pour les activités bonus de la Phase 8 :
 * charge les GLB Blender `video_poker.glb`, `bingo_machine.glb` et
 * `daily_wheel.glb` (générés par `tools/blender/bonus.py` et la CI).
 * Si le GLB est absent (build local sans Blender), une scène procédurale de
 * secours est construite à la place.
 */
export type BonusModel = 'video_poker' | 'bingo_machine' | 'daily_wheel';

interface BonusStageProps {
  model: BonusModel;
  /** Angle imposé (radians) pour la roue ; sinon rotation automatique. */
  angle?: number;
  /** Graine d'animation (change à chaque tour de roue / tirage). */
  pulse?: number;
  accent?: string;
  height?: number;
  label?: string;
}

function fallbackModel(model: BonusModel, accent: string): THREE.Group {
  const g = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({ color: new THREE.Color(accent), metalness: 0.55, roughness: 0.28, emissive: new THREE.Color(accent), emissiveIntensity: 0.25 });
  const gold = new THREE.MeshStandardMaterial({ color: 0xe7b64a, metalness: 0.85, roughness: 0.22 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x1a1626, metalness: 0.4, roughness: 0.5 });
  if (model === 'daily_wheel') {
    const rim = new THREE.Mesh(new THREE.TorusGeometry(1.05, 0.1, 14, 40), gold);
    const disc = new THREE.Mesh(new THREE.CylinderGeometry(1.0, 1.0, 0.14, 40), mat);
    disc.rotation.x = Math.PI / 2;
    g.add(rim, disc);
    for (let i = 0; i < 8; i++) {
      const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.9, 0.16), i % 2 ? gold : dark);
      const a = (i / 8) * Math.PI * 2;
      spoke.position.set(Math.sin(a) * 0.48, Math.cos(a) * 0.48, 0.02);
      spoke.rotation.z = -a;
      g.add(spoke);
    }
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.24, 20), gold);
    hub.rotation.x = Math.PI / 2;
    g.add(hub);
  } else if (model === 'bingo_machine') {
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.75, 0.34, 24), dark);
    base.position.y = -0.75;
    const cage = new THREE.Mesh(new THREE.SphereGeometry(0.95, 20, 16, 0, Math.PI * 2, 0, Math.PI), new THREE.MeshStandardMaterial({ color: 0x9fd0ff, transparent: true, opacity: 0.28, roughness: 0.1, metalness: 0.3 }));
    cage.material.side = THREE.DoubleSide;
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.98, 0.06, 10, 32), gold);
    ring.rotation.x = Math.PI / 2;
    g.add(base, cage, ring);
    for (let i = 0; i < 9; i++) {
      const ball = new THREE.Mesh(new THREE.SphereGeometry(0.16, 14, 10), new THREE.MeshStandardMaterial({ color: new THREE.Color().setHSL((i / 9) * 0.9, 0.75, 0.6), roughness: 0.35 }));
      ball.position.set(Math.sin(i * 1.7) * 0.45, -0.3 + Math.cos(i * 2.3) * 0.35, Math.sin(i * 0.9) * 0.4);
      ball.userData.ball = i;
      g.add(ball);
    }
  } else {
    const body = new THREE.Mesh(new THREE.BoxGeometry(1.7, 1.05, 0.7), dark);
    const screen = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.6, 0.06), new THREE.MeshStandardMaterial({ color: 0x14213d, emissive: 0x2f6bff, emissiveIntensity: 0.35 }));
    screen.position.set(0, 0.12, 0.36);
    const trim = new THREE.Mesh(new THREE.BoxGeometry(1.78, 0.1, 0.76), gold);
    trim.position.y = 0.58;
    g.add(body, screen, trim);
    for (let i = 0; i < 5; i++) {
      const card = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.32, 0.03), new THREE.MeshStandardMaterial({ color: 0xf6f1e4, roughness: 0.4 }));
      card.position.set(-0.52 + i * 0.26, 0.12, 0.42);
      g.add(card);
    }
  }
  g.userData.fallback = true;
  return g;
}

export default function BonusStage({ model, angle, pulse, accent = '#ffd45e', height = 200, label }: BonusStageProps) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const angleRef = useRef<number | undefined>(angle);
  const pulseRef = useRef<number>(pulse ?? 0);
  useEffect(() => {
    pulseRef.current = pulse ?? 0;
  }, [pulse]);
  useEffect(() => {
    angleRef.current = angle;
  }, [angle]);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'low-power' });
    } catch {
      return; // WebGL indisponible : on garde le libellé
    }
    renderer.setPixelRatio(cappedPixelRatio(window.devicePixelRatio || 1, false, window.innerWidth, window.innerHeight));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    host.appendChild(renderer.domElement);
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.display = 'block';

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 30);
    scene.add(new THREE.AmbientLight(0xffffff, 1.05));
    const key = new THREE.PointLight(0xfff1c9, 45, 18);
    key.position.set(2.6, 3.2, 4.2);
    const rim = new THREE.PointLight(new THREE.Color(accent), 28, 16);
    rim.position.set(-3, 1.4, 2.4);
    scene.add(key, rim);

    const root = new THREE.Group();
    scene.add(root);
    let disposed = false;
    const object: THREE.Object3D = instantiateModel(model) ?? fallbackModel(model, accent);
    root.add(object);

    // Cadrage automatique sur la taille réelle du modèle.
    const box = new THREE.Box3().setFromObject(object);
    const size = box.getSize(new THREE.Vector3());
    const center = box.getCenter(new THREE.Vector3());
    object.position.sub(center);
    const radius = Math.max(size.x, size.y, size.z) || 1.5;
    const dist = radius / Math.tan((camera.fov * Math.PI) / 360) * 1.25;
    camera.position.set(0, radius * 0.18, dist);
    camera.lookAt(0, 0, 0);

    const resize = () => {
      const w = host.clientWidth || 320;
      const h = host.clientHeight || height;
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(host);

    const clock = new THREE.Clock();
    let raf = 0;
    let lastPulse = pulseRef.current;
    let spinKick = 0;
    const tick = () => {
      if (disposed) return;
      raf = requestAnimationFrame(tick);
      const t = clock.getElapsedTime();
      if (pulseRef.current !== lastPulse) { lastPulse = pulseRef.current; spinKick = 1; }
      spinKick *= 0.965;
      if (model === 'daily_wheel') {
        if (typeof angleRef.current === 'number') root.rotation.y = angleRef.current;
        else root.rotation.y = Math.sin(t * 0.7) * 0.35;
        root.rotation.x = -0.12 + Math.sin(t * 0.9) * 0.03;
      } else {
        root.rotation.y = Math.sin(t * 0.6) * 0.5 + spinKick * 0.6;
        root.rotation.x = model === 'bingo_machine' ? 0.1 : 0.08;
        root.position.y = Math.sin(t * 1.4) * 0.06 + spinKick * 0.12;
      }
      // Balles animées (repli procédural ou GLB : on anime les petits objets nommés « ball »).
      root.traverse((o) => {
        if (o.name.toLowerCase().includes('ball') || o.userData.ball !== undefined) {
          const i = Number(o.userData.ball ?? 0);
          o.position.y += Math.sin(t * 3 + i) * 0.0018;
          o.rotation.x += 0.01;
        }
      });
      renderer.render(scene, camera);
    };
    tick();

    return () => {
      disposed = true;
      cancelAnimationFrame(raf);
      ro.disconnect();
      if (renderer.domElement.parentElement === host) host.removeChild(renderer.domElement);
      renderer.dispose();
    };
    // `pulse` est lu via closure au fil des frames sans recréer la scène.
  }, [model, accent, height]);

  return (
    <div className="bonus-stage" style={{ height }}>
      <div ref={hostRef} className="bonus-stage__canvas" role="img" aria-label={label ?? `Scène 3D ${model}`} />
      {label && <span className="bonus-stage__label">{label}</span>}
    </div>
  );
}
