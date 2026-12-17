import { describe, expect, it } from 'vitest';
import { PRACTICE_PREFIX, rankAlerts } from '../data/alerts';
import type { Alert } from '../data/nws';
import { EMPTY, endedText, homeMode, layoutFor, track, type Tracked } from './homeMode';

const NOW = new Date('2026-05-06T22:00:00Z');
const MIN = 60_000;

let n = 0;
function alert(event: string, minutesLeft = 30, extra: Partial<Alert> = {}): Alert {
  n += 1;
  return {
    id: `urn:test:${n}`,
    event,
    headline: event,
    nwsHeadline: '',
    severity: 'Severe',
    urgency: 'Immediate',
    sent: new Date(NOW.getTime() - 10 * MIN),
    onset: null,
    expires: new Date(NOW.getTime() + minutesLeft * MIN),
    ends: null,
    sender: 'NWS Test',
    areaDesc: 'Test County',
    description: '',
    instruction: '',
    parameters: { VTEC: [`/O.NEW.KTST.XX.W.${String(n).padStart(4, '0')}.000000T0000Z-000000T0000Z/`] },
    geometry: null,
    ...extra,
  };
}

const views = (...alerts: Alert[]) => rankAlerts(alerts);

describe('home mode', () => {
  it('is calm with nothing in effect and no severe risk', () => {
    expect(homeMode([], -1, NOW).mode).toBe('calm');
    expect(homeMode([], 0, NOW).mode).toBe('calm'); // general thunderstorms only
  });

  it('is a heads-up for advisories, other watches and warnings, and Marginal+ days', () => {
    for (const event of ['Wind Advisory', 'Winter Storm Warning', 'Heat Advisory', 'Flood Watch', 'Special Weather Statement']) {
      expect(homeMode(views(alert(event)), -1, NOW).mode, event).toBe('heads-up');
    }
    expect(homeMode([], 1, NOW).mode).toBe('heads-up');
    // decision 1: even an Enhanced or High risk keeps the everyday layout until a watch
    expect(homeMode([], 5, NOW).mode).toBe('heads-up');
  });

  it('is severe for watches and warnings for severe storms', () => {
    for (const event of [
      'Tornado Warning',
      'Severe Thunderstorm Warning',
      'Flash Flood Warning',
      'Extreme Wind Warning',
      'Tornado Watch',
      'Severe Thunderstorm Watch',
    ]) {
      const m = homeMode(views(alert('Wind Advisory'), alert(event)), -1, NOW);
      expect(m.mode, event).toBe('severe');
      expect(m.triggers.map((v) => v.alert.event)).toEqual([event]);
    }
  });

  it('counts a practice warning', () => {
    const m = homeMode(views(alert('Tornado Warning', 30, { id: `${PRACTICE_PREFIX}x` })), -1, NOW);
    expect(m.mode).toBe('severe');
    expect(m.triggers[0].practice).toBe(true);
  });

  it('ignores a watch NWS still lists after it ended', () => {
    expect(homeMode(views(alert('Tornado Watch', -1)), -1, NOW).mode).toBe('calm');
  });
});

describe('layout', () => {
  const watch = views(alert('Tornado Watch', 120));
  const severe = homeMode(watch, 3, NOW);

  it('follows the mode when the person hasn’t chosen', () => {
    expect(layoutFor(severe, null)).toBe('severe');
    expect(layoutFor(homeMode([], 3, NOW), null)).toBe('everyday');
  });

  it('keeps the person’s choice for the rest of the event', () => {
    expect(layoutFor(severe, { layout: 'everyday', keys: [watch[0].key] })).toBe('everyday');
  });

  it('goes back to severe when a new watch or warning arrives', () => {
    const both = homeMode([...watch, ...views(alert('Tornado Warning'))], 3, NOW);
    expect(layoutFor(both, { layout: 'everyday', keys: [watch[0].key] })).toBe('severe');
  });

  it('is always everyday outside a severe event', () => {
    expect(layoutFor(homeMode([], -1, NOW), { layout: 'severe', keys: [] })).toBe('everyday');
  });
});

describe('when the event ends', () => {
  const watch = views(alert('Tornado Watch', 120));
  const during = track(EMPTY, homeMode(watch, 3, NOW), NOW);

  it('remembers what was in effect', () => {
    expect(during.active).toEqual([{ title: 'Tornado Watch', end: NOW.getTime() + 120 * MIN, practice: false }]);
    expect(track(during, homeMode(watch, 3, NOW), NOW)).toBe(during);
  });

  it('says what ended, and when: now if it was canceled early', () => {
    const later = new Date(NOW.getTime() + 60 * MIN);
    const after = track({ ...during, choice: { layout: 'everyday', keys: [watch[0].key] } }, homeMode([], 3, later), later);
    expect(after).toEqual({ choice: null, active: null, ended: { text: 'Tornado Watch', at: later.getTime() } });
  });

  it('uses its end time when it expired while the app was closed', () => {
    const muchLater = new Date(NOW.getTime() + 600 * MIN);
    expect(track(during, homeMode([], -1, muchLater), muchLater).ended?.at).toBe(NOW.getTime() + 120 * MIN);
  });

  it('clears the note when a new event starts', () => {
    const ended: Tracked = { choice: null, active: null, ended: { text: 'Tornado Watch', at: NOW.getTime() } };
    expect(track(ended, homeMode(watch, 3, NOW), NOW).ended).toBeNull();
  });

  it('changes nothing on calm days', () => {
    expect(track(EMPTY, homeMode([], -1, NOW), NOW)).toBe(EMPTY);
  });

  it('names what ended', () => {
    const a = (title: string, practice = false) => ({ title, end: 0, practice });
    expect(endedText([a('Tornado Watch')])).toBe('Tornado Watch');
    expect(endedText([a('Tornado Watch'), a('Severe Thunderstorm Warning')])).toBe('Tornado Watch and Severe Thunderstorm Warning');
    expect(endedText([a('Tornado Watch'), a('Flash Flood Warning'), a('Severe Thunderstorm Warning')])).toBe('Tornado Watch and 2 others');
    expect(endedText([a('Practice: Tornado Emergency', true), a('Practice: Tornado Watch', true)])).toBe('Practice');
  });
});
