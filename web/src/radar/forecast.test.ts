import { afterEach, describe, expect, it, vi } from 'vitest';
import { forecastFrames, forecastKind, fromNow, PRECIP_TYPES, runAge } from './forecast';
import { notchPositions } from './Scrubber';
import { forecastRun, forecastTiles } from './source';

const MIN = 60_000;
const RUN = new Date('2026-12-17T16:00:00Z');
const at = (h: number, m = 0) => new Date(RUN.getTime() + (h * 60 + m) * MIN);

describe('forecast frames', () => {
  it('runs 6 hours ahead in 15-minute steps, leaving off frames already past', () => {
    const frames = forecastFrames(RUN, at(2, 20), 6);
    expect(frames[0]).toEqual({ minute: 150, time: at(2, 30) });
    expect(frames.at(-1)).toEqual({ minute: 495, time: at(8, 15) });
    expect(frames).toHaveLength(24);
  });

  it('runs 12 hours ahead in hourly steps', () => {
    const frames = forecastFrames(RUN, at(2, 20), 12);
    expect(frames.map((f) => f.minute)).toEqual([180, 240, 300, 360, 420, 480, 540, 600, 660, 720, 780, 840]);
  });

  it('stops at the last frame the model has, 18 hours after the run', () => {
    const frames = forecastFrames(RUN, at(9), 12);
    expect(frames.at(-1)!.minute).toBe(1080);
    expect(frames).toHaveLength(9);
  });

  it('starts after now, not on it', () => {
    expect(forecastFrames(RUN, at(3), 6)[0].minute).toBe(195);
  });
});

describe('run age', () => {
  it('stays calm for the usual 2 to 3½ hours, then amber after 4 and bold after 6', () => {
    expect(runAge(RUN, at(3, 30))).toBe('fresh');
    expect(runAge(RUN, at(4, 1))).toBe('stale');
    expect(runAge(RUN, at(6, 1))).toBe('old');
  });
});

describe('forecast colors', () => {
  it('picks rain and snow colors from November through March unless chosen', () => {
    expect(forecastKind('auto', new Date(2026, 11, 17))).toBe('REFP');
    expect(forecastKind('auto', new Date(2026, 2, 31))).toBe('REFP');
    expect(forecastKind('auto', new Date(2026, 3, 1))).toBe('REFD');
    expect(forecastKind('REFD', new Date(2026, 11, 17))).toBe('REFD');
  });

  it('has a full ramp for each of the four kinds', () => {
    expect(PRECIP_TYPES.map((t) => t.name)).toEqual(['Rain', 'Snow', 'Freezing rain', 'Sleet']);
    for (const t of PRECIP_TYPES) expect(t.colors).toHaveLength(22);
  });
});

describe('time ahead', () => {
  it('reads in minutes, then hours and minutes', () => {
    expect(fromNow(at(0, 15), RUN)).toBe('in 15 min');
    expect(fromNow(at(2), RUN)).toBe('in 2 hr');
    expect(fromNow(at(2, 15), RUN)).toBe('in 2 hr 15 min');
  });
});

describe('forecast tiles', () => {
  it('spells out the run, so frames from two runs never mix', () => {
    expect(forecastTiles('REFP', RUN, 135)).toBe(
      'https://mesonet.agron.iastate.edu/cache/tile.py/1.0.0/hrrr::REFP-F0135-202612171600/{z}/{x}/{y}.png',
    );
  });
});

describe('forecast run', () => {
  afterEach(() => vi.unstubAllGlobals());
  const serve = (files: Record<string, string>) =>
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => {
        const name = url.split('/').pop()!;
        return name in files ? new Response(files[name]) : new Response('', { status: 404 });
      }),
    );
  const meta = (run: string) => JSON.stringify({ model_init_utc: run });

  it('uses the newest run once its frames reach far enough', async () => {
    serve({ 'refd_0000.json': meta('2026-12-17T16:00:00Z'), 'refd_0495.json': meta('2026-12-17T16:00:00Z') });
    expect(await forecastRun(6, at(2, 20))).toEqual(RUN);
  });

  it('keeps the run before while the newest is still coming out', async () => {
    serve({ 'refd_0000.json': meta('2026-12-17T17:00:00Z'), 'refd_0450.json': meta('2026-12-17T16:00:00Z') });
    expect(await forecastRun(6, at(2, 20))).toEqual(RUN);
  });

  it('shrugs off an empty file from IEM', async () => {
    serve({ 'refd_0000.json': meta('2026-12-17T16:00:00Z'), 'refd_0495.json': '' });
    expect(await forecastRun(6, at(2, 20))).toEqual(RUN);
  });

  it('says so when IEM can’t be reached', async () => {
    serve({});
    await expect(forecastRun(6, at(2, 20))).rejects.toThrow('Could not reach the forecast radar');
  });
});

describe('timeline', () => {
  const times = [at(0), at(0, 5), at(0, 10), at(0, 15), at(0, 30), at(0, 45), at(1)];

  it('spaces radar alone across the whole track', () => {
    expect(notchPositions(times.slice(0, 3))).toEqual([0, 50, 100]);
  });

  it('gives radar the first stretch and the forecast its own after Now', () => {
    const p = notchPositions(times, 3);
    expect(p.slice(0, 3)).toEqual([0, 15, 30]);
    expect(p[3]).toBe(40);
    expect(p.at(-1)).toBe(100);
    expect(p[4]).toBeCloseTo(60);
  });
});
