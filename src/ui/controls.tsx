import { useState, type ComponentType, type ReactNode } from 'react';
import { Modal, Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { Check, ChevronDown } from 'lucide-react-native';
import { alpha, colors, font } from '../theme';

// Building blocks in the GainzAlgo alert manager's style (measured from the site's mobile drawer).

type IconType = ComponentType<{ size: number; color: string }>;

export function Button({ label, onPress, variant = 'primary', disabled, style, icon: Icon, size = 'md' }: {
  label: string; onPress: () => void; variant?: 'primary' | 'outline' | 'light' | 'danger'; disabled?: boolean;
  style?: StyleProp<ViewStyle>; icon?: IconType; size?: 'md' | 'lg';
}) {
  const tone = variant === 'primary' ? '#000' : variant === 'light' ? '#0a0a0d' : variant === 'danger' ? colors.down : colors.text;
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityState={{ disabled: !!disabled }}
      style={({ pressed }) => [b.base, size === 'lg' ? b.lg : b.md, b[variant], disabled && b.disabled, pressed && !disabled && b.pressed, style]}
    >
      {Icon ? <Icon size={14} color={tone} /> : null}
      <Text style={[size === 'lg' ? b.textLg : b.text, { color: tone }]}>{label}</Text>
    </Pressable>
  );
}

const b = StyleSheet.create({
  base: { flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16 },
  md: { height: 40, borderRadius: 12 },
  lg: { height: 44, borderRadius: 16 },
  primary: { backgroundColor: colors.accent },
  light: { backgroundColor: '#ffffff', borderRadius: 16 },
  outline: { borderWidth: 1, borderColor: '#24252b', borderRadius: 16 },
  danger: { borderWidth: 1, borderColor: alpha(colors.down, 0.4), backgroundColor: alpha(colors.down, 0.12) },
  disabled: { opacity: 0.5 },
  pressed: { opacity: 0.85 },
  text: { fontFamily: font.semibold, fontSize: 12, lineHeight: 16 },
  textLg: { fontFamily: font.semibold, fontSize: 14, lineHeight: 20 },
});

// Pill tabs / segmented control: filled green when active.
export function Tabs<T extends string>({ value, options, onChange, label }: {
  value: T; options: { value: T; label: string }[]; onChange: (v: T) => void; label: string;
}) {
  return (
    <View style={tb.group} accessibilityRole="tablist" accessibilityLabel={label}>
      {options.map((o) => {
        const active = o.value === value;
        return (
          <Pressable
            key={o.value}
            onPress={() => onChange(o.value)}
            accessibilityRole="tab"
            accessibilityState={{ selected: active }}
            style={[tb.item, active && tb.itemActive]}
          >
            <Text style={[tb.text, active && tb.textActive]} numberOfLines={1}>
              {o.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const tb = StyleSheet.create({
  group: { flexDirection: 'row', gap: 4, height: 44, padding: 4, borderRadius: 12, backgroundColor: colors.bg },
  item: { flex: 1, borderRadius: 10, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4 },
  itemActive: { backgroundColor: colors.accent },
  text: { color: colors.muted, fontFamily: font.semibold, fontSize: 11 },
  textActive: { color: '#000' },
});

// Destination switch (Push / Discord / Webhook) in a rule.
export function Toggle({ label, on, onPress, disabled }: { label: string; on: boolean; onPress: () => void; disabled?: boolean }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="switch"
      accessibilityLabel={label}
      accessibilityState={{ checked: on, disabled: !!disabled }}
      style={[tg.chip, on && tg.chipOn, disabled && tg.disabled]}
    >
      <Text style={[tg.text, on && tg.textOn]}>{label}</Text>
    </Pressable>
  );
}

const tg = StyleSheet.create({
  chip: { flex: 1, height: 32, borderRadius: 12, borderWidth: 1, borderColor: colors.border, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4 },
  chipOn: { backgroundColor: alpha(colors.accent, 0.15) },
  disabled: { opacity: 0.5 },
  text: { color: colors.muted, fontFamily: font.semibold, fontSize: 11 },
  textOn: { color: colors.accent },
});

// Select with the site's dropdown list. The list opens in the flow under the field, so its rows
// stay tappable inside scroll views on Android.
export function Select<T extends string>({ value, options, onChange, label, size = 'md' }: {
  value: T; options: { value: T; label: string }[]; onChange: (v: T) => void; label: string; size?: 'sm' | 'md' | 'lg';
}) {
  const [open, setOpen] = useState(false);
  const current = options.find((o) => o.value === value)?.label ?? value;
  const h = size === 'sm' ? 36 : size === 'lg' ? 44 : 40;
  const fs = size === 'sm' ? 11 : size === 'lg' ? 14 : 12;
  return (
    <View>
      <Pressable
        onPress={() => setOpen((o) => !o)}
        accessibilityRole="combobox"
        accessibilityLabel={`${label}: ${current}`}
        accessibilityState={{ expanded: open }}
        style={[sl.field, { height: h, borderRadius: size === 'lg' ? 16 : 12 }, size === 'lg' && sl.fieldLg]}
      >
        <Text style={[sl.value, { fontSize: fs, fontFamily: size === 'lg' ? font.medium : font.regular }]} numberOfLines={1}>
          {current}
        </Text>
        <ChevronDown size={16} color={colors.text} />
      </Pressable>
      {open ? (
        <View style={sl.list} accessibilityRole="menu">
          {options.map((o) => {
            const selected = o.value === value;
            return (
              <Pressable
                key={o.value}
                onPress={() => {
                  onChange(o.value);
                  setOpen(false);
                }}
                accessibilityRole="menuitem"
                accessibilityState={{ selected }}
                style={[sl.option, selected && sl.optionOn]}
              >
                <Text style={[sl.optionText, selected && sl.optionTextOn]}>{o.label}</Text>
                {selected ? <Check size={16} color={colors.accent} /> : null}
              </Pressable>
            );
          })}
        </View>
      ) : null}
    </View>
  );
}

const sl = StyleSheet.create({
  field: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingLeft: 12,
    paddingRight: 13,
    gap: 8,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.bg,
  },
  fieldLg: { backgroundColor: '#0b0c10', borderColor: '#24252b' },
  value: { flex: 1, color: colors.text },
  list: { marginTop: 4, padding: 4, borderRadius: 16, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface1 },
  option: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 36, paddingHorizontal: 10, paddingVertical: 8, borderRadius: 12 },
  optionOn: { backgroundColor: alpha(colors.accent, 0.15) },
  optionText: { color: colors.text, fontFamily: font.regular, fontSize: 14, lineHeight: 20 },
  optionTextOn: { color: colors.accent },
});

export function Field({ label, children, small, extra }: { label: string; children: ReactNode; small?: boolean; extra?: ReactNode }) {
  return (
    <View>
      <View style={fl.labelRow}>
        <Text style={small ? fl.labelSm : fl.label}>{label}</Text>
        {extra}
      </View>
      {children}
    </View>
  );
}

const fl = StyleSheet.create({
  labelRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 4 },
  label: { color: colors.muted, fontFamily: font.medium, fontSize: 11, lineHeight: 17 },
  labelSm: { color: colors.muted, fontFamily: font.regular, fontSize: 10, lineHeight: 15 },
});

export function Link({ label, onPress, center }: { label: string; onPress: () => void; center?: boolean }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="link" hitSlop={8} style={center ? { alignSelf: 'center' } : { alignSelf: 'flex-start' }}>
      <Text style={lk.text}>{label}</Text>
    </Pressable>
  );
}

const lk = StyleSheet.create({
  text: { color: colors.muted, fontFamily: font.regular, fontSize: 12, lineHeight: 16, textDecorationLine: 'underline' },
});

// Centered confirm card, like the site's small popups.
export function Confirm({ open, title, body, confirmLabel, cancelLabel = 'Cancel', onConfirm, onCancel }: {
  open: boolean; title: string; body?: ReactNode; confirmLabel: string; cancelLabel?: string;
  onConfirm: () => void; onCancel: () => void;
}) {
  return (
    <Modal transparent visible={open} animationType="fade" onRequestClose={onCancel}>
      <View style={cf.backdrop}>
        <View style={cf.card} accessibilityRole="alert">
          <Text style={cf.title}>{title}</Text>
          {body ? <Text style={cf.body}>{body}</Text> : null}
          <View style={cf.row}>
            <Button label={cancelLabel} variant="outline" onPress={onCancel} style={{ flex: 1 }} />
            <Button label={confirmLabel} variant="danger" onPress={onConfirm} style={{ flex: 1 }} />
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
