import { useCallback, useEffect, useRef, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { GAP_RELOAD_MS, applyTick, resample, skipsBars, tfById, type Bar } from '../data/timeframes';
import { fetchBars, withRetry } from '../data/twelvedata';
import { onPrice } from '../data/priceFeed';
import { signalOnClose, type Signal } from './signals';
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
    const loadedAt = new Map<string, number>();
    const seen = new Set<string>();
    const ctrl = new AbortController();

    const load = (id: string) => {
      const tf = tfById(id);
      withRetry(() => fetchBars(tf.source, HISTORY * tf.factor, { signal: ctrl.signal }), ctrl.signal)
        .then((src) => {
          series.set(id, resample(src, tf).slice(-HISTORY));
          loadedAt.set(id, Date.now());
        })
        .catch(() => {}); // aborted: the watched timeframes changed
    };
    timeframes.split(',').forEach(load);

    const stop = onPrice((price, ts) => {
      series.forEach((bars, id) => {
        // Missed whole bars (phone asleep, connection lost): a signal computed across the hole would be
        // false, so reload this timeframe and check again once it is back.
        if (skipsBars(bars[bars.length - 1], ts, tfById(id)) && Date.now() - (loadedAt.get(id) ?? 0) > GAP_RELOAD_MS) {
          series.delete(id);
          load(id);
          return;
        }
        const before = bars[bars.length - 1]?.timestamp;
        const changed = applyTick(bars, price, ts, tfById(id));
        if (!changed || changed.timestamp === before) return;
        // A new bar opened, so the one before it just closed: check it for a signal.
        const last = signalOnClose(bars.slice(0, -1));
        if (!last) return;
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
