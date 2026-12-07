import { useEffect, useRef, useState } from 'react';
import { GAP_RELOAD_MS, applyTick, resample, skipsBars, type Bar, type Timeframe } from './timeframes';
import { describeError, fetchBars, withRetry, type PriceStatus } from './twelvedata';
import { onPrice as listenPrices, onStatus } from './priceFeed';

const VISIBLE_BARS = 500;
const MAX_QUEUED = 5000;
// Redraw the chart and legend at most 5 times a second; ticks in between are folded into the bar.
// Drawing every tick re-renders the screen and messages the WebView, which slow phones feel.
const FLUSH_MS = 200;

type Listener = { onBars: (bars: Bar[]) => void; onBar: (bar: Bar) => void };

// The newest bar, outside React state: a tick re-renders only what subscribes (the legend),
// not the whole screen with its open sheets.
export type Latest = { get: () => Bar | null; subscribe: (l: () => void) => () => void };

function createLatest() {
  let bar: Bar | null = null;
  const listeners = new Set<() => void>();
  return {
    get: () => bar,
    set: (b: Bar | null) => {
      bar = b;
      listeners.forEach((l) => l());
    },
    subscribe: (l: () => void) => {
      listeners.add(l);
      return () => void listeners.delete(l);
    },
  };
}

// Loads history for the timeframe, then folds live prices into the last bar.
// Bars live in a ref so ticks don't re-render the screen; the chart is fed through the listener.
export function useMarket(symbol: string, tf: Timeframe, listener: Listener) {
  const bars = useRef<Bar[]>([]);
  const [status, setStatus] = useState<PriceStatus>('connecting');
  const [error, setError] = useState<string | null>(null);
  const [latest] = useState(createLatest);
  const [loading, setLoading] = useState(true);
  const live = useRef(listener);
  live.current = listener;

  useEffect(() => {
    const ctrl = new AbortController();
    let ready = false;
    const queued: Array<[number, number]> = [];
    let pending: Bar | null = null;
    let flushTimer: ReturnType<typeof setTimeout> | undefined;
    let loadedAt = 0;
    setLoading(true);
    setError(null);
    latest.set(null); // the legend shows nothing rather than the previous pair or timeframe

    const flush = () => {
      if (!pending) return;
      const bar = pending;
      pending = null;
      latest.set(bar);
      live.current.onBar(bar);
    };

    const onPrice = (price: number, ts: number) => {
      if (!ready) {
        queued.push([price, ts]);
        if (queued.length > MAX_QUEUED) queued.shift(); // history still failing; keep the newest ticks
        return;
      }
      // Ticks stopped long enough to miss whole bars (phone asleep, connection lost): reload history
      // instead of joining the bars on either side of the hole.
      if (skipsBars(bars.current[bars.current.length - 1], ts, tf) && Date.now() - loadedAt > GAP_RELOAD_MS) {
        ready = false;
        pending = null;
        queued.push([price, ts]);
        load();
        return;
      }
      const bar = applyTick(bars.current, price, ts, tf);
      if (!bar) return;
      if (pending && pending.timestamp !== bar.timestamp) flush(); // a new candle: finish drawing the last one
      pending = bar;
      flushTimer ??= setTimeout(() => {
        flushTimer = undefined;
        flush();
      }, FLUSH_MS);
    };
    const stopPrices = listenPrices(symbol, onPrice);
    const stopStatus = onStatus(setStatus);

    function load() {
      withRetry(() => fetchBars(symbol, tf.source, VISIBLE_BARS * tf.factor, { signal: ctrl.signal }), ctrl.signal, (e) =>
        setError(describeError(e)),
      )
        .then((src) => {
          bars.current = resample(src, tf).slice(-VISIBLE_BARS);
          loadedAt = Date.now();
          ready = true;
          setError(null);
          setLoading(false);
          live.current.onBars(bars.current);
          latest.set(bars.current[bars.current.length - 1] ?? null);
          queued.splice(0).forEach(([p, t]) => onPrice(p, t));
        })
        .catch(() => {}); // only an abort ends the retries, and that means the timeframe changed
    }
    load();

    return () => {
      ctrl.abort();
      clearTimeout(flushTimer);
      stopPrices();
      stopStatus();
    };
  }, [symbol, tf]);

  return { bars, status, error, latest: latest as Latest, loading };
}
