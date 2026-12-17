// Node entry point: the shared routes plus static hosting.
//   /           the new app (web/dist, built with `npm run build` in web/)
//   /classic/   the classic AtticRadar app (repo root)
//   /proxy      feed proxy (see proxy.js)
//   /api/forecast/<source>   keyed forecasts for home (see forecasts.js)
import { fileURLToPath } from 'node:url';
import { serve } from '@hono/node-server';
import { serveStatic } from '@hono/node-server/serve-static';
import { createApp, homeFromEnv } from './app.js';
import { forecastKeysFromEnv, PROVIDERS } from './forecasts.js';

const PORT = Number(process.env.PORT || 3333);
const REPO_ROOT = fileURLToPath(new URL('../../', import.meta.url));
const CLASSIC_ROOT = process.env.STATIC_ROOT || REPO_ROOT;
const WEB_ROOT = process.env.WEB_ROOT || fileURLToPath(new URL('../../web/dist/', import.meta.url));
const HOME = homeFromEnv(process.env);
const FORECAST_KEYS = forecastKeysFromEnv(process.env);

const app = createApp({ home: HOME, forecastKeys: FORECAST_KEYS });

// Never serve dotfiles (.git, .env, ...), dependencies, or the server and web source trees.
app.use('*', async (c, next) => {
    const segments = c.req.path.split('/').filter(Boolean);
    const blocked =
        segments.some((s) => s.startsWith('.') || s === 'node_modules') ||
        (segments[0] === 'classic' && ['server', 'web'].includes(segments[1]));
    if (blocked) return c.notFound();
    await next();
});

// Fingerprinted build files never change; everything else revalidates on each load
// (same as the old `http-server -c-1`), so a rebuild shows up on reload.
app.use('*', async (c, next) => {
    await next();
    const immutable = c.req.path.startsWith('/assets/') && c.res.status == 200;
    c.res.headers.set('Cache-Control', immutable ? 'public, max-age=31536000, immutable' : 'no-cache');
});

app.get('/classic', (c) => c.redirect('/classic/', 301));
app.use(
    '/classic/*',
    serveStatic({ root: CLASSIC_ROOT, rewriteRequestPath: (path) => path.replace(/^\/classic/, '') }),
);
app.use('*', serveStatic({ root: WEB_ROOT }));

const server = serve({ fetch: app.fetch, port: PORT }, (info) => {
    console.log(`Weather app on http://localhost:${info.port}`);
    console.log(`  new app      ${WEB_ROOT}`);
    console.log(`  classic app  ${CLASSIC_ROOT} at /classic/`);
    console.log(`  home         ${HOME ? HOME.label : 'not set, so each device picks its own'}`);
    const keyed = Object.entries(PROVIDERS)
        .map(([id, p]) => `${p.name} ${FORECAST_KEYS[id] ? (HOME ? 'on' : 'off (needs home)') : 'off'}`)
        .join(', ');
    console.log(`  forecasts    ${keyed}`);
});

// Docker sends SIGTERM on stop; exit promptly instead of waiting to be killed.
for (const signal of ['SIGTERM', 'SIGINT']) {
    process.on(signal, () => server.close(() => process.exit(0)));
}
