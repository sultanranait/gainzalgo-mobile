import type { ReactNode } from 'react';
import { Modal, Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { alpha, colors, font } from '../theme';

// Small building blocks in the GainzAlgo style, shared by the alert screens.

export function Button({ label, onPress, variant = 'primary', disabled, style }: {
  label: string; onPress: () => void; variant?: 'primary' | 'secondary' | 'danger'; disabled?: boolean; style?: StyleProp<ViewStyle>;
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityState={{ disabled: !!disabled }}
      style={({ pressed }) => [b.base, b[variant], disabled && b.disabled, pressed && !disabled && b.pressed, style]}
    >
      <Text style={[b.text, variant === 'primary' ? b.textPrimary : variant === 'danger' ? b.textDanger : b.textSecondary]}>{label}</Text>
    </Pressable>
  );
}

const b = StyleSheet.create({
  base: { minHeight: 44, borderRadius: 12, paddingHorizontal: 16, alignItems: 'center', justifyContent: 'center' },
  primary: { backgroundColor: colors.accent },
  secondary: { backgroundColor: alpha(colors.bg, 0.6), borderWidth: 1, borderColor: colors.border },
  danger: { backgroundColor: alpha(colors.down, 0.15), borderWidth: 1, borderColor: alpha(colors.down, 0.4) },
  disabled: { opacity: 0.4 },
  pressed: { opacity: 0.85 },
  text: { fontFamily: font.semibold, fontSize: 14, lineHeight: 20 },
  textPrimary: { color: colors.onAccent },
  textSecondary: { color: colors.text },
  textDanger: { color: colors.down },
});

export function Segmented<T extends string>({ value, options, onChange, label }: {
  value: T; options: { value: T; label: string }[]; onChange: (v: T) => void; label: string;
}) {
  return (
    <View style={seg.group} accessibilityRole="radiogroup" accessibilityLabel={label}>
      {options.map((o) => {
        const active = o.value === value;
        return (
          <Pressable
            key={o.value}
            onPress={() => onChange(o.value)}
            accessibilityRole="radio"
            accessibilityState={{ selected: active }}
            style={[seg.item, active && seg.itemActive]}
          >
            <Text style={[seg.text, active && seg.textActive]} numberOfLines={1}>
              {o.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const seg = StyleSheet.create({
  group: {
    flexDirection: 'row',
    gap: 2,
    padding: 4,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: alpha(colors.surface2, 0.4),
  },
  item: { flex: 1, minHeight: 36, borderRadius: 12, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 8 },
  itemActive: { backgroundColor: alpha(colors.accent, 0.15) },
  text: { color: colors.muted, fontFamily: font.medium, fontSize: 12, lineHeight: 16 },
  textActive: { color: colors.accent },
});

export function Toggle({ label, on, onPress, disabled }: { label: string; on: boolean; onPress: () => void; disabled?: boolean }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="switch"
      accessibilityState={{ checked: on, disabled: !!disabled }}
      style={[tg.chip, on && tg.chipOn, disabled && tg.disabled]}
    >
      <View style={[tg.box, on && tg.boxOn]}>{on ? <Text style={tg.tick}>✓</Text> : null}</View>
      <Text style={[tg.text, on && tg.textOn]}>{label}</Text>
    </Pressable>
  );
}

const tg = StyleSheet.create({
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    minHeight: 36,
    paddingHorizontal: 10,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: alpha(colors.bg, 0.6),
  },
  chipOn: { borderColor: alpha(colors.accent, 0.4), backgroundColor: alpha(colors.accent, 0.08) },
  disabled: { opacity: 0.45 },
  box: { width: 16, height: 16, borderRadius: 4, borderWidth: 1, borderColor: colors.muted, alignItems: 'center', justifyContent: 'center' },
  boxOn: { borderColor: colors.accent, backgroundColor: colors.accent },
  tick: { color: colors.onAccent, fontSize: 11, lineHeight: 13, fontFamily: font.bold },
  text: { color: colors.muted2, fontFamily: font.medium, fontSize: 12 },
  textOn: { color: colors.text },
});

// Centered confirm card, like the site's small popups.
export function Confirm({ open, title, body, confirmLabel, cancelLabel = 'Cancel', onConfirm, onCancel, danger }: {
  open: boolean; title: string; body?: ReactNode; confirmLabel: string; cancelLabel?: string;
  onConfirm: () => void; onCancel: () => void; danger?: boolean;
}) {
  return (
    <Modal transparent visible={open} animationType="fade" onRequestClose={onCancel}>
      <View style={cf.backdrop}>
        <View style={cf.card} accessibilityRole="alert">
          <Text style={cf.title}>{title}</Text>
          {body ? <Text style={cf.body}>{body}</Text> : null}
          <View style={cf.row}>
            <Button label={cancelLabel} variant="secondary" onPress={onCancel} style={{ flex: 1 }} />
            <Button label={confirmLabel} variant={danger ? 'danger' : 'primary'} onPress={onConfirm} style={{ flex: 1 }} />
          </View>
        </View>
      </View>
    </Modal>
  );
}

const cf = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', alignItems: 'center', justifyContent: 'center', padding: 16 },
  card: { width: '100%', maxWidth: 384, borderRadius: 12, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface1, padding: 20, gap: 12 },
  title: { color: colors.text, fontFamily: font.semibold, fontSize: 16, lineHeight: 24 },
  body: { color: colors.muted2, fontFamily: font.regular, fontSize: 14, lineHeight: 20 },
  row: { flexDirection: 'row', gap: 8, marginTop: 4 },
});

export const field = StyleSheet.create({
  label: { color: colors.muted2, fontFamily: font.medium, fontSize: 12, lineHeight: 16, marginBottom: 6 },
  input: {
    minHeight: 44,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.bg,
    color: colors.text,
    fontFamily: font.regular,
    fontSize: 14,
    paddingHorizontal: 12,
  },
  help: { color: colors.muted, fontFamily: font.regular, fontSize: 12, lineHeight: 18 },
  card: { borderRadius: 16, backgroundColor: alpha(colors.bg, 0.6), borderWidth: 1, borderColor: colors.border, padding: 12, gap: 12 },
});
