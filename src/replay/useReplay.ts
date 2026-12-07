import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';
import type { ChartHandle } from '../chart/ChartView';
import { periodMs, resample, tfById, type Bar, type Timeframe } from '../data/timeframes';
import { fetchBars } from '../data/twelvedata';
import {
  DEFAULT_GRANULARITY,
  DEFAULT_SPEED,
  barIntervalMs,
  frameAt,
  intervalOptions,
  isCosmetic,
  planFormation,
  type Granularity,
} from './formation';
import { TIMEFRAMES } from '../data/timeframes';

export type ReplayMode = 'idle' | 'selecting' | 'active';

type SubCache = { symbol: string; granularity: Granularity; from: number; to: number; bars: Promise<Bar[]> };

export function useReplay(chart: RefObject<ChartHandle | null>, liveBars: RefObject<Bar[]>, tf: Timeframe, symbol: string) {
  const [mode, setModeState] = useState<ReplayMode>('idle');
  const [playing, setPlaying] = useState(false);
  const [cursor, setCursor] = useState(0);
  const [total, setTotal] = useState(0);
  const [speed, setSpeed] = useState(DEFAULT_SPEED);
  const [granularity, setGranularity] = useState<Granularity>(DEFAULT_GRANULARITY);
  const [fallback, setFallback] = useState(false);
  const [barHidden, setBarHidden] = useState(false);
  const [shown, setShown] = useState<Bar | null>(null); // last bar as drawn, mid-formation included

  const modeRef = useRef<ReplayMode>('idle');
  const timeline = useRef<Bar[]>([]);
  const pos = useRef(0);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  // finish = snap the bar to its final OHLC; cancel = stop without touching the chart (bar is going away).
  const formation = useRef<{ finish: () => void; cancel: () => void } | null>(null);
  const speedRef = useRef(speed);
  const granRef = useRef(granularity);
  // revealNext is created once, so it reads the current pair and timeframe through refs.
  const symbolRef = useRef(symbol);
  const tfRef = useRef(tf);
  const subCache = useRef<SubCache | null>(null);
  speedRef.current = speed;
  granRef.current = granularity;
  symbolRef.current = symbol;
  tfRef.current = tf;

  const setMode = (m: ReplayMode) => {
    modeRef.current = m;
    setModeState(m);
  };

  // A granularity finer than the new timeframe no longer makes sense; fall back to Tick.
  useEffect(() => {
    if (!intervalOptions(tf, TIMEFRAMES).some((o) => o.value === granRef.current)) setGranularity(DEFAULT_GRANULARITY);
  }, [tf]);

  const stopTimer = useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    setPlaying(false);
  }, []);

  const draw = (b: Bar) => {
    chart.current?.updateBar(b);
    setShown(b);
  };

  const finishFormation = () => formation.current?.finish();
  const cancelFormation = () => formation.current?.cancel();

  // Lower-timeframe bars inside `bar`. One request covers the next 5000 source bars from the
  // cursor (the API maximum). Bars revealed while it is in flight share it, so playback makes
  // one request rather than one per bar (the free plan allows 8 a minute).
  const subBarsFor = async (bar: Bar, next: Bar | undefined, g: Granularity): Promise<Bar[] | null> => {
    const symbol = symbolRef.current;
    const end = next?.timestamp ?? bar.timestamp + periodMs(tfRef.current);
    let c = subCache.current;
    if (!c || c.symbol !== symbol || c.granularity !== g || bar.timestamp < c.from || end > c.to) {
      const subTf = tfById(g);
      const unitMs = periodMs(subTf) / subTf.factor;
      const to = Math.min(Date.now(), bar.timestamp + 4999 * unitMs);
      const bars = fetchBars(symbol, subTf.source, 5000, { startMs: bar.timestamp, endMs: to }).then((src) => resample(src, subTf));
      const entry: SubCache = { symbol, granularity: g, from: bar.timestamp, to, bars };
      subCache.current = c = entry;
      bars.catch(() => {
        if (subCache.current === entry) subCache.current = null; // let a later bar try again
      });
    }
    return (await c.bars).filter((s) => s.timestamp >= bar.timestamp && s.timestamp < end);
  };

  const animate = (bar: Bar, sub: Bar[] | null, g: Granularity) => {
    const plan = planFormation(bar, g, sub);
    setFallback(plan.kind === 'fallback');
    const started = Date.now();
    let shown = 0;
    let raf = 0;
    let done = false;
    const cancel = () => {
      done = true;
      cancelAnimationFrame(raf);
      formation.current = null;
    };
    const finish = () => {
      if (done) return;
      cancel();
      draw(bar);
    };
    const tick = () => {
      if (done) return;
      const i = frameAt(plan, Date.now() - started);
      if (i >= plan.frames.length - 1) return finish();
      if (i !== shown) {
        shown = i;
        draw(plan.frames[i]);
      }
      raf = requestAnimationFrame(tick);
    };
    formation.current = { finish, cancel };
    raf = requestAnimationFrame(tick);
  };

  // Show the next bar, starting flat at its open, then animate how it formed.
  const revealNext = useCallback((): boolean => {
    const tl = timeline.current;
    if (pos.current >= tl.length - 1) return false;
    finishFormation();
    pos.current += 1;
    setCursor(pos.current);
    const bar = tl[pos.current];
    const g = granRef.current;
    draw({ ...bar, high: bar.open, low: bar.open, close: bar.open, volume: 0 });
    if (isCosmetic(g)) {
      animate(bar, null, g);
    } else {
      let cancelled = false;
      const cancel = () => {
        cancelled = true;
        formation.current = null;
      };
      formation.current = { cancel, finish: () => (cancel(), draw(bar)) };
      subBarsFor(bar, tl[pos.current + 1], g)
        .catch(() => null)
        .then((sub) => !cancelled && animate(bar, sub, g));
    }
    return true;
  }, []);

  const play = useCallback(() => {
    if (modeRef.current !== 'active' || timer.current || pos.current >= timeline.current.length - 1) return;
    setPlaying(true);
    const step = () => {
      if (!revealNext() || pos.current >= timeline.current.length - 1) {
        timer.current = null;
        setPlaying(false);
        return;
      }
      timer.current = setTimeout(step, barIntervalMs(speedRef.current));
    };
    timer.current = setTimeout(step, 0);
  }, [revealNext]);

  const begin = useCallback(() => {
    stopTimer();
    setMode('selecting');
    setBarHidden(false);
    chart.current?.setSelecting(true);
  }, [stopTimer]);

  const cancelSelect = useCallback(() => {
    chart.current?.setSelecting(false);
    setMode(timeline.current.length ? 'active' : 'idle');
  }, []);

  const pick = useCallback((index: number) => {
    if (modeRef.current !== 'selecting') return;
    finishFormation();
    // Re-picking inside a running replay keeps its timeline; the chart only shows a prefix of it.
    if (!timeline.current.length) timeline.current = liveBars.current.slice();
    const tl = timeline.current;
    pos.current = Math.min(index, tl.length - 1);
    subCache.current = null;
    setCursor(pos.current);
    setTotal(tl.length);
    setMode('active');
    chart.current?.setSelecting(false);
    chart.current?.setReplay(true);
    chart.current?.setBars(tl.slice(0, pos.current + 1));
    setShown(null);
  }, [liveBars]);

  const stepForward = useCallback(() => {
    if (modeRef.current !== 'active') return;
    if (!revealNext() || pos.current >= timeline.current.length - 1) stopTimer();
  }, [revealNext, stopTimer]);

  const stepBack = useCallback(() => {
    if (modeRef.current !== 'active' || pos.current <= 0) return;
    cancelFormation();
    pos.current -= 1;
    setCursor(pos.current);
    chart.current?.setBars(timeline.current.slice(0, pos.current + 1), { keepRange: true });
    setShown(null);
  }, []);

  const jumpToEnd = useCallback(() => {
    if (modeRef.current !== 'active') return;
    stopTimer();
    cancelFormation();
    pos.current = timeline.current.length - 1;
    setCursor(pos.current);
    chart.current?.setBars(timeline.current.slice());
    setShown(null);
  }, [stopTimer]);

  const exit = useCallback(() => {
    stopTimer();
    cancelFormation();
    timeline.current = [];
    subCache.current = null;
    pos.current = 0;
    setCursor(0);
    setTotal(0);
    setFallback(false);
    setBarHidden(false);
    setShown(null);
    setMode('idle');
    chart.current?.setSelecting(false);
    chart.current?.setReplay(false);
    chart.current?.setBars(liveBars.current.slice());
  }, [stopTimer, liveBars]);

  useEffect(() => () => stopTimer(), [stopTimer]);

  return {
    mode,
    playing,
    cursor,
    total,
    speed,
    granularity,
    fallback,
    barHidden,
    atEnd: cursor >= total - 1,
    // True until a replay timeline exists; while picking the first bar the chart is still live.
    isLive: () => timeline.current.length === 0,
    bar: shown ?? (timeline.current[cursor] as Bar | undefined) ?? null,
    begin,
    cancelSelect,
    pick,
    play,
    pause: stopTimer,
    stepForward,
    stepBack,
    jumpToEnd,
    exit,
    setSpeed,
    setGranularity: (g: Granularity) => {
      subCache.current = null;
      setGranularity(g);
    },
    hideBar: () => setBarHidden(true),
    showBar: () => setBarHidden(false),
  };
}

export type Replay = ReturnType<typeof useReplay>;
