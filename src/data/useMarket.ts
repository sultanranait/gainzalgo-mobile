import { useEffect, useRef, useState } from 'react';
import { applyTick, resample, type Bar, type Timeframe } from './timeframes';
import { describeError, fetchBars, withRetry, type PriceStatus } from './twelvedata';
import { onPrice as listenPrices, onStatus } from './priceFeed';

const VISIBLE_BARS = 500;
const MAX_QUEUED = 5000;
// Redraw the chart and legend at most 5 times a second; ticks in between are folded into the bar.
// Drawing every tick re-renders the screen and messages the WebView, which slow phones feel.
const FLUSH_MS = 200;

type Listener = { onBars: (bars: Bar[]) => void; onBar: (bar: Bar) => void };

// Loads history for the timeframe, then folds live prices into the last bar.
// Bars live in a ref so ticks don't re-render the screen; the chart is fed through the listener.
export function useMarket(tf: Timeframe, listener: Listener) {
  const bars = useRef<Bar[]>([]);
  const [status, setStatus] = useState<PriceStatus>('connecting');
  const [error, setError] = useState<string | null>(null);
  const [last, setLast] = useState<Bar | null>(null);
  const [loading, setLoading] = useState(true);
  const live = useRef(listener);
  live.current = listener;

  useEffect(() => {
    const ctrl = new AbortController();
    let ready = false;
    const queued: Array<[number, number]> = [];
    let pending: Bar | null = null;
    let flushTimer: ReturnType<typeof setTimeout> | undefined;
    setLoading(true);
    setError(null);

    const flush = () => {
      if (!pending) return;
      const bar = pending;
      pending = null;
      setLast(bar);
      live.current.onBar(bar);
    };

    const onPrice = (price: number, ts: number) => {
      if (!ready) {
        queued.push([price, ts]);
        if (queued.length > MAX_QUEUED) queued.shift(); // history still failing; keep the newest ticks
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
    const stopPrices = listenPrices(onPrice);
    const stopStatus = onStatus(setStatus);

    withRetry(() => fetchBars(tf.source, VISIBLE_BARS * tf.factor, { signal: ctrl.signal }), ctrl.signal, (e) =>
      setError(describeError(e)),
    )
      .then((src) => {
        bars.current = resample(src, tf).slice(-VISIBLE_BARS);
        ready = true;
        setError(null);
        setLoading(false);
        live.current.onBars(bars.current);
        setLast(bars.current[bars.current.length - 1] ?? null);
        queued.splice(0).forEach(([p, t]) => onPrice(p, t));
      })
      .catch(() => {}); // only an abort ends the retries, and that means the timeframe changed

    return () => {
      ctrl.abort();
      clearTimeout(flushTimer);
      stopPrices();
      stopStatus();
    };
  }, [tf]);

  return { bars, status, error, last, loading };
}
