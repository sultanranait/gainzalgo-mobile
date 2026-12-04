import { useEffect, useRef, useState } from 'react';
import { applyTick, resample, type Bar, type Timeframe } from './timeframes';
import { fetchBars, type PriceStatus } from './twelvedata';
import { onPrice as listenPrices, onStatus } from './priceFeed';

const VISIBLE_BARS = 500;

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
    setLoading(true);
    setError(null);

    const onPrice = (price: number, ts: number) => {
      if (!ready) return void queued.push([price, ts]);
      const bar = applyTick(bars.current, price, ts, tf);
      if (!bar) return;
      setLast(bar);
      live.current.onBar(bar);
    };
    const stopPrices = listenPrices(onPrice);
    const stopStatus = onStatus(setStatus);

    fetchBars(tf.source, VISIBLE_BARS * tf.factor, { signal: ctrl.signal })
      .then((src) => {
        bars.current = resample(src, tf).slice(-VISIBLE_BARS);
        ready = true;
        live.current.onBars(bars.current);
        setLast(bars.current[bars.current.length - 1] ?? null);
        queued.splice(0).forEach(([p, t]) => onPrice(p, t));
      })
      .catch((e) => {
        if (e.name !== 'AbortError') setError(String(e.message ?? e));
      })
      .finally(() => setLoading(false));

    return () => {
      ctrl.abort();
      stopPrices();
      stopStatus();
    };
  }, [tf]);

  return { bars, status, error, last, loading };
}
