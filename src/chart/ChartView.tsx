import { forwardRef, useImperativeHandle, useRef } from 'react';
import { StyleSheet } from 'react-native';
import { WebView, type WebViewMessageEvent } from 'react-native-webview';
import html from './chartHtml.generated';
import type { Bar, Timeframe } from '../data/timeframes';
import { periodMs } from '../data/timeframes';
import { PRICE_PRECISION, SYMBOL } from '../data/twelvedata';
import { colors } from '../theme';

// The package types default P to undefined, which collapses props to never under TS 6.
const Web = WebView<object>;

export type ChartHandle = {
  setBars: (bars: Bar[], opts?: { tf?: Timeframe; keepRange?: boolean }) => void;
  updateBar: (bar: Bar) => void;
  setSelecting: (on: boolean) => void;
  setCountdown: (on: boolean) => void;
  setSignals: (list: { timestamp: number; side: 'buy' | 'sell'; tp: number; sl: number }[]) => void;
};

type Props = {
  timeframe: Timeframe;
  onReady: () => void;
  onCrosshair: (bar: Bar | null) => void;
  onPick: (index: number) => void;
};

export const ChartView = forwardRef<ChartHandle, Props>(function ChartView(
  { timeframe, onReady, onCrosshair, onPick },
  ref,
) {
  const web = useRef<WebView<object>>(null);
  const send = (msg: object) => web.current?.injectJavaScript(`window.__cmd(${JSON.stringify(msg)});true;`);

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
    setCountdown: (on) => send({ t: 'countdown', on }),
    setSignals: (list) => send({ t: 'signals', list }),
  }));

  const onMessage = (e: WebViewMessageEvent) => {
    const m = JSON.parse(e.nativeEvent.data);
    if (m.t === 'loaded') {
      send({
        t: 'init',
        ticker: SYMBOL,
        pricePrecision: PRICE_PRECISION,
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
      ref={web}
      source={{ html }}
      originWhitelist={['*']}
      onMessage={onMessage}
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
