// node --test: the keyed forecast routes, with fetch replaced by a fake.
import assert from 'node:assert/strict';
import { afterEach, beforeEach, describe, it } from 'node:test';
import { createApp } from '../src/app.js';
import { createForecasts, forecastKeysFromEnv, PROVIDERS } from '../src/forecasts.js';

const HOME = { lat: 35.22264, lon: -97.43951, label: 'Norman' };
const KEYS = { pirate: 'pirate-secret', google: 'google-secret' };
const MIN = 60_000;

let calls;
let respond;
const realFetch = globalThis.fetch;

beforeEach(() => {
    calls = [];
    respond = (url) => Response.json({ url: url.replace(/secret/g, 'x'), ok: true });
    globalThis.fetch = async (url) => {
        calls.push(String(url));
        return respond(String(url));
    };
});
afterEach(() => {
    globalThis.fetch = realFetch;
});

function clock(start = Date.parse('2026-12-17T13:00:00Z')) {
    const c = { t: start, now: () => c.t, advance: (ms) => (c.t += ms) };
    return c;
}

describe('which sources are on', () => {
    it('needs both home and a key', () => {
        assert.deepEqual(createForecasts({ home: HOME, keys: KEYS }).configured(), ['pirate', 'google']);
        assert.deepEqual(createForecasts({ home: HOME, keys: { pirate: 'k', google: '' } }).configured(), ['pirate']);
        assert.deepEqual(createForecasts({ home: null, keys: KEYS }).configured(), []);
    });
    it('reads keys from the environment, blank meaning off', () => {
        assert.deepEqual(forecastKeysFromEnv({ PIRATE_WEATHER_KEY: ' abc ', GOOGLE_WEATHER_KEY: '' }), { pirate: 'abc', google: '' });
    });
    it('lists them in /config.json', async () => {
        const app = createApp({ home: HOME, forecastKeys: { pirate: 'k', google: '' } });
        const body = await (await app.request('/config.json')).json();
        assert.deepEqual(body.forecastSources, ['pirate']);
    });
});

describe('/api/forecast/<source>', () => {
    it('says why a source is unavailable', async () => {
        const f = createForecasts({ home: HOME, keys: { pirate: '', google: 'k' } });
        assert.equal((await f.lookup('nope')).status, 404);
        assert.match((await f.lookup('pirate')).body.error, /PIRATE_WEATHER_KEY/);
        const homeless = createForecasts({ home: null, keys: KEYS });
        assert.match((await homeless.lookup('google')).body.error, /HOME_LAT/);
        assert.equal(calls.length, 0);
    });

    it('asks Pirate Weather once per cache period, for rounded home coordinates', async () => {
        const c = clock();
        const f = createForecasts({ home: HOME, keys: KEYS, now: c.now });
        const first = await f.lookup('pirate');
        assert.equal(first.status, 200);
        assert.equal(first.body.stale, false);
        assert.equal(calls.length, 1);
        assert.match(calls[0], /\/forecast\/pirate-secret\/35\.22,-97\.44\?units=ca&version=2&extend=hourly/);

        c.advance(14 * MIN);
        await f.lookup('pirate');
        assert.equal(calls.length, 1, 'still cached');

        c.advance(2 * MIN);
        await f.lookup('pirate');
        assert.equal(calls.length, 2, 'refreshed after 15 minutes');
    });

    it('shares one upstream call between requests that arrive together', async () => {
        const f = createForecasts({ home: HOME, keys: KEYS });
        await Promise.all([f.lookup('pirate'), f.lookup('pirate'), f.lookup('pirate')]);
        assert.equal(calls.length, 1);
    });

    it('gathers Google’s current conditions, 10 days and two pages of hours', async () => {
        respond = (url) => {
            if (url.includes('currentConditions')) return Response.json({ currentTime: 'now', timeZone: { id: 'America/Chicago' } });
            if (url.includes('days:lookup')) return Response.json({ forecastDays: [{ d: 1 }], timeZone: { id: 'America/Chicago' } });
            if (url.includes('pageToken=p2')) return Response.json({ forecastHours: [{ h: 25 }] });
            return Response.json({ forecastHours: [{ h: 1 }], nextPageToken: 'p2' });
        };
        const f = createForecasts({ home: HOME, keys: KEYS });
        const { status, body } = await f.lookup('google');
        assert.equal(status, 200);
        assert.equal(calls.length, 4);
        assert.deepEqual(body.data.hours, [{ h: 1 }, { h: 25 }]);
        assert.deepEqual(body.data.days, [{ d: 1 }]);
        assert.equal(body.data.timeZone, 'America/Chicago');
        assert.ok(calls.every((u) => u.includes('unitsSystem=METRIC')));
        assert.ok(calls.some((u) => u.includes('days=10&pageSize=10')));
        assert.equal(f.status().sources.find((s) => s.id === 'google').callsThisMonth, 4);
    });

    it('serves the last good forecast, marked stale, when a refresh fails', async () => {
        const c = clock();
        const f = createForecasts({ home: HOME, keys: KEYS, now: c.now });
        await f.lookup('pirate');
        respond = () => new Response('nope', { status: 500 });
        c.advance(16 * MIN);
        const { status, body } = await f.lookup('pirate');
        assert.equal(status, 200);
        assert.equal(body.stale, true);
        assert.equal(body.error, 'Pirate Weather returned 500');

        // waits five minutes before trying again
        c.advance(2 * MIN);
        await f.lookup('pirate');
        assert.equal(calls.length, 2);
        c.advance(4 * MIN);
        await f.lookup('pirate');
        assert.equal(calls.length, 3);
    });

    it('waits an hour after a rejected key, and never names the key', async () => {
        const c = clock();
        respond = () => new Response('bad key', { status: 401 });
        const f = createForecasts({ home: HOME, keys: KEYS, now: c.now });
        const { status, body } = await f.lookup('pirate');
        assert.equal(status, 502);
        assert.equal(body.error, 'Pirate Weather returned 401');
        assert.ok(!JSON.stringify(f.status()).includes('secret'));

        c.advance(30 * MIN);
        await f.lookup('pirate');
        assert.equal(calls.length, 1);
        c.advance(31 * MIN);
        await f.lookup('pirate');
        assert.equal(calls.length, 2);
    });

    it('keeps the ceilings under the free tiers', () => {
        // 10,000 calls a month free for each
        assert.ok(PROVIDERS.pirate.monthlyCeiling < 10_000);
        assert.ok(PROVIDERS.google.monthlyCeiling + 3 < 10_000); // a refresh is 4 calls
    });

    it('stops at the monthly ceiling and starts again next month', async () => {
        const c = clock(Date.parse('2026-12-01T00:00:00Z'));
        const ceiling = 3;
        const f = createForecasts({ home: HOME, keys: KEYS, now: c.now, monthlyCeilings: { pirate: ceiling } });
        for (let i = 0; i < ceiling; i++) {
            await f.lookup('pirate');
            c.advance(16 * MIN);
        }
        assert.equal(calls.length, ceiling);
        const { status, body } = await f.lookup('pirate');
        assert.equal(calls.length, ceiling, 'no call past the ceiling');
        assert.equal(status, 200);
        assert.equal(body.stale, true);
        assert.match(body.error, /the most this server will make/);

        c.t = Date.parse('2027-01-01T00:00:00Z');
        const fresh = await f.lookup('pirate');
        assert.equal(calls.length, ceiling + 1);
        assert.equal(fresh.body.stale, false);
        assert.equal(f.status().sources.find((s) => s.id === 'pirate').callsThisMonth, 1);
    });

    it('is served by the app, never cached by the browser', async () => {
        const app = createApp({ home: HOME, forecastKeys: KEYS });
        const res = await app.request('/api/forecast/pirate');
        assert.equal(res.status, 200);
        assert.equal(res.headers.get('Cache-Control'), 'no-store');
        const status = await (await app.request('/api/forecast')).json();
        assert.deepEqual(status.sources.map((s) => [s.id, s.configured]), [['pirate', true], ['google', true]]);
    });
});
