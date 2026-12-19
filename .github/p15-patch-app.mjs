import { readFileSync, writeFileSync } from 'node:fs';
const root = process.argv[2] || '.';
const path = `${root}/src/ui/App.tsx`;
let s = readFileSync(path, 'utf8');
const old = '            closeAstral: () => useGameStore.getState().closeAstral(),\n          };';
const neu = '            closeAstral: () => useGameStore.getState().closeAstral(),\n            buildTimings: () => instance.getBuildTimings(),\n            roomBuildCounts: () => instance.getRoomBuildCounts(),\n            camera: () => instance.getCameraState(),\n          };';
if (!s.includes('buildTimings: () => instance.getBuildTimings()')) {
  if (!s.includes(old)) throw new Error('Motif App.tsx introuvable');
  s = s.replace(old, () => neu);
  writeFileSync(path, s);
  console.log('App.tsx mis a jour');
} else {
  console.log('App.tsx deja a jour');
}
