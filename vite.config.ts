/// <reference types="vitest/config" />
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'

// base './' lets the same build work on any host or sub-folder.
export default defineConfig({
  base: './',
  // The browser tests keep Vite's cache outside the project: OneDrive can lock the folder while it syncs.
  ...(process.env.VITE_CACHE_DIR ? { cacheDir: process.env.VITE_CACHE_DIR } : {}),
  plugins: [
    react(),
    VitePWA({
      // The app decides when to reload into a new version (src/ui/screens/update.ts), never during a game.
      registerType: 'prompt',
      includeAssets: ['favicon.svg'],
      // The home-screen icons are only read when the app is installed, which needs the network anyway.
      includeManifestIcons: false,
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,webp,woff2,json}'],
        // The photo reader is large, so it is fetched the first time somebody uses it, and kept for next time.
        // The same goes for letters English does not use (a friend's name in Cyrillic or Vietnamese).
        globIgnores: ['**/vision_*', '**/nunito-cyrillic*', '**/nunito-vietnamese*'],
        runtimeCaching: [{
          urlPattern: /\/assets\/(vision_|face_landmarker|hair_segmenter)[^/]*$/,
          handler: 'CacheFirst',
          options: { cacheName: 'photo-reader', expiration: { maxEntries: 8 } },
        }, {
          urlPattern: /\/assets\/nunito-(cyrillic|vietnamese)[^/]*$/,
          handler: 'CacheFirst',
          options: { cacheName: 'more-letters', expiration: { maxEntries: 6 } },
        }],
      },
      manifest: {
        name: 'Cribbage', short_name: 'Cribbage',
        description: 'Play cribbage with friends, phone to phone.',
        display: 'standalone', orientation: 'portrait',
        background_color: '#211f1c', theme_color: '#211f1c',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
    }),
  ],
  test: { include: ['src/**/*.test.ts', 'src/**/*.test.tsx'], setupFiles: ['src/test-setup.ts'], testTimeout: 60000 },
})
