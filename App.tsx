import { useRef, useState } from 'react';
import { StatusBar, StyleSheet, Text, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { ChartView, type ChartHandle } from './src/chart/ChartView';
import { DEFAULT_TIMEFRAME, tfById, type Bar } from './src/data/timeframes';
import { DEFAULT_SYMBOL, formatPrice } from './src/data/instruments';
import { hasApiKey } from './src/data/twelvedata';
import { useMarket } from './src/data/useMarket';
import { useReplay } from './src/replay/useReplay';
import { ChartOptionsSheet } from './src/ui/ChartOptionsSheet';
import { Header } from './src/ui/Header';
import { Legend } from './src/ui/Legend';
import { REPLAY_BAR_HEIGHT, ReplayBar } from './src/ui/ReplayBar';
import { ReplayToast } from './src/ui/ReplayToast';
import { AlertSheet } from './src/ui/AlertSheet';
import { InstrumentSheet } from './src/ui/InstrumentSheet';
import { Toast, useToast } from './src/ui/Toast';
import { computeSignals } from './src/alerts/signals';
import { useAlerts } from './src/alerts/useAlerts';
import { colors, font } from './src/theme';

export default function App() {
  return (
    <SafeAreaProvider>
      <StatusBar barStyle="light-content" />
      <ChartScreen />
    </SafeAreaProvider>
  );
}

function ChartScreen() {
  const [symbol, setSymbol] = useState(DEFAULT_SYMBOL);
  const [tfId, setTfId] = useState(DEFAULT_TIMEFRAME);
  const tf = tfById(tfId);
  const chart = useRef<ChartHandle>(null);
  const chartReady = useRef(false);
  const [cross, setCross] = useState<Bar | null>(null);
  const [optionsOpen, setOptionsOpen] = useState(false);
  const [alertsOpen, setAlertsOpen] = useState(false);
  const [instrumentOpen, setInstrumentOpen] = useState(false);
  const afterOptions = useRef<(() => void) | null>(null);
  const toast = useToast();
  const alerts = useAlerts(({ rule, signal, errors }) =>
    toast.show(
      errors.length
        ? `Alert ${signal.side.toUpperCase()} ${rule.instrument} sent with errors: ${errors.join('; ')}`
        : `Alert: ${signal.side.toUpperCase()} ${rule.instrument} ${tfById(rule.timeframe).label} at ${formatPrice(rule.instrument, signal.price)}`,
    ),
  );
  const lastBarTs = useRef(0);
  // Signals are drawn for closed candles only, the same ones the alert engine evaluates.
  const pushSignals = (bars: Bar[]) => chart.current?.setSignals(computeSignals(bars.slice(0, -1)));

  const replayRef = useRef<ReturnType<typeof useReplay> | null>(null);
  const live = () => replayRef.current?.isLive() ?? true;
  const market = useMarket(symbol, tf, {
    onBars: (b) => {
      lastBarTs.current = b[b.length - 1]?.timestamp ?? 0;
      if (!chartReady.current) return;
      if (live()) chart.current?.setBars(b, { tf });
      pushSignals(b);
    },
    onBar: (b) => {
      if (live()) chart.current?.updateBar(b);
      if (b.timestamp !== lastBarTs.current) {
        lastBarTs.current = b.timestamp;
        pushSignals(market.bars.current);
      }
    },
  });
  const replay = useReplay(chart, market.bars, tf, symbol);
  replayRef.current = replay;

  const changeTimeframe = (id: string) => {
    if (id === tfId) return;
    if (replay.mode !== 'idle') replay.exit();
    setCross(null);
    setTfId(id);
  };

  const changeInstrument = (next: string) => {
    if (next === symbol) return;
    if (replay.mode !== 'idle') replay.exit();
    setCross(null);
    setSymbol(next);
  };

  // Legend follows the crosshair, else the replay cursor bar; with neither it shows the live bar itself.
  const legendBar = cross ?? (replay.mode === 'idle' ? null : replay.bar);
  // While the replay bar shows, the chart ends above it so the logo and time axis stay visible.
  const replayBarShown = replay.mode === 'active' && !replay.barHidden;

  return (
    <View style={s.root}>
      <SafeAreaView style={s.root} edges={['top', 'bottom']}>
        <Header
          symbol={symbol}
          onInstrument={() => setInstrumentOpen(true)}
          tf={tf}
          onTimeframe={changeTimeframe}
          onMoreTimeframes={() => setOptionsOpen(true)}
          onOptions={() => setOptionsOpen(true)}
        />
        <View style={s.chartCol}>
          <Legend symbol={symbol} tf={tf} bar={legendBar} latest={market.latest} />
          <View style={[s.chartArea, replayBarShown && { marginBottom: REPLAY_BAR_HEIGHT }]}>
            <ChartView
              ref={chart}
              symbol={symbol}
              timeframe={tf}
              onReady={() => {
                chartReady.current = true;
                if (market.bars.current.length) {
                  chart.current?.setBars(market.bars.current, { tf });
                  pushSignals(market.bars.current);
                }
              }}
              onCrosshair={setCross}
              onPick={replay.pick}
            />
            {market.loading ? (
              <View style={s.loading} pointerEvents="none" accessibilityRole="progressbar" accessibilityLabel="Loading bars">
                <View style={s.dot} />
                <Text style={s.loadingText}>Loading bars</Text>
              </View>
            ) : null}
            {market.error || !hasApiKey() ? (
              <View style={s.notice} pointerEvents="none">
                <Text style={s.noticeText}>{hasApiKey() ? market.error : 'Add your Twelve Data key to .env (see README)'}</Text>
              </View>
            ) : null}
          </View>
          {replay.mode === 'selecting' ? <ReplayToast onCancel={replay.cancelSelect} /> : null}
          <ReplayBar replay={replay} tf={tf} />
        </View>
        <ChartOptionsSheet
          open={optionsOpen}
          onClose={() => setOptionsOpen(false)}
          onClosed={() => {
            afterOptions.current?.();
            afterOptions.current = null;
          }}
          tf={tf}
          onTimeframe={changeTimeframe}
          onAddAlert={() => {
            // iOS can't present a modal while another is still dismissing; open once options is gone.
            afterOptions.current = () => setAlertsOpen(true);
            setOptionsOpen(false);
          }}
          onReplay={() => {
            setOptionsOpen(false);
            replay.begin();
          }}
        />
        <AlertSheet
          open={alertsOpen}
          onClose={() => setAlertsOpen(false)}
          tf={tf}
          state={alerts.state}
          save={alerts.save}
          toast={toast.show}
          latest={market.latest}
          toastMsg={toast.msg}
          symbol={symbol}
        />
        <InstrumentSheet
          open={instrumentOpen}
          onClose={() => setInstrumentOpen(false)}
          symbol={symbol}
          onSelect={changeInstrument}
        />
      </SafeAreaView>
      {/* Outside the safe-area padding so it sits under the status bar like the sheets' toast. */}
      <Toast msg={toast.msg} />
    </View>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.surface1 },
  chartCol: { flex: 1 },
  chartArea: { flex: 1 },
  notice: { position: 'absolute', top: 12, left: 12, right: 72, alignItems: 'flex-start' },
  noticeText: { color: colors.down, fontFamily: font.medium, fontSize: 12 },
  loading: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
    backgroundColor: colors.surface1,
  },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.accentDim },
  loadingText: { color: colors.muted2, fontFamily: font.regular, fontSize: 14 },
});
