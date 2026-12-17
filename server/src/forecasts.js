// Forecasts from providers that need an API key: Pirate Weather and Google.
//
// The keys stay on this server. The browser asks for /api/forecast/<source> and gets that
// provider's own JSON for home, plus when it was fetched. Only home is ever looked up and
// one cache serves every device, so the number of upstream calls is set by the cache time,
// not by how many phones are open. A monthly ceiling under each free tier backs that up.
//
// Web-standard APIs only (fetch, Response), so this can move to a Cloudflare Worker.

const MINUTE = 60_000;
const USER_AGENT = 'home-weather-app/0.1 (personal, non-commercial)';
const UPSTREAM_TIMEOUT_MS = 20_000;

export const PROVIDERS = {
    pirate: {
        name: 'Pirate Weather',
        envKey: 'PIRATE_WEATHER_KEY',
        ttl: 15 * MINUTE,
        // free tier: 10,000 calls a month. One call per refresh: about 2,900 a month.
        monthlyCeiling: 9_000,
        fetch: fetchPirate,
    },
    google: {
        name: 'Google Weather',
        envKey: 'GOOGLE_WEATHER_KEY',
        ttl: 30 * MINUTE,
        // free tier: 10,000 calls a month (Essentials). Four calls per refresh: about 5,800 a month.
        monthlyCeiling: 9_000,
        fetch: fetchGoogle,
    },
};

/** Keys from the environment; a blank key turns its source off. */
export function forecastKeysFromEnv(env) {
    return Object.fromEntries(
        Object.entries(PROVIDERS).map(([id, p]) => [id, (env[p.envKey] ?? '').trim()]),
    );
}

class UpstreamError extends Error {
    constructor(message, status) {
        super(message);
        this.status = status;
    }
}

/** GET JSON from a provider. Errors name the provider, never the URL (it holds the key). */
async function getJson(url, name, count) {
    count();
    let response;
    try {
        response = await fetch(url, {
            headers: { 'User-Agent': USER_AGENT, Accept: 'application/json' },
            signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
        });
    } catch {
        throw new UpstreamError(`${name} did not respond`);
    }
    if (!response.ok) throw new UpstreamError(`${name} returned ${response.status}`, response.status);
    return response.json();
}

// about 1 km; nothing finer leaves the house
const round = (n) => Math.round(n * 100) / 100;

async function fetchPirate({ lat, lon }, key, count) {
    // ca: °C and km/h; version 2 adds rain, snow and ice amounts; extend: 168 hours
    const url =
        `https://api.pirateweather.net/forecast/${encodeURIComponent(key)}/${round(lat)},${round(lon)}` +
        '?units=ca&version=2&extend=hourly&icon=pirate&exclude=alerts';
    return getJson(url, 'Pirate Weather', count);
}

async function fetchGoogle({ lat, lon }, key, count) {
    const base = 'https://weather.googleapis.com/v1';
    const q = `key=${encodeURIComponent(key)}&location.latitude=${round(lat)}&location.longitude=${round(lon)}&unitsSystem=METRIC`;
    const name = 'Google Weather';
    const [current, days] = await Promise.all([
        getJson(`${base}/currentConditions:lookup?${q}`, name, count),
        getJson(`${base}/forecast/days:lookup?${q}&days=10&pageSize=10`, name, count),
    ]);
    // 24 hours a page; two pages cover the next 48 hours
    const hours = [];
    let token = '';
    for (let page = 0; page < 2; page++) {
        const more = token ? `&pageToken=${encodeURIComponent(token)}` : '';
        const result = await getJson(`${base}/forecast/hours:lookup?${q}&hours=48&pageSize=24${more}`, name, count);
        hours.push(...(result.forecastHours ?? []));
        token = result.nextPageToken;
        if (!token) break;
    }
    return { timeZone: days.timeZone?.id ?? current.timeZone?.id ?? null, current, hours, days: days.forecastDays ?? [] };
}

const monthOf = (ms) => new Date(ms).toISOString().slice(0, 7);

/**
 * The forecast routes for one home and set of keys.
 * `now` and `monthlyCeilings` are only there for tests.
 */
export function createForecasts({ home, keys, now = () => Date.now(), monthlyCeilings = {} }) {
    const ceiling = (id) => monthlyCeilings[id] ?? PROVIDERS[id].monthlyCeiling;
    const state = new Map(
        Object.keys(PROVIDERS).map((id) => [
            id,
            { body: null, fetched: 0, expires: 0, retryAt: 0, error: null, inflight: null, month: monthOf(now()), calls: 0 },
        ]),
    );

    const configured = () => (home ? Object.keys(PROVIDERS).filter((id) => keys[id]) : []);

    function refresh(id) {
        const provider = PROVIDERS[id];
        const s = state.get(id);
        const count = () => {
            const month = monthOf(now());
            if (month !== s.month) {
                s.month = month;
                s.calls = 0;
            }
            s.calls++;
        };
        s.inflight = provider
            .fetch(home, keys[id], count)
            .then((body) => {
                const t = now();
                Object.assign(s, { body, fetched: t, expires: t + provider.ttl, error: null, retryAt: 0 });
            })
            .catch((err) => {
                const auth = err.status === 401 || err.status === 403;
                // a bad key won't fix itself in five minutes
                Object.assign(s, { error: err.message, retryAt: now() + (auth ? 60 : 5) * MINUTE });
                console.error(`[forecast] ${err.message}`);
            })
            .finally(() => {
                s.inflight = null;
            });
        return s.inflight;
    }

    /** { status, body } for /api/forecast/<id> */
    async function lookup(id) {
        const provider = PROVIDERS[id];
        if (!provider) return { status: 404, body: { error: `No forecast source called ${id}` } };
        if (!home) {
            return { status: 404, body: { error: 'The home server has no HOME_LAT and HOME_LON, and it only looks up keyed forecasts for home' } };
        }
        if (!keys[id]) return { status: 404, body: { error: `${provider.name} isn't set up (no ${provider.envKey} on the home server)` } };

        const s = state.get(id);
        const t = now();
        if (monthOf(t) !== s.month) {
            s.month = monthOf(t);
            s.calls = 0;
        }
        const fresh = s.body && t < s.expires;
        if (!fresh) {
            if (s.inflight) await s.inflight;
            else if (t < s.retryAt) {
                // failed recently: wait before asking again
            } else if (s.calls >= ceiling(id)) {
                s.error = `${provider.name} has used ${s.calls} calls this month, the most this server will make`;
            } else await refresh(id);
        }

        if (!s.body) return { status: 502, body: { error: s.error ?? `${provider.name} gave no forecast` } };
        return {
            status: 200,
            body: {
                source: id,
                fetched: new Date(s.fetched).toISOString(),
                // older than its cache time because the last refresh failed or the ceiling was hit
                stale: now() >= s.expires,
                error: s.error ?? undefined,
                data: s.body,
            },
        };
    }

    /** Which sources are set up, and their use this month, for Settings. */
    function status() {
        return {
            sources: Object.entries(PROVIDERS).map(([id, p]) => {
                const s = state.get(id);
                return {
                    id,
                    name: p.name,
                    configured: !!home && !!keys[id],
                    month: s.month,
                    callsThisMonth: s.calls,
                    monthlyCeiling: ceiling(id),
                    fetched: s.fetched ? new Date(s.fetched).toISOString() : null,
                    error: s.error,
                };
            }),
        };
    }

    return { configured, lookup, status };
}
