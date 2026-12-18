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
    px: basic(0.22, 0.14, 0.08),
    nx: basic(0.18, 0.08, 0.1),
    py: basic(0.05, 0.04, 0.05),
    ny: basic(0.55, 0.52, 0.48),
    pz: basic(0.2, 0.13, 0.07),
    nz: basic(0.1, 0.1, 0.16),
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
      addPanel(1.6, 1.6, [7.5, 5.4, 2.9], [Math.cos(a) * 2.2, 6.2, z + Math.sin(a) * 2.2], [Math.PI / 2, 0, 0]);
    }
    addPanel(4.5, 4.5, [9, 7, 4], [0, 6.5, z], [Math.PI / 2, 0, 0]);
  }

  // Bandes de lumière indirecte le long des murs (or chaud).
  addPanel(20, 1.2, [3.2, 2.3, 1.1], [0, 1.8, -11.8]);
  addPanel(20, 1.2, [2.6, 1.8, 0.9], [0, 1.8, 11.8], [0, Math.PI, 0]);
  addPanel(1.2, 6, [2.4, 1.7, 0.9], [-11.8, 3, 0], [0, Math.PI / 2, 0]);
  addPanel(1.2, 6, [2.0, 1.4, 0.8], [11.8, 3, 0], [0, -Math.PI / 2, 0]);

  // Touches de couleur : velours rouge et bleu froid (reflets colorés sur l'or et le marbre).
  addPanel(3, 5, [3.4, 0.25, 0.35], [-9, 3.4, 7], [0, Math.PI / 2, 0]);
  addPanel(3, 5, [0.3, 0.6, 2.4], [9, 3.4, -7], [0, -Math.PI / 2, 0]);
  addPanel(5, 2.5, [2.6, 0.35, 0.4], [0, 0.2, 0], [-Math.PI / 2, 0, 0]);

  // Petits points lumineux (bougies, enseignes) pour des reflets nets.
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    addPanel(0.22, 0.22, [10, 8, 5], [Math.cos(a) * 6.5, 3.6 + Math.sin(i * 2.3) * 1.6, Math.sin(a) * 6.5]);
  }

  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();
  const renderTarget = pmrem.fromScene(envScene, 0.035);
  pmrem.dispose();
  for (const d of disposables) d.dispose();

  return renderTarget.texture;
}
