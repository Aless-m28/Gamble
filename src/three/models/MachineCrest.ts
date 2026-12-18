import * as THREE from 'three';
import type { SlotMachineConfig } from '../../slots/types';
import type { MaterialLibrary } from '../materials/MaterialLibrary';

export interface MachineCrest {
  group: THREE.Group;
  disposables: Array<{ dispose(): void }>;
}

/** Médaillon latéral : cercle doré et motif propre à chaque machine. */
function createEmblemTexture(id: string, accent: string): THREE.CanvasTexture {
  const size = 128;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  if (!ctx) throw new Error('Contexte 2D indisponible');
  ctx.fillStyle = '#0b0810';
  ctx.fillRect(0, 0, size, size);
  ctx.beginPath();
  ctx.arc(size / 2, size / 2, 58, 0, Math.PI * 2);
  ctx.fillStyle = '#120d18';
  ctx.fill();
  ctx.lineWidth = 7;
  ctx.strokeStyle = '#d4a53a';
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(size / 2, size / 2, 46, 0, Math.PI * 2);
  ctx.lineWidth = 2;
  ctx.strokeStyle = accent;
  ctx.stroke();

  // Motif géométrique de fond, différent par machine.
  ctx.save();
  ctx.translate(size / 2, size / 2);
  ctx.fillStyle = accent;
  ctx.strokeStyle = accent;
  ctx.lineWidth = 5;
  switch (id) {
    case 'classic-slots':
      ctx.fillRect(-22, -4, 44, 8);
      ctx.beginPath();
      ctx.moveTo(0, -30);
      ctx.lineTo(22, 0);
      ctx.lineTo(0, 30);
      ctx.lineTo(-22, 0);
      ctx.closePath();
      ctx.stroke();
      break;
    case 'golden-fortune': {
      ctx.beginPath();
      for (let i = 0; i < 10; i++) {
        const r = i % 2 === 0 ? 30 : 14;
        const a = -Math.PI / 2 + (i * Math.PI) / 5;
        ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      }
      ctx.closePath();
      ctx.stroke();
      break;
    }
    case 'lucky-seven':
      ctx.rotate(-0.12);
      ctx.fillRect(-20, -30, 40, 10);
      ctx.beginPath();
      ctx.moveTo(18, -20);
      ctx.lineTo(2, 30);
      ctx.lineWidth = 10;
      ctx.stroke();
      break;
    case 'dragon-treasure':
      ctx.beginPath();
      ctx.moveTo(0, -28);
      ctx.lineTo(26, 22);
      ctx.lineTo(-26, 22);
      ctx.closePath();
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, 6, 8, 0, Math.PI * 2);
      ctx.fill();
      break;
    case 'royal-diamonds':
      for (const s of [26, 16, 7]) {
        ctx.beginPath();
        ctx.moveTo(0, -s);
        ctx.lineTo(s * 0.8, 0);
        ctx.lineTo(0, s);
        ctx.lineTo(-s * 0.8, 0);
        ctx.closePath();
        ctx.stroke();
      }
      break;
    case 'neon-nights':
      ctx.beginPath();
      ctx.arc(0, 0, 26, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(8, -6, 22, 0, Math.PI * 2);
      ctx.fillStyle = '#0b0810';
      ctx.fill();
      ctx.beginPath();
      ctx.arc(-12, 14, 5, 0, Math.PI * 2);
      ctx.fillStyle = accent;
      ctx.fill();
      break;
    case 'ancient-egypt':
      ctx.beginPath();
      ctx.moveTo(0, -28);
      ctx.lineTo(26, 24);
      ctx.lineTo(-26, 24);
      ctx.closePath();
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, -8, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillRect(-24, 24, 48, 5);
      break;
    case 'cosmic-jackpot':
      ctx.beginPath();
      ctx.arc(0, 0, 14, 0, Math.PI * 2);
      ctx.fill();
      ctx.save();
      ctx.rotate(-0.4);
      ctx.scale(1, 0.4);
      ctx.beginPath();
      ctx.arc(0, 0, 30, 0, Math.PI * 2);
      ctx.restore();
      ctx.stroke();
      break;
    case 'pirate-gold':
      ctx.beginPath();
      ctx.arc(0, -6, 15, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillRect(-22, 10, 44, 6);
      ctx.fillRect(-6, -6, 12, 22);
      break;
    default:
      // mythic-legends : couronne et étoile à quatre branches.
      ctx.beginPath();
      for (let i = 0; i < 8; i++) {
        const r = i % 2 === 0 ? 30 : 10;
        const a = (i * Math.PI) / 4;
        ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      }
      ctx.closePath();
      ctx.stroke();
      break;
  }
  ctx.restore();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Ornement 3D distinctif posé sur le bandeau de chaque machine à sous
 * (couronne, cornes, anneau, planète…) et médaillons latéraux à son motif.
 */
export function createMachineCrest(config: SlotMachineConfig, mats: MaterialLibrary, accentMat: THREE.Material): MachineCrest {
  const group = new THREE.Group();
  group.name = `Crest_${config.id}`;
  const disposables: Array<{ dispose(): void }> = [];

  const geo = <T extends THREE.BufferGeometry>(g: T): T => {
    disposables.push(g);
    return g;
  };
  const add = (mesh: THREE.Mesh, parent: THREE.Object3D = group): THREE.Mesh => {
    mesh.castShadow = true;
    parent.add(mesh);
    return mesh;
  };
  const gold = mats.goldBright;
  const accentEmissive = new THREE.Color(config.theme.accentEmissive);
  const glowMat = new THREE.MeshStandardMaterial({
    color: accentEmissive,
    emissive: accentEmissive,
    emissiveIntensity: 2.0,
    roughness: 0.3,
  });
  const gemMat = new THREE.MeshStandardMaterial({
    color: accentEmissive,
    emissive: accentEmissive,
    emissiveIntensity: 0.8,
    roughness: 0.12,
    metalness: 0.3,
  });
  disposables.push(glowMat, gemMat);

  const baseY = 2.79;
  const baseZ = 0.1;

  // Ornement principal au sommet du bandeau.
  switch (config.id) {
    case 'classic-slots': {
      for (const sx of [-1, 0, 1]) {
        add(new THREE.Mesh(geo(new THREE.SphereGeometry(sx === 0 ? 0.1 : 0.075, 16, 12)), gold)).position.set(sx * 0.22, baseY + (sx === 0 ? 0.06 : 0), baseZ);
      }
      add(new THREE.Mesh(geo(new THREE.SphereGeometry(0.04, 10, 8)), gemMat)).position.set(0, baseY + 0.15, baseZ);
      break;
    }
    case 'golden-fortune': {
      // Pièce d'or et deux oreilles de chat dorées.
      const coin = add(new THREE.Mesh(geo(new THREE.CylinderGeometry(0.13, 0.13, 0.035, 24)), gold));
      coin.rotation.x = Math.PI / 2;
      coin.position.set(0, baseY + 0.05, baseZ);
      for (const sx of [-1, 1]) {
        const ear = add(new THREE.Mesh(geo(new THREE.ConeGeometry(0.07, 0.2, 4)), gold));
        ear.position.set(sx * 0.28, baseY + 0.02, baseZ);
        ear.rotation.z = sx * -0.35;
      }
      break;
    }
    case 'lucky-seven': {
      // Un « 7 » doré incliné.
      const seven = new THREE.Group();
      seven.position.set(0, baseY + 0.04, baseZ);
      seven.rotation.z = -0.14;
      const top = add(new THREE.Mesh(geo(new THREE.BoxGeometry(0.34, 0.07, 0.07)), gold), seven);
      top.position.set(0, 0.12, 0);
      const diag = add(new THREE.Mesh(geo(new THREE.BoxGeometry(0.085, 0.36, 0.07)), glowMat), seven);
      diag.position.set(0.02, -0.04, 0);
      diag.rotation.z = 0.5;
      group.add(seven);
      break;
    }
    case 'dragon-treasure': {
      // Cornes et joyau vert.
      for (const sx of [-1, 1]) {
        const horn = add(new THREE.Mesh(geo(new THREE.ConeGeometry(0.055, 0.32, 8)), gold));
        horn.position.set(sx * 0.26, baseY + 0.08, baseZ);
        horn.rotation.z = sx * -0.55;
      }
      const gem = add(new THREE.Mesh(geo(new THREE.OctahedronGeometry(0.11, 0)), gemMat));
      gem.position.set(0, baseY + 0.06, baseZ);
      break;
    }
    case 'royal-diamonds': {
      // Diamant octaédrique facetté entre deux pointes dorées.
      const gem = add(new THREE.Mesh(geo(new THREE.OctahedronGeometry(0.17, 0)), gemMat));
      gem.position.set(0, baseY + 0.08, baseZ);
      gem.scale.set(0.85, 1.15, 0.85);
      for (const sx of [-1, 1]) {
        const spike = add(new THREE.Mesh(geo(new THREE.ConeGeometry(0.045, 0.22, 6)), gold));
        spike.position.set(sx * 0.27, baseY + 0.03, baseZ);
      }
      break;
    }
    case 'neon-nights': {
      // Anneau néon et croissant de lune.
      const ring = add(new THREE.Mesh(geo(new THREE.TorusGeometry(0.16, 0.028, 8, 28)), glowMat));
      ring.position.set(0, baseY + 0.05, baseZ);
      const moon = add(new THREE.Mesh(geo(new THREE.TorusGeometry(0.09, 0.022, 8, 20, Math.PI * 1.3)), gold));
      moon.position.set(0, baseY + 0.05, baseZ + 0.03);
      moon.rotation.z = 0.6;
      break;
    }
    case 'ancient-egypt': {
      // Pyramide et disque solaire.
      const pyr = add(new THREE.Mesh(geo(new THREE.ConeGeometry(0.2, 0.22, 4)), gold));
      pyr.position.set(0, baseY + 0.03, baseZ);
      pyr.rotation.y = Math.PI / 4;
      const sun = add(new THREE.Mesh(geo(new THREE.SphereGeometry(0.07, 14, 10)), glowMat));
      sun.position.set(0, baseY + 0.22, baseZ);
      break;
    }
    case 'cosmic-jackpot': {
      // Planète et anneau incliné.
      const planet = add(new THREE.Mesh(geo(new THREE.SphereGeometry(0.12, 18, 14)), gemMat));
      planet.position.set(0, baseY + 0.06, baseZ);
      const ring = add(new THREE.Mesh(geo(new THREE.TorusGeometry(0.21, 0.022, 8, 30)), gold));
      ring.position.set(0, baseY + 0.06, baseZ);
      ring.rotation.x = Math.PI / 2.5;
      ring.scale.y = 0.55;
      break;
    }
    case 'pirate-gold': {
      // Crâne stylisé et pièces d'or.
      const skull = add(new THREE.Mesh(geo(new THREE.SphereGeometry(0.12, 16, 12)), mats.whiteMarble));
      skull.position.set(0, baseY + 0.08, baseZ);
      skull.scale.set(1, 0.92, 0.8);
      const jaw = add(new THREE.Mesh(geo(new THREE.BoxGeometry(0.13, 0.07, 0.09)), mats.whiteMarble));
      jaw.position.set(0, baseY - 0.03, baseZ + 0.02);
      for (const sx of [-1, 1]) {
        add(new THREE.Mesh(geo(new THREE.SphereGeometry(0.026, 8, 8)), glowMat)).position.set(sx * 0.048, baseY + 0.09, baseZ + 0.1);
      }
      const hat = add(new THREE.Mesh(geo(new THREE.ConeGeometry(0.25, 0.12, 3)), mats.darkMetal));
      hat.position.set(0, baseY + 0.24, baseZ);
      break;
    }
    default: {
      // mythic-legends : étoile à huit branches et ailes dorées.
      const star = add(new THREE.Mesh(geo(new THREE.OctahedronGeometry(0.13, 0)), glowMat));
      star.position.set(0, baseY + 0.07, baseZ);
      star.scale.set(0.7, 1.2, 0.7);
      for (const sx of [-1, 1]) {
        const wing = add(new THREE.Mesh(geo(new THREE.ConeGeometry(0.075, 0.34, 4)), gold));
        wing.position.set(sx * 0.27, baseY + 0.09, baseZ);
        wing.rotation.z = sx * -1.05;
      }
      break;
    }
  }

  // Médaillons latéraux (motif propre à la machine) sur les deux flancs de l'armoire.
  const emblemTex = createEmblemTexture(config.id, config.theme.accent);
  const emblemMat = new THREE.MeshStandardMaterial({
    map: emblemTex,
    emissiveMap: emblemTex,
    emissive: 0xffffff,
    emissiveIntensity: 0.55,
    roughness: 0.35,
    metalness: 0.3,
  });
  disposables.push(emblemTex, emblemMat);
  const emblemGeo = geo(new THREE.CircleGeometry(0.27, 28));
  for (const sx of [-1, 1]) {
    const disc = add(new THREE.Mesh(emblemGeo, emblemMat));
    disc.position.set(sx * 0.5, 0.62, 0);
    disc.rotation.y = sx * (Math.PI / 2);
    disc.castShadow = false;
    const rim = add(new THREE.Mesh(geo(new THREE.TorusGeometry(0.28, 0.024, 8, 28)), gold));
    rim.position.set(sx * 0.503, 0.62, 0);
    rim.rotation.y = Math.PI / 2;
  }
  // Bandeau décoratif de part et d'autre de l'enseigne.
  for (const sx of [-1, 1]) {
    const bar = add(new THREE.Mesh(geo(new THREE.BoxGeometry(0.02, 0.34, 0.4)), accentMat));
    bar.position.set(sx * 0.535, 2.26, 0.1);
    bar.castShadow = false;
  }
  void mats;
  return { group, disposables };
}
