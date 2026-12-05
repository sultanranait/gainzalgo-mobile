export type Bar = {
  timestamp: number; // ms, candle open time (UTC)
  open: number;
  high: number;
  low: number;
  close: number;
  volume?: number;
};

export type Timeframe = {
  id: string;
  label: string;
  group: 'MINUTES' | 'HOURS' | 'DAYS' | 'WEEKS' | 'MONTHS';
  period: { type: 'minute' | 'hour' | 'day' | 'week' | 'month'; span: number };
  // Twelve Data interval to fetch, and how many of those make one bar here.
  source: string;
  factor: number;
};

const MIN = 60_000;

export const TIMEFRAMES: Timeframe[] = [
  { id: '1', label: '1m', group: 'MINUTES', period: { type: 'minute', span: 1 }, source: '1min', factor: 1 },
  { id: '2', label: '2m', group: 'MINUTES', period: { type: 'minute', span: 2 }, source: '1min', factor: 2 },
  { id: '3', label: '3m', group: 'MINUTES', period: { type: 'minute', span: 3 }, source: '1min', factor: 3 },
  { id: '5', label: '5m', group: 'MINUTES', period: { type: 'minute', span: 5 }, source: '5min', factor: 1 },
  { id: '10', label: '10m', group: 'MINUTES', period: { type: 'minute', span: 10 }, source: '5min', factor: 2 },
  { id: '15', label: '15m', group: 'MINUTES', period: { type: 'minute', span: 15 }, source: '15min', factor: 1 },
  { id: '30', label: '30m', group: 'MINUTES', period: { type: 'minute', span: 30 }, source: '30min', factor: 1 },
  { id: '45', label: '45m', group: 'MINUTES', period: { type: 'minute', span: 45 }, source: '45min', factor: 1 },
  { id: '60', label: '1h', group: 'HOURS', period: { type: 'hour', span: 1 }, source: '1h', factor: 1 },
  { id: '120', label: '2h', group: 'HOURS', period: { type: 'hour', span: 2 }, source: '2h', factor: 1 },
  { id: '180', label: '3h', group: 'HOURS', period: { type: 'hour', span: 3 }, source: '1h', factor: 3 },
  { id: '240', label: '4h', group: 'HOURS', period: { type: 'hour', span: 4 }, source: '4h', factor: 1 },
  { id: '1D', label: '1D', group: 'DAYS', period: { type: 'day', span: 1 }, source: '1day', factor: 1 },
  { id: '1W', label: '1W', group: 'WEEKS', period: { type: 'week', span: 1 }, source: '1week', factor: 1 },
  { id: '1M', label: '1M', group: 'MONTHS', period: { type: 'month', span: 1 }, source: '1month', factor: 1 },
  { id: '3M', label: '3M', group: 'MONTHS', period: { type: 'month', span: 3 }, source: '1month', factor: 3 },
  { id: '6M', label: '6M', group: 'MONTHS', period: { type: 'month', span: 6 }, source: '1month', factor: 6 },
  { id: '12M', label: '12M', group: 'MONTHS', period: { type: 'month', span: 12 }, source: '1month', factor: 12 },
];

export const DEFAULT_TIMEFRAME = '15';
export const QUICK_TIMEFRAMES = ['1', '15'];

export const tfById = (id: string) => TIMEFRAMES.find((t) => t.id === id) ?? TIMEFRAMES[5];

// Fixed length of one bar, for intraday/daily/weekly frames. Months vary, see barStart.
export function periodMs(tf: Timeframe): number {
  const { type, span } = tf.period;
  if (type === 'minute') return span * MIN;
  if (type === 'hour') return span * 60 * MIN;
  if (type === 'day') return span * 1440 * MIN;
  if (type === 'week') return span * 7 * 1440 * MIN;
  return span * 30 * 1440 * MIN; // rough; only used for the countdown on monthly frames
}

// Open time of the bar that contains ts (UTC).
export function barStart(ts: number, tf: Timeframe): number {
  const { type, span } = tf.period;
  if (type === 'month') {
    const d = new Date(ts);
    const m = d.getUTCFullYear() * 12 + d.getUTCMonth();
    const start = m - (m % span);
    return Date.UTC(Math.floor(start / 12), start % 12, 1);
  }
  if (type === 'week') {
    // Weeks open on Monday 00:00 UTC (Twelve Data convention). 1970-01-05 was a Monday.
    const mondayEpoch = 4 * 1440 * MIN;
    const w = periodMs(tf);
    return Math.floor((ts - mondayEpoch) / w) * w + mondayEpoch;
  }
  const p = periodMs(tf);
  return Math.floor(ts / p) * p;
}

// Merge source bars (sorted, ascending) into bars of this timeframe.
export function resample(src: Bar[], tf: Timeframe): Bar[] {
  if (tf.factor === 1) return src;
  const out: Bar[] = [];
  for (const b of src) {
    const t = barStart(b.timestamp, tf);
    const last = out[out.length - 1];
    if (last && last.timestamp === t) {
      last.high = Math.max(last.high, b.high);
      last.low = Math.min(last.low, b.low);
      last.close = b.close;
    } else {
      out.push({ timestamp: t, open: b.open, high: b.high, low: b.low, close: b.close });
    }
  }
  return out;
}

// True when a tick lands at least one whole bar after the last one: ticks stopped (phone asleep,
// connection lost) and the bars in between are missing. 1.5 periods also covers uneven months.
export function skipsBars(last: Bar | undefined, ts: number, tf: Timeframe): boolean {
  return !!last && barStart(ts, tf) - last.timestamp > 1.5 * periodMs(tf);
}

// After reloading for a gap, wait this long before reloading again, so a history that lags a bar
// behind the live feed can't cause a reload loop.
export const GAP_RELOAD_MS = 60_000;

// Fold one trade/price tick into the bar list. Returns the bar that changed (new or updated).
export function applyTick(bars: Bar[], price: number, ts: number, tf: Timeframe): Bar | null {
  const last = bars[bars.length - 1];
  const t = barStart(ts, tf);
  if (last && t < last.timestamp) return null; // late tick for a closed bar
  if (last && t === last.timestamp) {
    const next = { ...last, high: Math.max(last.high, price), low: Math.min(last.low, price), close: price };
    bars[bars.length - 1] = next;
    return next;
  }
  const bar = { timestamp: t, open: price, high: price, low: price, close: price };
  bars.push(bar);
  return bar;
}
