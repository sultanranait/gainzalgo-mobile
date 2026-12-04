import { StyleSheet, Text, View } from 'react-native';
import type { Bar, Timeframe } from '../data/timeframes';
import { PRICE_PRECISION } from '../data/twelvedata';
import { colors, font } from '../theme';

// OHLC status line above the chart: the crosshair bar, or the latest bar.
export function Legend({ tf, bar }: { tf: Timeframe; bar: Bar | null }) {
  const f = (n: number) => n.toFixed(PRICE_PRECISION);
  const change = bar ? bar.close - bar.open : 0;
  const pct = bar && bar.open ? (change / bar.open) * 100 : 0;
  const tone = change >= 0 ? colors.up : colors.down;
  const sign = change >= 0 ? '+' : '';
  return (
    <View style={s.row} accessibilityRole="summary">
      <Text style={s.muted}>{tf.label}</Text>
      {bar ? (
        <>
          <Item k="O" v={f(bar.open)} />
          <Item k="H" v={f(bar.high)} />
          <Item k="L" v={f(bar.low)} />
          <Item k="C" v={f(bar.close)} />
          <Text style={[s.value, { color: tone }]}>
            {sign}
            {f(change)} ({sign}
            {pct.toFixed(2)}%)
          </Text>
        </>
      ) : null}
    </View>
  );
}

function Item({ k, v }: { k: string; v: string }) {
  return (
    <Text style={s.muted}>
      {k} <Text style={s.value}>{v}</Text>
    </Text>
  );
}

const s = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 12, rowGap: 4, paddingHorizontal: 12, paddingVertical: 8 },
  muted: { color: colors.muted, fontFamily: font.regular, fontSize: 11, lineHeight: 16.5, fontVariant: ['tabular-nums'] },
  value: { color: colors.muted2, fontFamily: font.regular, fontSize: 11, lineHeight: 16.5, fontVariant: ['tabular-nums'] },
});
