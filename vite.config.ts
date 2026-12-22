import { defineConfig } from 'vitest/config';
import type { Plugin } from 'vite';
import react from '@vitejs/plugin-react';

/**
 * Phase 40 — identifiant de build unique, injecté dans l'application
 * (`__BUILD_ID__`) et publié dans `version.json`. Le client compare les deux
 * pour détecter une nouvelle version au chargement, sans dépendre du cache.
 */
let buildId = 'dev';
function royaleBuildVersion(): Plugin {
  return {
    name: 'royale-build-version',
    apply: 'build',
    config() {
      buildId = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
      return { define: { __BUILD_ID__: JSON.stringify(buildId) } };
    },
    generateBundle() {
      this.emitFile({
        type: 'asset',
        fileName: 'version.json',
        source: JSON.stringify({ id: buildId, builtAt: new Date().toISOString() }),
      });
    },
  };
}

// Proxy local (dev et preview) : permet de tester le multi avec l'adresse « same-origin »
// quand le serveur Socket.IO tourne sur http://127.0.0.1:8787.
const localServerProxy = {
  '/socket.io': { target: 'http://127.0.0.1:8787', ws: true, changeOrigin: true },
  '/health': { target: 'http://127.0.0.1:8787', changeOrigin: true },
};

// `base: './'` rend le build indépendant de l'URL d'hébergement :
// il fonctionne sur GitHub Pages (sous-dossier /Gamble/) comme en local.
export default defineConfig({
  base: './',
  plugins: [react(), royaleBuildVersion()],
  server: {
    proxy: localServerProxy,
  },
  preview: {
    proxy: localServerProxy,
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
