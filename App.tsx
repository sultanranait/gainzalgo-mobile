import { useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { useFonts, Inter_400Regular, Inter_500Medium, Inter_600SemiBold, Inter_700Bold } from '@expo-google-fonts/inter';
import { ChartView, type ChartHandle } from './src/chart/ChartView';
import { DEFAULT_TIMEFRAME, tfById, type Bar } from './src/data/timeframes';
import { hasApiKey } from './src/data/twelvedata';
import { useMarket } from './src/data/useMarket';
import { useReplay } from './src/replay/useReplay';
import { ChartOptionsSheet } from './src/ui/ChartOptionsSheet';
import { Header } from './src/ui/Header';
import { Legend } from './src/ui/Legend';
import { ReplayBar } from './src/ui/ReplayBar';
import { ReplayToast } from './src/ui/ReplayToast';
import { colors, font } from './src/theme';

export default function App() {
  const [fontsLoaded] = useFonts({ Inter_400Regular, Inter_500Medium, Inter_600SemiBold, Inter_700Bold });
  return (
    <SafeAreaProvider>
      <StatusBar style="light" />
      {fontsLoaded ? <ChartScreen /> : <View style={s.root} />}
    </SafeAreaProvider>
  );
}

function ChartScreen() {
  const [tfId, setTfId] = useState(DEFAULT_TIMEFRAME);
  const tf = tfById(tfId);
  const chart = useRef<ChartHandle>(null);
  const chartReady = useRef(false);
  const [cross, setCross] = useState<Bar | null>(null);
  const [optionsOpen, setOptionsOpen] = useState(false);

  const replayRef = useRef<ReturnType<typeof useReplay> | null>(null);
  const live = () => replayRef.current?.mode === 'idle';
  const market = useMarket(tf, {
    onBars: (b) => chartReady.current && live() && chart.current?.setBars(b, { tf }),
    onBar: (b) => live() && chart.current?.updateBar(b),
  });
  const replay = useReplay(chart, market.bars, tf);
  replayRef.current = replay;

  const changeTimeframe = (id: string) => {
    if (id === tfId) return;
    if (replay.mode !== 'idle') replay.exit();
    setCross(null);
    setTfId(id);
  };

  // Legend follows the crosshair; otherwise the newest bar (or the replay cursor bar).
  const legendBar = cross ?? (replay.mode === 'idle' ? market.last : replay.bar ?? market.last);

  return (
    <SafeAreaView style={s.root} edges={['top']}>
      <Header
        tf={tf}
        onTimeframe={changeTimeframe}
        onMoreTimeframes={() => setOptionsOpen(true)}
        onOptions={() => setOptionsOpen(true)}
      />
      <View style={s.chartCol}>
        <Legend tf={tf} bar={legendBar} />
        <View style={s.chartArea}>
          <ChartView
            ref={chart}
            timeframe={tf}
            onReady={() => {
              chartReady.current = true;
              if (market.bars.current.length) chart.current?.setBars(market.bars.current, { tf });
            }}
            onCrosshair={setCross}
            onPick={replay.pick}
          />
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
        tf={tf}
        onTimeframe={changeTimeframe}
        onAddAlert={() => setOptionsOpen(false)}
        onReplay={() => {
          setOptionsOpen(false);
          replay.begin();
        }}
      />
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.surface1 },
  chartCol: { flex: 1 },
  chartArea: { flex: 1 },
  notice: { position: 'absolute', top: 12, left: 12, right: 72, alignItems: 'flex-start' },
  noticeText: { color: colors.down, fontFamily: font.medium, fontSize: 12 },
});
