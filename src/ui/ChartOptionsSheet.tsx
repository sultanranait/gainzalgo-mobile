import type { ComponentType } from 'react';
import { Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { Bell, History } from 'lucide-react-native';
import { TIMEFRAMES, type Timeframe } from '../data/timeframes';
import { alpha, colors, font } from '../theme';
import { SectionLabel, Sheet, SubLabel } from './Sheet';

type Props = {
  open: boolean;
  onClose: () => void;
  onClosed?: () => void;
  tf: Timeframe;
  onTimeframe: (id: string) => void;
  onAddAlert: () => void;
  onReplay: () => void;
};

const GROUPS = ['MINUTES', 'HOURS', 'DAYS', 'WEEKS', 'MONTHS'] as const;

// "Chart options" drawer, trimmed to the sections this app ships: timeframe, alerts, replay.
export function ChartOptionsSheet({ open, onClose, onClosed, tf, onTimeframe, onAddAlert, onReplay }: Props) {
  const { width } = useWindowDimensions();
  const cellW = (width - 2 - 32 - 3 * 6) / 4; // 4 columns, 6pt gaps, inside 16pt padding + 1pt borders
  return (
    <Sheet open={open} onClose={onClose} onClosed={onClosed} title="Chart options">
      <SectionLabel first>Timeframe</SectionLabel>
      {GROUPS.map((g) => (
        <View key={g}>
          <SubLabel>{g}</SubLabel>
          <View style={s.grid}>
            {TIMEFRAMES.filter((t) => t.group === g).map((t) => {
              const active = t.id === tf.id;
              return (
                <Pressable
                  key={t.id}
                  onPress={() => {
                    onTimeframe(t.id);
                    onClose();
                  }}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: active }}
                  style={[s.cell, { width: cellW }, active && s.cellActive]}
                >
                  <Text style={[s.cellText, active && s.cellTextActive]}>{t.label}</Text>
                </Pressable>
              );
            })}
          </View>
        </View>
      ))}
      <SectionLabel>Alerts</SectionLabel>
      <Row icon={Bell} label="Add alert" onPress={onAddAlert} />
      <SectionLabel>Replay</SectionLabel>
      <Row icon={History} label="Replay from a bar" onPress={onReplay} />
    </Sheet>
  );
}

function Row({ icon: Icon, label, onPress }: { icon: ComponentType<{ size: number; color: string }>; label: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" style={({ pressed }) => [s.row, pressed && s.pressed]}>
      <Icon size={16} color={colors.text} />
      <Text style={s.rowText}>{label}</Text>
    </Pressable>
  );
}

const s = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  cell: {
    minHeight: 44,
    borderRadius: 16,
    paddingHorizontal: 4,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: alpha(colors.bg, 0.6),
  },
  cellActive: { backgroundColor: alpha(colors.accent, 0.15) },
  cellText: { color: colors.text, fontFamily: font.medium, fontSize: 14, lineHeight: 20 },
  cellTextActive: { color: colors.accent },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 44,
    borderRadius: 16,
    paddingHorizontal: 12,
    paddingVertical: 8,
    backgroundColor: alpha(colors.bg, 0.6),
  },
  pressed: { backgroundColor: colors.surface2 },
  rowText: { color: colors.text, fontFamily: font.medium, fontSize: 14, lineHeight: 20 },
});
