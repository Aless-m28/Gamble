import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

// `base: './'` rend le build indépendant de l'URL d'hébergement :
// il fonctionne sur GitHub Pages (sous-dossier /Gamble/) comme en local.
export default defineConfig({
  base: './',
  plugins: [react()],
  server: {
    // Proxy de développement : permet VITE_SERVER_URL=same-origin (tests multi-onglets sans CORS).
    proxy: {
      '/socket.io': { target: 'http://127.0.0.1:8787', ws: true, changeOrigin: true },
      '/health': { target: 'http://127.0.0.1:8787', changeOrigin: true },
    },
  },
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 1800,
  },
  test: {
    // Les tests du serveur (server/) utilisent node:test et se lancent avec `npm --prefix server test`.
    include: ['src/**/*.test.{ts,tsx}'],
    exclude: ['server/**', 'node_modules/**', 'dist/**'],
  },
});
