/**
 * patch.js — run during Docker build, after `git clone`
 * 
 * 1. Swaps Mapbox GL JS CDN → MapLibre GL JS CDN in index.html
 * 2. Renames every `mapboxgl.` reference in app/ source files to `maplibregl.`
 * 3. Replaces all `mapbox://styles/...` URLs with free OpenFreeMap equivalents
 *    (uses surrounding code context to guess dark / light / satellite)
 */

const fs   = require('fs');
const path = require('path');

// ── Helpers ──────────────────────────────────────────────────────────────────

function walkJs(dir) {
    const out = [];
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) out.push(...walkJs(full));
        else if (entry.name.endsWith('.js')) out.push(full);
    }
    return out;
}

// ── 1. Patch index.html ───────────────────────────────────────────────────────

let html = fs.readFileSync('index.html', 'utf8');

html = html
    .replace(
        'https://api.mapbox.com/mapbox-gl-js/v2.9.1/mapbox-gl.css',
        'https://unpkg.com/maplibre-gl@4/dist/maplibre-gl.css'
    )
    .replace(
        'https://api.mapbox.com/mapbox-gl-js/v2.9.1/mapbox-gl.js',
        'https://unpkg.com/maplibre-gl@4/dist/maplibre-gl.js'
    );

fs.writeFileSync('index.html', html);
console.log('✔ index.html — CDN swapped to MapLibre GL JS v4');

// ── 2 & 3. Patch app/ source files ──────────────────────────────────────────

const STYLE_MAP = {
    satellite: 'https://tiles.openfreemap.org/styles/bright',
    light:     'https://tiles.openfreemap.org/styles/liberty',
    dark:      'https://tiles.openfreemap.org/styles/dark',
    default:   'https://tiles.openfreemap.org/styles/dark',
};

const MAPBOX_STYLE_RE = /mapbox:\/\/styles\/[a-zA-Z0-9/_-]+/g;

let patchedFiles = 0;

for (const file of walkJs('app')) {
    let src = fs.readFileSync(file, 'utf8');
    const original = src;

    // 2. mapboxgl. → maplibregl.
    src = src.replace(/mapboxgl\./g, 'maplibregl.');

    // Clear any lingering access token strings (now named maplibregl.accessToken)
    src = src.replace(
        /maplibregl\.accessToken\s*=\s*['"][^'"]*['"]/g,
        "maplibregl.accessToken = ''"
    );

    // 3. Replace mapbox:// style URLs, using context to pick the right free style
    src = src.replace(MAPBOX_STYLE_RE, (match, offset) => {
        const window = 120; // characters either side
        const ctx = src.slice(Math.max(0, offset - window), offset + match.length + window).toLowerCase();
        if (ctx.includes('satellite')) return STYLE_MAP.satellite;
        if (ctx.includes('light'))     return STYLE_MAP.light;
        if (ctx.includes('dark'))      return STYLE_MAP.dark;
        return STYLE_MAP.default;
    });

    if (src !== original) {
        fs.writeFileSync(file, src);
        patchedFiles++;
    }
}

console.log(`✔ app/ — patched ${patchedFiles} source file(s)`);
console.log('✔ All mapbox:// styles replaced with OpenFreeMap equivalents');
console.log('');
console.log('⚠  Satellite mode will show bright vector tiles (no imagery)');
console.log('   — upgrade later with a free MapTiler API key if needed');