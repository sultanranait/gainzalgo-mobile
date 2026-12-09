import { useCallback, useEffect, useRef, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { GAP_RELOAD_MS, applyTick, resample, skipsBars, tfById, type Bar } from '../data/timeframes';
import { fetchBars, withRetry } from '../data/twelvedata';
import { onPrice } from '../data/priceFeed';
import { signalOnClose, type Signal } from './signals';
import { deliver } from './deliver';
import { EMPTY_STATE, hasDestination, sideMatches, type AlertRule, type AlertState } from './types';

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
      .then((raw) => {
        if (!raw) return;
        const saved = JSON.parse(raw);
        // Saves from 1.0.0 have no email destination or Email switch yet.
        setState({
          rules: (saved.rules ?? []).map((r: AlertRule) => ({ ...r, emailEnabled: r.emailEnabled ?? false })),
          destinations: { ...EMPTY_STATE.destinations, ...saved.destinations },
        });
      })
      .catch(() => {})
      .finally(() => setLoaded(true));
  }, []);

  const save = useCallback(async (next: AlertState) => {
    setState(next);
    await AsyncStorage.setItem(KEY, JSON.stringify(next));
  }, []);

  // One bar series per watched instrument and timeframe ("BTC/USD|15"), kept current from the shared price feed.
  // A rule with nowhere to send is not watched.
  const watched = [
    ...new Set(state.rules.filter((r) => hasDestination(r, state.destinations)).map((r) => `${r.instrument}|${r.timeframe}`)),
  ]
    .sort()
    .join(',');
  useEffect(() => {
    if (!watched) return;
    const series = new Map<string, Bar[]>();
    const loadedAt = new Map<string, number>();
    const seen = new Set<string>();
    const ctrl = new AbortController();
    const keys = watched.split(',');

    const load = (key: string) => {
      const [symbol, id] = key.split('|');
      const tf = tfById(id);
      withRetry(() => fetchBars(symbol, tf.source, HISTORY * tf.factor, { signal: ctrl.signal }), ctrl.signal)
        .then((src) => {
          series.set(key, resample(src, tf).slice(-HISTORY));
          loadedAt.set(key, Date.now());
        })
        .catch(() => {}); // aborted: the watched pairs or timeframes changed
    };
    keys.forEach(load);

    const onTick = (symbol: string) => (price: number, ts: number) => {
      series.forEach((bars, key) => {
        const [s, id] = key.split('|');
        if (s !== symbol) return;
        // Missed whole bars (phone asleep, connection lost, market closed): a signal computed across the
        // hole would be false, so reload this series and check again once it is back.
        if (skipsBars(bars[bars.length - 1], ts, tfById(id)) && Date.now() - (loadedAt.get(key) ?? 0) > GAP_RELOAD_MS) {
          series.delete(key);
          load(key);
          return;
        }
        const before = bars[bars.length - 1]?.timestamp;
        const changed = applyTick(bars, price, ts, tfById(id));
        if (!changed || changed.timestamp === before) return;
        // A new bar opened, so the one before it just closed: check it for a signal.
        const last = signalOnClose(bars.slice(0, -1));
        if (!last) return;
        const { rules, destinations } = stateRef.current;
        rules
          .filter((r) => r.instrument === symbol && r.timeframe === id && sideMatches(r.side, last.side) && hasDestination(r, destinations))
          .forEach((rule) => {
            const firedKey = `${rule.id}:${last.timestamp}`;
            if (seen.has(firedKey)) return;
            seen.add(firedKey);
            deliver(rule, last, destinations).then((errors) =>
              firedRef.current({ rule, signal: last, errors }),
            );
          });
      });
    };
    const stops = [...new Set(keys.map((k) => k.split('|')[0]))].map((symbol) => onPrice(symbol, onTick(symbol)));

    return () => {
      ctrl.abort();
      stops.forEach((stop) => stop());
    };
  }, [watched]);

  return { state, loaded, save };
}
