import { useSyncExternalStore } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import type { Bar, Timeframe } from '../data/timeframes';
import type { Latest } from '../data/useMarket';
import { formatPrice } from '../data/instruments';
import { colors, font } from '../theme';

// Inter 11px tabular digits: one "ch" is ~6.94pt. The site sizes values in ch and right-aligns them.
const CH = 6.94;

// OHLC status line above the chart: the given bar (crosshair or replay), else the latest live bar.
export function Legend({ symbol, tf, bar: shown, latest }: { symbol: string; tf: Timeframe; bar: Bar | null; latest: Latest }) {
  const live = useSyncExternalStore(latest.subscribe, latest.get);
  const bar = shown ?? live;
  const f = (n: number) => formatPrice(symbol, n);
  const change = bar ? bar.close - bar.open : 0;
  const pct = bar && bar.open ? (change / bar.open) * 100 : 0;
  const tone = { color: change >= 0 ? colors.up : colors.down };
  const sign = change >= 0 ? '+' : '';
  return (
    <View style={s.row} accessibilityRole="summary">
      <Text style={s.text}>{tf.label}</Text>
      {bar ? (
        <>
          <Pair k="O" v={f(bar.open)} />
          <Pair k="H" v={f(bar.high)} />
          <Pair k="L" v={f(bar.low)} />
          <Pair k="C" v={f(bar.close)} />
          <View style={s.pair}>
            <Text style={[s.text, s.value, tone]} numberOfLines={1}>
              {sign}
              {f(change)}
            </Text>
            <Text style={[s.text, tone, { width: 8 * CH, textAlign: 'right' }]} numberOfLines={1}>
              ({sign}
              {pct.toFixed(2)}%)
            </Text>
          </View>
        </>
      ) : null}
    </View>
  );
}

function Pair({ k, v }: { k: string; v: string }) {
  return (
    <View style={s.pair}>
      <Text style={s.text}>{k}</Text>
      <Text style={[s.text, s.value]} numberOfLines={1}>
        {v}
      </Text>
    </View>
  );
}

const s = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 12, rowGap: 4, paddingHorizontal: 12, paddingVertical: 8 },
  pair: { flexDirection: 'row', alignItems: 'center', columnGap: 3 },
  text: { color: colors.muted, fontFamily: font.regular, fontSize: 11, lineHeight: 16.5, fontVariant: ['tabular-nums'] },
  value: { width: 9 * CH, textAlign: 'right' },
});
