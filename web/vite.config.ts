import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

// The home server (server/) serves the built app at "/", the classic radar at "/classic/",
// the feed proxy at "/proxy", keyed forecasts at "/api" and the home location at
// "/config.json". In dev, Vite forwards all but the first to it.
const HOME_SERVER = process.env.HOME_SERVER ?? 'http://localhost:3333';

export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.ico', 'apple-touch-icon-180x180.png', 'icon.svg'],
      manifest: {
        name: 'Home Weather',
        short_name: 'Weather',
        description: 'Conditions, alerts and severe weather risk for home.',
        theme_color: '#161D25',
        background_color: '#161D25',
        display: 'standalone',
        start_url: '/',
        icons: [
          { src: 'pwa-64x64.png', sizes: '64x64', type: 'image/png' },
          { src: 'pwa-192x192.png', sizes: '192x192', type: 'image/png' },
          { src: 'pwa-512x512.png', sizes: '512x512', type: 'image/png' },
          { src: 'maskable-icon-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,ico,woff2}'],
        // the classic radar and the proxy are separate apps on the same server
        navigateFallbackDenylist: [/^\/classic/, /^\/proxy/, /^\/api\//, /^\/healthz/],
      },
    }),
  ],
  server: {
    proxy: {
      '/proxy': HOME_SERVER,
      '/api': HOME_SERVER,
      '/classic': HOME_SERVER,
      '/config.json': HOME_SERVER,
    },
  },
});
