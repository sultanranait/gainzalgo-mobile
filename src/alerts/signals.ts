import type { Bar } from '../data/timeframes.ts';

// The site's alerts fire on GainzAlgo indicator signals, which are proprietary. This demo
// uses a transparent stand-in with the same shape: a BUY or SELL on a closed candle.
export const STRATEGY = { id: 'ema-cross', label: 'EMA 9/21 Cross' };

export type Side = 'buy' | 'sell';
export type Signal = { timestamp: number; side: Side; price: number };

const FAST = 9;
const SLOW = 21;

function ema(values: number[], period: number): number[] {
  const k = 2 / (period + 1);
  const out: number[] = [];
  values.forEach((v, i) => out.push(i === 0 ? v : v * k + out[i - 1] * (1 - k)));
  return out;
}

// One signal per crossover of the fast EMA through the slow EMA, at that candle's close.
export function computeSignals(bars: Bar[]): Signal[] {
  if (bars.length <= SLOW) return [];
  const closes = bars.map((b) => b.close);
  const fast = ema(closes, FAST);
  const slow = ema(closes, SLOW);
  const out: Signal[] = [];
  for (let i = SLOW; i < bars.length; i++) {
    const before = fast[i - 1] - slow[i - 1];
    const now = fast[i] - slow[i];
    if (before <= 0 && now > 0) out.push({ timestamp: bars[i].timestamp, side: 'buy', price: bars[i].close });
    else if (before >= 0 && now < 0) out.push({ timestamp: bars[i].timestamp, side: 'sell', price: bars[i].close });
  }
  return out;
}
