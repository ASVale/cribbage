/// <reference types="vitest/config" />
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'

// base './' lets the same build work on any host or sub-folder.
export default defineConfig({
  base: './',
  plugins: [
    react(),
    VitePWA({
      // The app decides when to reload into a new version (src/ui/screens/update.ts), never during a game.
      registerType: 'prompt',
      includeAssets: ['favicon.svg', 'apple-touch-icon.png'],
      workbox: { globPatterns: ['**/*.{js,css,html,svg,png,woff2,json}'] },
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
  test: { include: ['src/**/*.test.ts', 'src/**/*.test.tsx'], testTimeout: 60000 },
})
