import { Hono } from 'hono';
import { proxyHandler, proxyPreflight } from './proxy.js';

// Routes shared by every runtime (Node in Docker now, Cloudflare Workers later).
export function createApp() {
    const app = new Hono();

    app.get('/healthz', (c) => c.json({ ok: true }));

    app.options('/proxy', () => proxyPreflight());
    app.get('/proxy', proxyHandler);

    return app;
}
