import { Linking, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Defs, LinearGradient, Path, Rect, Stop } from 'react-native-svg';
import { ChevronDown, Ellipsis, House } from 'lucide-react-native';
import { QUICK_TIMEFRAMES, tfById, type Timeframe } from '../data/timeframes';
import { instrumentFor } from '../data/instruments';
import { alpha, colors, font } from '../theme';

type Props = {
  symbol: string;
  onInstrument: () => void;
  tf: Timeframe;
  onTimeframe: (id: string) => void;
  onMoreTimeframes: () => void;
  onOptions: () => void;
};

// Chart toolbar from gainzalgo.com's mobile chart: instrument, timeframe group, Chart options.
export function Header({ symbol, onInstrument, tf, onTimeframe, onMoreTimeframes, onOptions }: Props) {
  const quick = QUICK_TIMEFRAMES.includes(tf.id) ? QUICK_TIMEFRAMES : [...QUICK_TIMEFRAMES, tf.id];
  return (
    <View style={s.bar}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.row}>
        <Pressable
          onPress={() => Linking.openURL('https://gainzalgo.com')}
          accessibilityRole="link"
          accessibilityLabel="Home"
          style={s.home}
        >
          <House size={16} color={colors.muted} />
          <Text style={s.homeText}>Home</Text>
        </Pressable>
        <Pressable
          onPress={onInstrument}
          accessibilityRole="button"
          accessibilityLabel={`Instrument ${symbol}. Change instrument`}
          style={s.instrument}
        >
          <View style={s.logo}>
            <InstrumentLogo symbol={symbol} />
          </View>
          <Text style={s.symbol}>{symbol}</Text>
          <ChevronDown size={16} color={colors.muted} />
        </Pressable>
        <View style={s.divider} />
        <View style={s.tfGroup} accessibilityRole="radiogroup" accessibilityLabel="Timeframe">
          {quick.map((id) => {
            const active = id === tf.id;
            return (
              <Pressable
                key={id}
                onPress={() => onTimeframe(id)}
                accessibilityRole="radio"
                accessibilityState={{ selected: active }}
                style={[s.tfBtn, active && s.tfBtnActive]}
              >
                <Text style={[s.tfText, active && s.tfTextActive]}>{tfById(id).label}</Text>
              </Pressable>
            );
          })}
          <Pressable
            onPress={onMoreTimeframes}
            accessibilityRole="button"
            accessibilityLabel={`Timeframe: ${tf.label}`}
            style={s.tfMore}
          >
            <ChevronDown size={16} color={colors.muted} strokeWidth={2} />
          </Pressable>
        </View>
      </ScrollView>
      {/* Pinned right like the site's sticky group, with the same fade over the scrolling row. */}
      <View style={s.pinned} pointerEvents="box-none">
        <Svg width={48} height={66} style={s.fade} pointerEvents="none">
          <Defs>
            <LinearGradient id="fade" x1="1" y1="0" x2="0" y2="0">
              <Stop offset="0.3" stopColor={colors.surface1} stopOpacity={1} />
              <Stop offset="1" stopColor={colors.surface1} stopOpacity={0} />
            </LinearGradient>
          </Defs>
          <Rect width={48} height={66} fill="url(#fade)" />
        </Svg>
        <View style={s.pinnedInner}>
          <Pressable onPress={onOptions} accessibilityRole="button" accessibilityLabel="Chart options" style={s.options}>
            <Ellipsis size={20} color={colors.slate300} strokeWidth={2} />
          </Pressable>
        </View>
      </View>
    </View>
  );
}

// BTC keeps its mark; the other instruments get a badge in their color.
export function InstrumentLogo({ symbol, size = 20 }: { symbol: string; size?: number }) {
  const i = instrumentFor(symbol);
  if (i.symbol === 'BTC/USD') return <BtcLogo size={size} />;
  return (
    <View style={[s.badge, { width: size, height: size, borderRadius: size / 2, backgroundColor: i.color }]}>
      <Text style={[s.badgeText, { fontSize: size * (i.glyph.length > 1 ? 0.42 : 0.55) }]}>{i.glyph}</Text>
    </View>
  );
}

export function BtcLogo({ size = 20 }: { size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 32 32">
      <Circle cx={16} cy={16} r={16} fill="#F7931A" />
      <Path
        fill="#fff"
        d="M23.19 14.03c.31-2.1-1.29-3.23-3.48-3.99l.71-2.85-1.73-.43-.69 2.77c-.46-.11-.93-.22-1.39-.33l.7-2.79-1.74-.43-.71 2.85c-.38-.09-.75-.17-1.11-.26v-.01l-2.39-.6-.46 1.85s1.29.3 1.26.31c.7.18.83.64.81 1l-.81 3.25c.05.01.11.03.18.06l-.18-.05-1.13 4.55c-.09.21-.3.53-.79.41.02.03-1.26-.31-1.26-.31l-.86 1.99 2.25.56c.42.11.83.21 1.24.32l-.72 2.88 1.73.43.71-2.85c.47.13.93.25 1.38.36l-.71 2.84 1.74.43.72-2.87c2.96.56 5.18.33 6.12-2.34.75-2.15-.04-3.39-1.59-4.2 1.13-.26 1.98-1 2.21-2.54zm-3.97 5.56c-.53 2.15-4.15.99-5.33.7l.95-3.81c1.18.29 4.95.88 4.38 3.11zm.54-5.59c-.49 1.96-3.5.96-4.48.72l.86-3.46c.98.24 4.13.7 3.62 2.74z"
      />
    </Svg>
  );
}

const s = StyleSheet.create({
  bar: { borderBottomWidth: 1, borderBottomColor: colors.border, backgroundColor: colors.surface1 },
  row: { flexDirection: 'row', alignItems: 'center', paddingLeft: 12, paddingRight: 12 + 52 + 48, paddingVertical: 6, gap: 8 },
  home: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    height: 36,
    paddingHorizontal: 10,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
  },
  homeText: { color: colors.muted, fontFamily: font.regular, fontSize: 12, lineHeight: 16 },
  pinned: { position: 'absolute', right: 0, top: 0, bottom: 0, flexDirection: 'row' },
  fade: { marginRight: 0 },
  pinnedInner: { backgroundColor: colors.surface1, paddingLeft: 8, paddingRight: 12, justifyContent: 'center' },
  instrument: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 44, paddingHorizontal: 8, paddingVertical: 4 },
  logo: {
    width: 22,
    height: 22,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface2,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  symbol: { color: colors.text, fontFamily: font.semibold, fontSize: 16, letterSpacing: -0.4, lineHeight: 24 },
  badge: { alignItems: 'center', justifyContent: 'center' },
  badgeText: { color: '#fff', fontFamily: font.bold, includeFontPadding: false },
  divider: { width: 1, height: 16, backgroundColor: alpha(colors.border, 0.7), marginHorizontal: 2 },
  tfGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    padding: 4,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: alpha(colors.surface2, 0.4),
  },
  tfBtn: { minHeight: 44, paddingHorizontal: 12, paddingVertical: 4, borderRadius: 12, justifyContent: 'center' },
  tfBtnActive: { backgroundColor: alpha(colors.accent, 0.15) },
  tfText: { color: colors.muted, fontFamily: font.medium, fontSize: 12, lineHeight: 16 },
  tfTextActive: { color: colors.accent },
  tfMore: { minHeight: 44, paddingHorizontal: 10, borderRadius: 12, justifyContent: 'center' },
  options: {
    width: 44,
    height: 44,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: alpha(colors.bg, 0.6),
    alignItems: 'center',
    justifyContent: 'center',
  },
});
