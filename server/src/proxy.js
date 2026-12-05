// Allowlisted, caching proxy for the few weather feeds that don't send CORS headers.
//
// Only uses web-standard APIs (fetch, Request, Response), so the same code can run
// on Node now and on a Cloudflare Worker later.
//
// The legacy app calls it as `ut.phpProxy + url`, i.e. `/proxy?url=https://host/path?a=1&b=2`,
// with the target URL appended unencoded. So the target is everything after `url=`,
// not a parsed query parameter.

// host -> seconds to cache a successful response
export const ALLOWED_HOSTS = new Map([
    ['tgftp.nws.noaa.gov', 15],        // latest Level 3 files, radar status messages, SPC outlook text
    ['aviationweather.gov', 60],       // METARs
    ['www.aviationweather.gov', 60],
    ['www.nhc.noaa.gov', 60],          // hurricanes
    ['ftp.nhc.noaa.gov', 60],
    ['www.metoc.navy.mil', 300],       // JTWC (hurricane archive)
    ['saratoga-weather.org', 30],      // lightning placefile
]);

const USER_AGENT = 'home-weather-app/0.1 (personal, non-commercial)';
const UPSTREAM_TIMEOUT_MS = 20_000;
const MAX_CACHE_ENTRIES = 300;

// key -> { expires, promise }  (promise resolves to { status, body, contentType, lastModified })
const cache = new Map();

const CORS_HEADERS = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': '*',
    'Access-Control-Expose-Headers': 'Last-Modified, X-Proxy-Cache',
};

export function parseTarget(requestUrl) {
    const marker = requestUrl.indexOf('url=');
    if (marker == -1) return null;

    let target = requestUrl.slice(marker + 'url='.length);
    if (/^https?%3A/i.test(target)) target = decodeURIComponent(target);

    // the legacy app's cache-buster (`&?nocache=123`) is only meant for the browser
    target = target.replace(/[&?]+nocache=\d+/g, '').replace(/[?&]+$/, '');

    try {
        const url = new URL(target);
        if (url.protocol != 'https:' && url.protocol != 'http:') return null;
        url.hash = '';
        return url;
    } catch {
        return null;
    }
}

async function fetchUpstream(url) {
    const response = await fetch(url, {
        headers: { 'User-Agent': USER_AGENT },
        redirect: 'follow',
        signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
    });
    // a redirect must not escape the allowlist
    const finalHost = new URL(response.url).hostname;
    if (!ALLOWED_HOSTS.has(finalHost)) {
        throw new Error(`upstream redirected to non-allowlisted host ${finalHost}`);
    }
    return {
        status: response.status,
        body: await response.arrayBuffer(),
        contentType: response.headers.get('Content-Type'),
        lastModified: response.headers.get('Last-Modified'),
    };
}

function getCached(url, ttlSeconds) {
    const key = url.href;
    const now = Date.now();
    const hit = cache.get(key);
    if (hit && hit.expires > now) return { entry: hit.promise, cacheStatus: 'HIT' };

    const promise = fetchUpstream(url);
    cache.set(key, { expires: now + ttlSeconds * 1000, promise });
    // only keep successful responses; failures are retried on the next request
    promise.then(
        (result) => { if (result.status != 200) cache.delete(key); },
        () => cache.delete(key),
    );

    if (cache.size > MAX_CACHE_ENTRIES) {
        for (const [k, v] of cache) {
            if (v.expires <= now || cache.size > MAX_CACHE_ENTRIES) cache.delete(k);
            if (cache.size <= MAX_CACHE_ENTRIES) break;
        }
    }
    return { entry: promise, cacheStatus: 'MISS' };
}

export function proxyPreflight() {
    return new Response(null, { status: 204, headers: CORS_HEADERS });
}

export async function proxyHandler(c) {
    const url = parseTarget(c.req.url);
    if (!url) {
        return c.json({ error: 'expected /proxy?url=<http(s) URL>' }, 400, CORS_HEADERS);
    }
    const ttl = ALLOWED_HOSTS.get(url.hostname);
    if (ttl == undefined) {
        return c.json({ error: `host not allowed: ${url.hostname}` }, 403, CORS_HEADERS);
    }

    const { entry, cacheStatus } = getCached(url, ttl);
    let result;
    try {
        result = await entry;
    } catch (err) {
        console.error(`[proxy] ${url.href} failed: ${err.message}`);
        return c.json({ error: 'upstream fetch failed' }, 502, CORS_HEADERS);
    }

    const headers = new Headers(CORS_HEADERS);
    headers.set('Cache-Control', 'no-store');
    headers.set('X-Proxy-Cache', cacheStatus);
    if (result.contentType) headers.set('Content-Type', result.contentType);
    if (result.lastModified) headers.set('Last-Modified', result.lastModified);

    return new Response(result.body, { status: result.status, headers });
}
