import type { Bar, Timeframe } from '../data/timeframes.ts';

// Replay timing and candle-formation rules, matching gainzalgo.com's Replay.

export const SPEEDS = [0.1, 0.2, 0.3, 0.5, 1, 2, 3, 5, 7, 10];
export const DEFAULT_SPEED = 1;

// At 1x a new bar is revealed every 700 ms.
export const barIntervalMs = (speed: number) => Math.round(700 / speed);

export type Granularity = '150ms' | '350ms' | '650ms' | 'tick' | string; // string = sub-timeframe id, e.g. '1'
export const DEFAULT_GRANULARITY: Granularity = 'tick';

export const COSMETIC_OPTIONS = [
  { value: '150ms', label: '150ms', short: '150', ms: 150 },
  { value: '350ms', label: '350ms', short: '350', ms: 350 },
  { value: '650ms', label: '650ms', short: '650', ms: 650 },
  { value: 'tick', label: '1 tick', short: 'Tick', ms: 1100 },
];

const COSMETIC_STEPS = 4;
const MIN_REAL_SUBBARS = 2;

export type IntervalOption = { value: Granularity; label: string; short: string };

// Update-interval menu: the animated presets, then every real timeframe up to the chart's own.
export function intervalOptions(tf: Timeframe, all: Timeframe[]): IntervalOption[] {
  const upTo = all.slice(0, all.findIndex((t) => t.id === tf.id) + 1);
  return [
    ...COSMETIC_OPTIONS.map(({ value, label, short }) => ({ value, label, short })),
    ...upTo.map((t) => ({ value: t.id, label: t.label, short: t.label })),
  ];
}

export const isCosmetic = (g: Granularity) => COSMETIC_OPTIONS.some((o) => o.value === g);

// Real sub-bars play slower the more of them there are: 1.1 s for 2, up to 9 s for 40+.
export function realDurationMs(count: number) {
  const n = Math.max(MIN_REAL_SUBBARS, Math.min(40, count));
  return Math.round(1100 + ((n - MIN_REAL_SUBBARS) / (40 - MIN_REAL_SUBBARS)) * (9000 - 1100));
}

// Small seeded PRNG so a candle always animates the same way.
function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Approximate how a candle formed: drift from the open toward the close side's extreme,
// with some noise, and land on the real OHLC on the last frame.
export function syntheticFrames(bar: Bar, steps = COSMETIC_STEPS): Bar[] {
  const n = Math.max(COSMETIC_STEPS, Math.floor(steps));
  const rand = rng(Math.floor(bar.timestamp / 1000));
  const bearish = bar.close < bar.open;
  const target = bearish ? bar.low : bar.high;
  const range = Math.abs(target - bar.open) || Math.abs(bar.high - bar.low) || 1;
  const frames: Bar[] = [{ ...bar, high: bar.open, low: bar.open, close: bar.open }];
  let hi = bar.open;
  let lo = bar.open;
  for (let i = 1; i < n - 1; i++) {
    const ideal = bar.open + ((target - bar.open) * i) / (n - 1);
    const noisy = ideal + (rand() * 2 - 1) * 0.15 * range;
    const close = Math.min(bar.high, Math.max(bar.low, noisy));
    hi = Math.max(hi, close);
    lo = Math.min(lo, close);
    frames.push({ ...bar, high: hi, low: lo, close });
  }
  frames.push({ ...bar });
  return frames;
}

// Build the candle from real lower-timeframe bars: running high/low, close of the latest sub-bar.
export function realFrames(bar: Bar, sub: Bar[]): Bar[] {
  const frames: Bar[] = [{ ...bar, high: bar.open, low: bar.open, close: bar.open }];
  let hi = bar.open;
  let lo = bar.open;
  for (const s of sub) {
    hi = Math.max(hi, s.high);
    lo = Math.min(lo, s.low);
    frames.push({ ...bar, high: hi, low: lo, close: s.close });
  }
  frames.push({ ...bar });
  return frames;
}

export type FormationPlan = { frames: Bar[]; durationMs: number; kind: 'cosmetic' | 'real' | 'fallback' };

// Pick the animation for one revealed bar. sub = the lower-timeframe bars inside it, if fetched.
export function planFormation(bar: Bar, granularity: Granularity, sub: Bar[] | null): FormationPlan {
  const preset = COSMETIC_OPTIONS.find((o) => o.value === granularity);
  if (preset) return { frames: syntheticFrames(bar), durationMs: preset.ms, kind: 'cosmetic' };
  if (sub && sub.length >= MIN_REAL_SUBBARS)
    return { frames: realFrames(bar, sub), durationMs: realDurationMs(sub.length), kind: 'real' };
  return { frames: syntheticFrames(bar), durationMs: 1100, kind: 'fallback' };
}

// Which frame to show after `elapsed` ms of a formation.
export const frameAt = (plan: FormationPlan, elapsed: number) =>
  Math.min(plan.frames.length - 1, Math.floor((elapsed / plan.durationMs) * (plan.frames.length - 1)));
