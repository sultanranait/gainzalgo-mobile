import type { Bar } from '../data/timeframes.ts';

// The site's alerts fire on GainzAlgo indicator signals, which are proprietary. This demo
// uses a transparent stand-in with the same shape: a BUY or SELL on a closed candle, with
// take-profit and stop-loss levels.
export const STRATEGY = { id: 'ema-cross', label: 'EMA 9/21 Cross' };

export type Side = 'buy' | 'sell';
export type Signal = { timestamp: number; side: Side; price: number; tp: number; sl: number };

const FAST = 9;
const SLOW = 21;
const ATR_LEN = 14;
const TP_ATR = 1.5;
const SL_ATR = 1;

function ema(values: number[], period: number): number[] {
  const k = 2 / (period + 1);
  const out: number[] = [];
  values.forEach((v, i) => out.push(i === 0 ? v : v * k + out[i - 1] * (1 - k)));
  return out;
}

// Wilder's average true range.
function atr(bars: Bar[]): number[] {
  const out: number[] = [];
  bars.forEach((b, i) => {
    const prev = bars[i - 1]?.close ?? b.close;
    const tr = Math.max(b.high - b.low, Math.abs(b.high - prev), Math.abs(b.low - prev));
    out.push(i === 0 ? tr : (out[i - 1] * (ATR_LEN - 1) + tr) / ATR_LEN);
  });
  return out;
}

// One signal per crossover of the fast EMA through the slow EMA, at that candle's close.
// TP and SL sit 1.5 and 1 ATR away from the entry.
export function computeSignals(bars: Bar[]): Signal[] {
  if (bars.length <= SLOW) return [];
  const closes = bars.map((b) => b.close);
  const fast = ema(closes, FAST);
  const slow = ema(closes, SLOW);
  const range = atr(bars);
  const out: Signal[] = [];
  for (let i = SLOW; i < bars.length; i++) {
    const before = fast[i - 1] - slow[i - 1];
    const now = fast[i] - slow[i];
    const side: Side | null = before <= 0 && now > 0 ? 'buy' : before >= 0 && now < 0 ? 'sell' : null;
    if (!side) continue;
    const price = bars[i].close;
    const dir = side === 'buy' ? 1 : -1;
    out.push({ timestamp: bars[i].timestamp, side, price, tp: price + dir * TP_ATR * range[i], sl: price - dir * SL_ATR * range[i] });
  }
  return out;
}

// The signal printed by the candle that just closed, if any. `closed` holds closed candles only.
export function signalOnClose(closed: Bar[]): Signal | null {
  const last = computeSignals(closed).at(-1);
  return last && last.timestamp === closed[closed.length - 1]?.timestamp ? last : null;
}
