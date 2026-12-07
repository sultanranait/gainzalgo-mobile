import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Check } from 'lucide-react-native';
import { INSTRUMENTS } from '../data/instruments';
import { alpha, colors, font } from '../theme';
import { InstrumentLogo } from './Header';
import { Sheet } from './Sheet';

// The site's instrument picker, limited to the pairs the free data plan streams live.
export function InstrumentSheet({ open, onClose, symbol, onSelect }: {
  open: boolean;
  onClose: () => void;
  symbol: string;
  onSelect: (symbol: string) => void;
}) {
  return (
    <Sheet open={open} onClose={onClose} title="Select instrument">
      <View style={s.list} accessibilityRole="radiogroup" accessibilityLabel="Instrument">
        {INSTRUMENTS.map((i) => {
          const active = i.symbol === symbol;
          return (
            <Pressable
              key={i.symbol}
              onPress={() => {
                onSelect(i.symbol);
                onClose();
              }}
              accessibilityRole="radio"
              accessibilityState={{ selected: active }}
              accessibilityLabel={`${i.symbol}, ${i.name}`}
              style={({ pressed }) => [s.row, active && s.rowOn, pressed && !active && s.pressed]}
            >
              <View style={s.logo}>
                <InstrumentLogo symbol={i.symbol} size={28} />
              </View>
              <View style={s.names}>
                <Text style={[s.symbol, active && s.on]}>{i.symbol}</Text>
                <Text style={s.name}>{i.name}</Text>
              </View>
              <Text style={s.type}>{i.type}</Text>
              <View style={s.check}>{active ? <Check size={16} color={colors.accent} /> : null}</View>
            </Pressable>
          );
        })}
      </View>
    </Sheet>
  );
}

const s = StyleSheet.create({
  list: { gap: 4, paddingBottom: 8 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 56, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 12 },
  rowOn: { backgroundColor: alpha(colors.accent, 0.15) },
  pressed: { backgroundColor: colors.surface2 },
  logo: {
    width: 30,
    height: 30,
    borderRadius: 15,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  names: { flex: 1 },
  symbol: { color: colors.text, fontFamily: font.semibold, fontSize: 15, lineHeight: 20 },
  on: { color: colors.accent },
  name: { color: colors.muted, fontFamily: font.regular, fontSize: 12, lineHeight: 16 },
  type: { color: colors.muted, fontFamily: font.regular, fontSize: 12, lineHeight: 16 },
  check: { width: 16 },
});
