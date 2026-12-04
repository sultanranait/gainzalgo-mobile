import { useCallback, useEffect, useRef, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { applyTick, resample, tfById, type Bar } from '../data/timeframes';
import { fetchBars } from '../data/twelvedata';
import { onPrice } from '../data/priceFeed';
import { computeSignals, type Signal } from './signals';
import { deliver } from './deliver';
import { EMPTY_STATE, sideMatches, type AlertRule, type AlertState } from './types';

const KEY = 'gainzalgo:alerts:v1';
const HISTORY = 300;

export type Fired = { rule: AlertRule; signal: Signal; errors: string[] };

// Saved alert rules plus the engine that watches each rule's timeframe for new signals.
// Runs while the app is open; see README for why there is no server side.
export function useAlerts(onFired: (f: Fired) => void) {
  const [state, setState] = useState<AlertState>(EMPTY_STATE);
  const [loaded, setLoaded] = useState(false);
  const stateRef = useRef(state);
  stateRef.current = state;
  const firedRef = useRef(onFired);
  firedRef.current = onFired;

  useEffect(() => {
    AsyncStorage.getItem(KEY)
      .then((raw) => raw && setState({ ...EMPTY_STATE, ...JSON.parse(raw) }))
      .catch(() => {})
      .finally(() => setLoaded(true));
  }, []);

  const save = useCallback(async (next: AlertState) => {
    setState(next);
    await AsyncStorage.setItem(KEY, JSON.stringify(next));
  }, []);

  // One bar series per watched timeframe, kept current from the shared price feed.
  const timeframes = [...new Set(state.rules.map((r) => r.timeframe))].sort().join(',');
  useEffect(() => {
    if (!timeframes) return;
    const series = new Map<string, Bar[]>();
    const seen = new Set<string>();
    const ctrl = new AbortController();

    timeframes.split(',').forEach((id) => {
      const tf = tfById(id);
      fetchBars(tf.source, HISTORY * tf.factor, { signal: ctrl.signal })
        .then((src) => series.set(id, resample(src, tf).slice(-HISTORY)))
        .catch(() => {});
    });

    const stop = onPrice((price, ts) => {
      series.forEach((bars, id) => {
        const before = bars[bars.length - 1]?.timestamp;
        const changed = applyTick(bars, price, ts, tfById(id));
        if (!changed || changed.timestamp === before) return;
        // A new bar opened, so the one before it just closed: check it for a signal.
        const closed = bars.slice(0, -1);
        const last = computeSignals(closed).at(-1);
        if (!last || last.timestamp !== closed[closed.length - 1]?.timestamp) return;
        stateRef.current.rules
          .filter((r) => r.timeframe === id && sideMatches(r.side, last.side))
          .forEach((rule) => {
            const key = `${rule.id}:${last.timestamp}`;
            if (seen.has(key)) return;
            seen.add(key);
            deliver(rule, last, stateRef.current.destinations).then((errors) =>
              firedRef.current({ rule, signal: last, errors }),
            );
          });
      });
    });

    return () => {
      ctrl.abort();
      stop();
    };
  }, [timeframes]);

  return { state, loaded, save };
}
