import { Hono } from 'hono';
import { proxyHandler, proxyPreflight } from './proxy.js';

/**
 * Home location from HOME_LAT / HOME_LON / HOME_NAME, so every device opens on it.
 * Returns null when they're unset; then each device picks its own home.
 */
export function homeFromEnv(env) {
    if (!env.HOME_LAT || !env.HOME_LON) return null;
    const lat = Number(env.HOME_LAT);
    const lon = Number(env.HOME_LON);
    if (!Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) {
        console.warn('HOME_LAT and HOME_LON are not valid coordinates, so each device will pick its own home.');
        return null;
    }
    return { lat, lon, label: env.HOME_NAME?.trim() || 'Home' };
}

// Routes shared by every runtime (Node in Docker now, Cloudflare Workers later).
export function createApp({ home = null } = {}) {
    const app = new Hono();

    app.get('/healthz', (c) => c.json({ ok: true }));
    app.get('/config.json', (c) => c.json({ home }));

    app.options('/proxy', () => proxyPreflight());
    app.get('/proxy', proxyHandler);

    return app;
}
