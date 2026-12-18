import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// `base: './'` rend le build indépendant de l'URL d'hébergement :
// il fonctionne sur GitHub Pages (sous-dossier /Gamble/) comme en local.
export default defineConfig({
  base: './',
  plugins: [react()],
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 1800,
  },
});
