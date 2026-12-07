import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  plugins: [
    react(),
    // Rend stokeya.com installable (Android, Windows, Mac, Chromebook) : manifest + service worker.
    VitePWA({
      registerType: 'autoUpdate',
      // Enregistrement fait dans src/pwa/registerServiceWorker.ts (rechargement auto à chaque mise à jour)
      injectRegister: false,
      includeAssets: ['favicon.svg', 'icons/apple-touch-icon.png'],
      manifest: {
        id: '/',
        name: 'Stokeya — Caisse, stock et boutique en ligne',
        short_name: 'Stokeya',
        description: 'Gérez votre caisse, votre stock, vos clients et votre boutique en ligne.',
        lang: 'fr',
        dir: 'ltr',
        start_url: '/',
        scope: '/',
        display: 'standalone',
        display_override: ['window-controls-overlay', 'standalone'],
        orientation: 'any',
        background_color: '#0B1F3A',
        theme_color: '#0D9488',
        categories: ['business', 'productivity', 'finance'],
        icons: [
          { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          { src: '/icons/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        // Seul le code de l'app est mis en cache (pas les données : l'API est sur api.stokeya.com).
        globPatterns: ['**/*.{js,css,html,svg,woff2}', 'icons/*.png'],
        maximumFileSizeToCacheInBytes: 4 * 1024 * 1024,
        navigateFallback: '/index.html',
        navigateFallbackDenylist: [/^\/api/, /^\/admin/, /^\/media/, /^\/static/, /\.[a-z0-9]+$/i],
        cleanupOutdatedCaches: true,
        clientsClaim: true,
        skipWaiting: true,
      },
    }),
  ],
  server: {
    port: 5173,
    host: true,
  },
});
