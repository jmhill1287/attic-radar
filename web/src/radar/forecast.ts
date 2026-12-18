// Which forecast radar frames to show, and how to describe them. No fetching here.
import { HRRR_LAST_MINUTE, type ForecastKind } from './source';

const MIN = 60_000;
const HOUR = 60 * MIN;

/** how far ahead the forecast loop runs: 6 hours in 15-minute steps, or 12 in hourly steps */
export type Ahead = 6 | 12;

export interface ForecastFrame {
  /** minutes after the run */
  minute: number;
  time: Date;
}

/** The frames from just after now to `ahead` hours out. Frames already past are left off. */
export function forecastFrames(run: Date, now: Date, ahead: Ahead): ForecastFrame[] {
  const step = ahead === 6 ? 15 : 60;
  const end = now.getTime() + ahead * HOUR;
  const frames: ForecastFrame[] = [];
  for (let minute = step; minute <= HRRR_LAST_MINUTE; minute += step) {
    const time = new Date(run.getTime() + minute * MIN);
    if (time.getTime() <= now.getTime()) continue;
    if (time.getTime() > end) break;
    frames.push({ minute, time });
  }
  return frames;
}

/**
 * How old the run is. IEM's newest run is normally 2 to 3½ hours old, so amber means a
 * run was missed (over 4 hours) and bold means several were (over 6).
 */
export function runAge(run: Date, now: Date): 'fresh' | 'stale' | 'old' {
  const hours = (now.getTime() - run.getTime()) / HOUR;
  return hours > 6 ? 'old' : hours > 4 ? 'stale' : 'fresh';
}

/** 'auto' picks rain and snow colors from November through March, radar colors otherwise. */
export type ColorChoice = 'auto' | ForecastKind;

export function forecastKind(choice: ColorChoice, now: Date): ForecastKind {
  if (choice !== 'auto') return choice;
  const month = now.getMonth(); // 0 = January
  return month >= 10 || month <= 2 ? 'REFP' : 'REFD';
}

/** "in 15 min", "in 2 hr", "in 2 hr 15 min" */
export function fromNow(time: Date, now: Date) {
  const minutes = Math.max(0, Math.round((time.getTime() - now.getTime()) / MIN));
  if (minutes < 60) return `in ${minutes} min`;
  const hours = Math.floor(minutes / 60);
  return `in ${hours} hr${minutes % 60 ? ` ${minutes % 60} min` : ''}`;
}

/**
 * IEM's colors for the REFP layer (pyIEM's radar_ptype), light to heavy, 0 to 55 dBZ in
 * 2.5 dBZ steps. Snow's last six turn pink for heavy snow; rain's turn yellow.
 */
export const PRECIP_TYPES: { name: string; colors: string[] }[] = [
  {
    name: 'Rain',
    colors: (
      '#eef8ea #e5f5e0 #d6efd0 #c7e9c0 #b4e1ad #a0d99b #8ace88 #73c476 #5ab769 #40aa5d #319a50 ' +
      '#228a44 #117b38 #006c2c #005723 #00441b #ffe81a #ffd710 #ffc505 #ffb700 #ffab00 #ffa000'
    ).split(' '),
  },
  {
    name: 'Snow',
    colors: (
      '#b4dae6 #99ccdd #81c0d5 #66b3cc #4ea6c4 #3399bb #1b8db3 #0080aa #0073a2 #006699 #005a91 ' +
      '#004d88 #003f7f #003377 #00266e #001a66 #8d003b #b80b4e #d81b6a #e53592 #df66b0 #cd8bc2'
    ).split(' '),
  },
  {
    name: 'Freezing rain',
    colors: (
      '#ffeee6 #fee6da #fedecf #fdd0bc #fcc2aa #fcb499 #fca588 #fc9576 #fc8767 #fb7858 #fb694a ' +
      '#f7593f #f24734 #ec382b #de2b25 #d11e1f #c4161c #b61319 #a81016 #940b13 #7c0510 #67000d'
    ).split(' '),
  },
  {
    name: 'Sleet',
    colors: (
      '#f8f6fa #f3f1f7 #eeecf4 #e6e5f1 #dedded #d5d5e9 #cacae3 #bebfdd #b4b4d7 #a9a7cf #9e9ac8 ' +
      '#9390c3 #8885be #7e79b8 #7669af #6e58a7 #66499f #5e3a98 #552a90 #4e1c8a #460d83 #3f007d'
    ).split(' '),
  },
];

/** A CSS gradient through a ramp, skipping the faintest steps that vanish on the dark panel. */
export function rampGradient(colors: string[]) {
  return `linear-gradient(to right, ${colors.slice(2).join(', ')})`;
}
