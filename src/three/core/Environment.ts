import * as THREE from 'three';

/**
 * Construit une carte d'environnement (HDRI procédural) pour les réflexions PBR
 * et l'éclairage indirect : lustres chauds, panneaux dorés, touches de velours rouge
 * et de bleu froid. Générée avec PMREMGenerator, sans fichier externe.
 */
export function createCasinoEnvironment(renderer: THREE.WebGLRenderer): THREE.Texture {
  const envScene = new THREE.Scene();
  const disposables: Array<{ dispose(): void }> = [];

  const basic = (r: number, g: number, b: number): THREE.MeshBasicMaterial => {
    const m = new THREE.MeshBasicMaterial({ color: new THREE.Color(r, g, b), side: THREE.DoubleSide });
    disposables.push(m);
    return m;
  };

  // Boîte : plafond sombre chaud, murs noirs, sol marbré clair.
  const roomGeo = new THREE.BoxGeometry(24, 14, 24);
  disposables.push(roomGeo);
  const mats: Record<string, THREE.MeshBasicMaterial> = {
    px: basic(0.4, 0.25, 0.13),
    nx: basic(0.3, 0.12, 0.17),
    py: basic(0.08, 0.06, 0.08),
    ny: basic(0.85, 0.78, 0.68),
    pz: basic(0.36, 0.22, 0.11),
    nz: basic(0.16, 0.2, 0.36),
  };
  const room = new THREE.Mesh(roomGeo, mats as unknown as THREE.Material[]);
  envScene.add(room);

  const addPanel = (
    w: number,
    h: number,
    color: [number, number, number],
    pos: [number, number, number],
    rot?: [number, number, number],
  ) => {
    const geo = new THREE.PlaneGeometry(w, h);
    disposables.push(geo);
    const mesh = new THREE.Mesh(geo, basic(...color));
    mesh.position.set(...pos);
    if (rot) mesh.rotation.set(...rot);
    envScene.add(mesh);
  };

  // Lustres : gros blobs chauds au plafond (sources principales des reflets dorés).
  for (const z of [-8, 0, 8]) {
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2;
      addPanel(1.9, 1.9, [13, 9.2, 4.6], [Math.cos(a) * 2.2, 6.2, z + Math.sin(a) * 2.2], [Math.PI / 2, 0, 0]);
    }
    addPanel(4.5, 4.5, [16, 12, 6.5], [0, 6.5, z], [Math.PI / 2, 0, 0]);
  }

  // Bandes de lumière indirecte le long des murs (or chaud).
  addPanel(20, 1.6, [6.5, 4.4, 2.0], [0, 1.8, -11.8]);
  addPanel(20, 1.6, [5.2, 3.5, 1.6], [0, 1.8, 11.8], [0, Math.PI, 0]);
  addPanel(1.6, 6, [5.0, 3.4, 1.6], [-11.8, 3, 0], [0, Math.PI / 2, 0]);
  addPanel(1.6, 6, [4.2, 2.8, 1.4], [11.8, 3, 0], [0, -Math.PI / 2, 0]);

  // Touches de couleur : velours rouge, émeraude et bleu froid (reflets colorés sur l'or et le marbre).
  addPanel(3.4, 5.6, [7.2, 0.5, 0.7], [-9, 3.4, 7], [0, Math.PI / 2, 0]);
  addPanel(3.4, 5.6, [0.5, 1.2, 5.2], [9, 3.4, -7], [0, -Math.PI / 2, 0]);
  addPanel(5, 2.5, [5.2, 0.6, 0.7], [0, 0.2, 0], [-Math.PI / 2, 0, 0]);
  addPanel(3, 4, [0.4, 3.2, 1.8], [-2, 4.2, 8], [0, 0, 0]);

  // Petits points lumineux (bougies, enseignes) pour des reflets nets.
  for (let i = 0; i < 36; i++) {
    const a = (i / 36) * Math.PI * 2;
    addPanel(0.24, 0.24, [18, 14, 9], [Math.cos(a) * 6.5, 3.6 + Math.sin(i * 2.3) * 1.6, Math.sin(a) * 6.5]);
  }
  // Phase 47 (lot 11) : longs tubes or et bleu nuit pour des reflets lisibles sur le
  // laiton, le verre et le marbre (art déco : lignes droites, or chaud et bleu froid).
  for (let i = 0; i < 4; i++) {
    const y = 1.4 + i * 1.25;
    addPanel(14, 0.16, [15, 11, 5.5], [0, y, -11.4]);
    addPanel(14, 0.12, [9, 7.5, 4.2], [0, y + 0.5, 11.4], [0, Math.PI, 0]);
    addPanel(0.14, 7, [2.4, 5.2, 12], [-11.4, y + 0.6, 0], [0, Math.PI / 2, 0]);
    addPanel(0.14, 7, [12, 8.5, 3.6], [11.4, y + 0.6, 0], [0, -Math.PI / 2, 0]);
  }

  // Étape 4 : nappe de lumière chaude supplémentaire (lustres, corniches) et contre-jour
  // bleu-vert pour des reflets plus riches sur le laiton brossé, le marbre et le verre.
  for (let i = 0; i < 6; i++) {
    const x = -7.5 + i * 3;
    addPanel(1.2, 0.5, [10, 7.2, 3.4], [x, 6.1, -4.5], [Math.PI / 2, 0, 0]);
    addPanel(1.2, 0.5, [8.4, 6, 2.8], [x, 6.1, 4.5], [Math.PI / 2, 0, 0]);
  }
  for (let i = 0; i < 3; i++) {
    addPanel(0.32, 6.5, [1.6, 4.6, 7.8], [-11.2 + i * 0.05, 3.6, -5 + i * 5], [0, Math.PI / 2, 0]);
    addPanel(0.3, 5.5, [8.5, 5.6, 2.6], [11.2, 3.4, -5 + i * 5], [0, -Math.PI / 2, 0]);
  }
  addPanel(16, 0.22, [9.5, 7.2, 3.8], [0, 5.85, 0], [Math.PI / 2, 0, 0]);

  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();
  const renderTarget = pmrem.fromScene(envScene, 0.035);
  pmrem.dispose();
  for (const d of disposables) d.dispose();

  return renderTarget.texture;
}
