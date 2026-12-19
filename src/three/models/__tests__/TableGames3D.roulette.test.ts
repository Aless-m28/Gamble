import { describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';

vi.mock('../../materials/roomTextures', () => ({
  createCardTexture: () => new THREE.Texture(),
  createDiceFaceTexture: () => new THREE.Texture(),
  createPlayingCardTexture: () => new THREE.Texture(),
}));

import {
  ROULETTE_POCKET_RATIO,
  ROULETTE_POCKET_Y,
  TableGames3D,
  roulettePocketAngle,
  type RouletteRef,
} from '../TableGames3D';
import { ROULETTE_WHEEL_ORDER } from '../../../games/roulette';
import { mergeStaticMeshes } from '../../scenes/staticMerge';
import { rouletteWheelRefs } from '../../scenes/rooms/propsTables';

function makeWheel(): { table: THREE.Group; ref: RouletteRef } {
  const table = new THREE.Group();
  const wheel = new THREE.Group();
  wheel.name = 'Wheel';
  const rotor = new THREE.Group();
  rotor.name = 'Rotor';
  rotor.add(new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 0.1)));
  const ball = new THREE.Group();
  ball.name = 'Ball';
  ball.position.set(0.56 * 0.98, 0.24, 0);
  ball.add(new THREE.Mesh(new THREE.SphereGeometry(0.03, 6, 4)));
  wheel.add(rotor, ball);
  table.add(wheel);
  return {
    table,
    ref: { rotor, ball, speed: 1, tableId: 'rl-test', group: table, wheel, radius: 0.56 },
  };
}

describe('roulette 3D — animation de la bille et du rotor', () => {
  it('démarre dès spinRoulette : le rotor tourne et la bille se déplace', () => {
    const { ref } = makeWheel();
    const games = new TableGames3D([ref]);
    games.enter('rl-test', 'roulette', 0, 0, 0);
    const done = vi.fn();
    const rotorBefore = ref.rotor.rotation.y;
    const ballBefore = ref.ball.position.clone();
    expect(games.spinRoulette(19, 5.2, done)).toBe(true);
    games.update(0.05);
    expect(ref.rotor.rotation.y).not.toBeCloseTo(rotorBefore, 4);
    expect(ref.ball.position.distanceTo(ballBefore)).toBeGreaterThan(0.01);
    expect(done).not.toHaveBeenCalled();
  });

  it('la bille décrit une spirale qui ralentit puis s’arrête sur la case du numéro tiré', () => {
    for (const result of [0, 19, 32, 36]) {
      const { ref } = makeWheel();
      const games = new TableGames3D([ref]);
      games.enter('rl-test', 'roulette', 0, 0, 0);
      const done = vi.fn();
      expect(games.spinRoulette(result, 5.2, done)).toBe(true);
      const R = 0.56;
      let prevAngle = Math.atan2(ref.ball.position.z, ref.ball.position.x);
      let prevRotor = ref.rotor.rotation.y;
      const speeds: number[] = [];
      const dt = 1 / 60;
      let elapsed = 0;
      let firstRadius = 0;
      let minRadius = Infinity;
      while (elapsed < 5.15) {
        games.update(dt);
        elapsed += dt;
        const angle = Math.atan2(ref.ball.position.z, ref.ball.position.x);
        let d = angle - prevAngle;
        while (d > Math.PI) d -= Math.PI * 2;
        while (d < -Math.PI) d += Math.PI * 2;
        speeds.push(Math.abs(d) / dt);
        prevAngle = angle;
        const r = Math.hypot(ref.ball.position.x, ref.ball.position.z);
        if (firstRadius === 0) firstRadius = r;
        if (elapsed <= 5.2 * 0.66) minRadius = Math.min(minRadius, r);
        expect(ref.rotor.rotation.y).toBeLessThanOrEqual(prevRotor + 1e-9);
        prevRotor = ref.rotor.rotation.y;
      }
      // Le rotor a bien tourné de plusieurs tours.
      expect(ref.rotor.rotation.y).toBeLessThan(-Math.PI * 2 * 7);
      // La bille a tourné dans le sens inverse (angle croissant) sur plus de 5 tours.
      expect(speeds.slice(0, 180).reduce((s, v) => s + v, 0) * dt).toBeGreaterThan(Math.PI * 2 * 3);
      // La spirale ralentit : vitesse moyenne de la fin de spirale bien plus faible qu'au début.
      const early = speeds.slice(0, 60).reduce((s, v) => s + v, 0) / 60;
      const late = speeds.slice(240, 300).reduce((s, v) => s + v, 0) / 60;
      expect(early).toBeGreaterThan(late * 1.5);
      // Le rayon de la bille a diminué (spirale vers le centre).
      expect(firstRadius - minRadius).toBeGreaterThan(0.05);
      expect(done).not.toHaveBeenCalled();
      // Fin du tour : la bille s'arrête dans la case du numéro tiré, sous le pointeur.
      games.update(0.2);
      expect(done).toHaveBeenCalledTimes(1);
      const index = ROULETTE_WHEEL_ORDER.indexOf(result);
      const pocketLocal = roulettePocketAngle(index);
      const pocketWorld = pocketLocal - ref.rotor.rotation.y;
      // La case du résultat est bien sous le pointeur (+Z local, angle monde π/2).
      expect(Math.cos(pocketWorld)).toBeCloseTo(0, 5);
      expect(Math.sin(pocketWorld)).toBeCloseTo(1, 5);
      // La bille est exactement sur cette case.
      expect(Math.hypot(ref.ball.position.x, ref.ball.position.z)).toBeCloseTo(R * ROULETTE_POCKET_RATIO, 5);
      expect(Math.cos(Math.atan2(ref.ball.position.z, ref.ball.position.x))).toBeCloseTo(Math.cos(pocketWorld), 5);
      expect(Math.sin(Math.atan2(ref.ball.position.z, ref.ball.position.x))).toBeCloseTo(Math.sin(pocketWorld), 5);
      expect(ref.ball.position.y).toBeCloseTo(ROULETTE_POCKET_Y, 5);
      // Plus aucun mouvement après l'arrêt (hors animation d'ambiance).
      const rest = ref.ball.position.clone();
      games.update(0.016);
      expect(ref.ball.position.distanceTo(rest)).toBeLessThan(1e-6);
    }
  });

  it('refuse de lancer si la table active n’est pas une roulette', () => {
    const { ref } = makeWheel();
    const games = new TableGames3D([ref]);
    expect(games.spinRoulette(19, 5.2, vi.fn())).toBe(false);
  });
});

describe('roulette GLB — nœuds animés préservés par la fusion statique', () => {
  it('rouletteWheelRefs marque Wheel/Rotor/Ball dynamic et la fusion ne les retire pas', () => {
    const glb = new THREE.Group();
    const wheel = new THREE.Group();
    wheel.name = 'Wheel';
    const wheelBody = new THREE.Mesh(new THREE.BoxGeometry(1, 0.1, 1), new THREE.MeshBasicMaterial());
    wheelBody.name = 'WheelBody';
    const rotor = new THREE.Group();
    rotor.name = 'Rotor';
    const rotorBody = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.1, 0.5), new THREE.MeshBasicMaterial());
    rotorBody.name = 'RotorBody';
    rotor.add(rotorBody);
    const ball = new THREE.Group();
    ball.name = 'Ball';
    const ballBody = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 6), new THREE.MeshBasicMaterial());
    ballBody.name = 'BallBody';
    ball.add(ballBody);
    wheel.add(wheelBody, rotor, ball);
    glb.add(wheel);
    const table = new THREE.Group();
    const extra = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial());
    extra.name = 'static-extra';
    table.add(glb, extra);

    const refs = rouletteWheelRefs(glb, table);
    expect(refs.wheel).toBe(wheel);
    expect(refs.rotor).toBe(rotor);
    expect(refs.ball).toBe(ball);
    expect(wheel.userData.dynamic).toBe(true);

    const geos: THREE.BufferGeometry[] = [];
    const stats = mergeStaticMeshes(table, geos);
    expect(stats.before).toBe(1);
    // Le nœud Ball est toujours dans l'arbre, avec son maillage visible.
    expect(ball.parent).toBe(wheel);
    expect(ballBody.parent).toBe(ball);
    expect(rotorBody.parent).toBe(rotor);
    expect(wheelBody.parent).toBe(wheel);
    // Seul le maillage statique hors roue a été fusionné (bucket unique conservé).
    expect(table.children).toContain(glb);
    expect(extra.parent).toBe(table);
    for (const g of geos) g.dispose();
  });
});
