import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export interface MergeStats {
  /** Nombre de maillages statiques candidats avant fusion. */
  before: number;
  /** Nombre de maillages après fusion (groupés par matériau). */
  after: number;
}

/**
 * Fusionne les maillages statiques d'un groupe par matériau (1 draw call par
 * matériau au lieu d'un par objet). Sont exclus :
 * - les sous-arbres marqués `userData.dynamic = true` (rouleaux, roues, eau, reflets…) ;
 * - les matériaux multiples (tableaux de matériaux) ;
 * - les InstancedMesh et les Reflector.
 * Phase 17 : les maillages transparents d'un même matériau (verre, cristal)
 * sont aussi fusionnés, sinon chaque vitre ou cristal reste un draw call.
 * Les géométries fusionnées sont ajoutées à `geosOut` pour être libérées avec la scène.
 */
export function mergeStaticMeshes(root: THREE.Object3D, geosOut: THREE.BufferGeometry[]): MergeStats {
  root.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(root.matrixWorld).invert();

  interface Item {
    mesh: THREE.Mesh;
    geo: THREE.BufferGeometry;
    cast: boolean;
    noShadow: boolean;
  }
  const buckets = new Map<THREE.Material, Item[]>();
  let before = 0;

  const visit = (obj: THREE.Object3D): void => {
    if (obj !== root && obj.userData && obj.userData.dynamic === true) return;
    const mesh = obj as THREE.Mesh;
    if (
      mesh.isMesh &&
      !(mesh as unknown as { isInstancedMesh?: boolean }).isInstancedMesh &&
      !(mesh as unknown as { isReflector?: boolean }).isReflector &&
      !Array.isArray(mesh.material)
    ) {
      const mat = mesh.material as THREE.Material;
      const geo = mesh.geometry as THREE.BufferGeometry;
      if (geo && geo.attributes.position && !mesh.userData.keepSeparate) {
        before += 1;
        const g: THREE.BufferGeometry = geo.index ? geo.toNonIndexed() : geo.clone();
        // Les personnages segmentés portent leurs couleurs par sommet (`color`) :
        // il faut les conserver à la fusion, sinon tout le PNJ devient noir.
        const keepColor = (mat as THREE.Material & { vertexColors?: boolean }).vertexColors === true;
        for (const name of Object.keys(g.attributes)) {
          if (name !== 'position' && name !== 'normal' && name !== 'uv' && !(keepColor && name === 'color')) g.deleteAttribute(name);
        }
        if (!g.attributes.normal) g.computeVertexNormals();
        if (!g.attributes.uv) {
          const count = g.getAttribute('position').count;
          g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(count * 2), 2));
        }
        if (keepColor && !g.attributes.color) {
          const count = g.getAttribute('position').count;
          const colors = new Float32Array(count * 3);
          colors.fill(1);
          g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
        }
        g.morphAttributes = {};
        g.clearGroups();
        const matrix = new THREE.Matrix4().multiplyMatrices(inv, mesh.matrixWorld);
        g.applyMatrix4(matrix);
        let list = buckets.get(mat);
        if (!list) {
          list = [];
          buckets.set(mat, list);
        }
        let noShadow = false;
        for (let p: THREE.Object3D | null = mesh; p && p !== root.parent; p = p.parent) {
          if (p.userData && p.userData.noShadow === true) { noShadow = true; break; }
        }
        list.push({ mesh, geo: g, cast: mesh.castShadow, noShadow });
      }
    }
    for (const child of obj.children) visit(child);
  };
  visit(root);

  let after = 0;
  const removals: THREE.Mesh[] = [];
  for (const [mat, list] of buckets) {
    if (list.length < 2) {
      for (const item of list) item.geo.dispose();
      after += list.length;
      continue;
    }
    const merged = mergeGeometries(
      list.map((item) => item.geo),
      false,
    );
    if (!merged) {
      for (const item of list) item.geo.dispose();
      after += list.length;
      continue;
    }
    for (const item of list) {
      item.geo.dispose();
      removals.push(item.mesh);
    }
    const mesh = new THREE.Mesh(merged, mat);
    const keepLit = list.every((item) => item.noShadow);
    mesh.castShadow = keepLit ? false : list.some((item) => item.cast);
    // Étape 6 : les PNJ marqués `noShadow` restent éclairés directement par la lumière de la salle.
    mesh.receiveShadow = !keepLit;
    mesh.name = `${root.name || 'room'}_merged`;
    root.add(mesh);
    geosOut.push(merged);
    after += 1;
  }

  for (const mesh of removals) mesh.parent?.remove(mesh);
  return { before, after };
}
