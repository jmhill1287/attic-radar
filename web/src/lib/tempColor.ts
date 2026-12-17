// Temperature colors for the 10-day bars: the weather-map convention of violet and blue for
// cold through green and yellow to red for hot. Allowed by DESIGN.md as the one exception
// to rule 1 outside hazards (PLAN.md §7, decision 2). Stops in °F, tuned for the dark page.
const STOPS: [number, [number, number, number]][] = [
  [0, [0x9a, 0x86, 0xe8]],
  [20, [0x6f, 0x93, 0xee]],
  [35, [0x4f, 0xaa, 0xe6]],
  [50, [0x4c, 0xc4, 0xb0]],
  [62, [0x8c, 0xcf, 0x6a]],
  [72, [0xe3, 0xcf, 0x55]],
  [82, [0xf0, 0xa2, 0x4a]],
  [92, [0xee, 0x6e, 0x4f]],
  [102, [0xd9, 0x47, 0x5a]],
];

/** The color for a temperature in °C. */
export function tempColor(c: number) {
  const f = (c * 9) / 5 + 32;
  if (f <= STOPS[0][0]) return rgb(STOPS[0][1]);
  for (let i = 1; i < STOPS.length; i++) {
    const [f1, c1] = STOPS[i];
    if (f <= f1) {
      const [f0, c0] = STOPS[i - 1];
      const t = (f - f0) / (f1 - f0);
      return rgb(c0.map((v, k) => v + (c1[k] - v) * t) as [number, number, number]);
    }
  }
  return rgb(STOPS[STOPS.length - 1][1]);
}

const rgb = ([r, g, b]: [number, number, number]) => `rgb(${Math.round(r)} ${Math.round(g)} ${Math.round(b)})`;
