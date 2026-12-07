import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';
import { StyleSheet } from 'react-native';
import { WebView, type WebViewMessageEvent } from 'react-native-webview';
import html from './chartHtml.generated';
import type { Bar, Timeframe } from '../data/timeframes';
import { periodMs } from '../data/timeframes';
import { instrumentFor } from '../data/instruments';
import { colors } from '../theme';

// The package types default P to undefined, which collapses props to never under TS 6.
const Web = WebView<object>;

// One object for the life of the app: Android reloads the page whenever the source prop is a new
// object, which would wipe the chart on every re-render (live ticks re-render the screen).
const SOURCE = { html };
const ORIGINS = ['*'];

export type ChartHandle = {
  setBars: (bars: Bar[], opts?: { tf?: Timeframe; keepRange?: boolean }) => void;
  updateBar: (bar: Bar) => void;
  setSelecting: (on: boolean) => void;
  setReplay: (on: boolean) => void;
  setSignals: (list: { timestamp: number; side: 'buy' | 'sell'; tp: number; sl: number }[]) => void;
};

type Props = {
  symbol: string;
  timeframe: Timeframe;
  onReady: () => void;
  onCrosshair: (bar: Bar | null) => void;
  onPick: (index: number) => void;
};

export const ChartView = forwardRef<ChartHandle, Props>(function ChartView(
  { symbol, timeframe, onReady, onCrosshair, onPick },
  ref,
) {
  const web = useRef<WebView<object>>(null);
  const [instance, setInstance] = useState(0); // bumped to remount after Android's renderer dies
  const send = (msg: object) => web.current?.injectJavaScript(`window.__cmd(${JSON.stringify(msg)});true;`);
  const inited = useRef(false);

  // Another instrument: its ticker and price decimals (the bars follow from the market feed).
  useEffect(() => {
    if (inited.current) send({ t: 'symbol', ticker: symbol, pricePrecision: instrumentFor(symbol).precision });
  }, [symbol]);

  useImperativeHandle(ref, () => ({
    setBars: (bars, opts = {}) =>
      send({
        t: 'data',
        bars,
        keep: !!opts.keepRange,
        ...(opts.tf ? { period: opts.tf.period, periodMs: periodMs(opts.tf) } : {}),
      }),
    updateBar: (bar) => send({ t: 'bar', bar }),
    setSelecting: (on) => send({ t: 'selecting', on }),
    setReplay: (on) => send({ t: 'replay', on }),
    setSignals: (list) => send({ t: 'signals', list }),
  }));

  const onMessage = (e: WebViewMessageEvent) => {
    const m = JSON.parse(e.nativeEvent.data);
    if (m.t === 'loaded') {
      inited.current = true;
      send({
        t: 'init',
        ticker: symbol,
        pricePrecision: instrumentFor(symbol).precision,
        period: timeframe.period,
        periodMs: periodMs(timeframe),
      });
    } else if (m.t === 'ready') onReady();
    else if (m.t === 'cross') onCrosshair(m.bar);
    else if (m.t === 'pick') onPick(m.index);
    else if (m.t === 'error') console.warn('[chart]', m.message);
  };

  return (
    <Web
      key={instance}
      ref={web}
      source={SOURCE}
      originWhitelist={ORIGINS}
      onMessage={onMessage}
      // If the OS kills the page (memory pressure, long time in background), load it again;
      // the ready handshake then re-sends the bars.
      onContentProcessDidTerminate={() => web.current?.reload()}
      onRenderProcessGone={() => setInstance((n) => n + 1)}
      style={styles.web}
      containerStyle={styles.web}
      scrollEnabled={false}
      bounces={false}
      overScrollMode="never"
      javaScriptEnabled
      setSupportMultipleWindows={false}
      showsHorizontalScrollIndicator={false}
      showsVerticalScrollIndicator={false}
    />
  );
});

const styles = StyleSheet.create({
  web: { flex: 1, backgroundColor: colors.surface1 },
});
