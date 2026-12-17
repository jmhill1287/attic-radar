import { defineConfig, minimal2023Preset } from '@vite-pwa/assets-generator/config';

// The icon is a full-bleed sky-blue tile, so no generated icon gets padding: the
// generator's default white frame around the home-screen icons made them look like a
// small square in a white box. Phones round or circle the tile themselves.
const SKY = '#3F8DD0';

export default defineConfig({
  preset: {
    ...minimal2023Preset,
    transparent: { ...minimal2023Preset.transparent, padding: 0 },
    maskable: { ...minimal2023Preset.maskable, padding: 0, resizeOptions: { background: SKY } },
    apple: { ...minimal2023Preset.apple, padding: 0, resizeOptions: { background: SKY } },
  },
  images: ['public/icon.svg'],
});
