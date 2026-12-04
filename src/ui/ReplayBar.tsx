import { useRef, useState, type ComponentType } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View, type LayoutChangeEvent } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Eye, EyeOff, Pause, Play, Scissors, SkipForward, StepBack, StepForward, X } from 'lucide-react-native';
import { TIMEFRAMES, type Timeframe } from '../data/timeframes';
import { SPEEDS, intervalOptions } from '../replay/formation';
import type { Replay } from '../replay/useReplay';
import { alpha, colors, font } from '../theme';

type Icon = ComponentType<{ size: number; color: string; fill?: string }>;
type Menu = { kind: 'speed' | 'interval'; x: number } | null;

// Replay controls, docked to the bottom of the chart like the site's mobile layout.
export function ReplayBar({ replay, tf }: { replay: Replay; tf: Timeframe }) {
  const insets = useSafeAreaInsets();
  const [menu, setMenu] = useState<Menu>(null);
  const scrollX = useRef(0);
  const anchors = useRef<Record<string, { x: number; w: number }>>({});
  const [width, setWidth] = useState(0);
  const [barH, setBarH] = useState(61);

  if (replay.mode !== 'active') return null;

  if (replay.barHidden) {
    return (
      <Pressable
        onPress={replay.showBar}
        accessibilityRole="button"
        accessibilityLabel="Show replay bar"
        style={[s.showBtn, { bottom: 12 + insets.bottom }]}
      >
        <Eye size={14} color={colors.muted} />
      </Pressable>
    );
  }

  const anchor = (key: string) => (e: LayoutChangeEvent) => {
    anchors.current[key] = { x: e.nativeEvent.layout.x, w: e.nativeEvent.layout.width };
  };
  const toggle = (kind: 'speed' | 'interval') => {
    if (menu?.kind === kind) return setMenu(null);
    const a = anchors.current[kind];
    setMenu({ kind, x: a ? a.x - scrollX.current + a.w / 2 : width / 2 });
  };

  const options = intervalOptions(tf, TIMEFRAMES);
  const current = options.find((o) => o.value === replay.granularity);
  const busy = replay.total === 0;

  return (
    // The dock covers the chart (touches pass through) so the menu above the bar stays tappable on Android.
    <View style={s.dock} pointerEvents="box-none" onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
      {menu ? (
        <MenuPopover
          width={menu.kind === 'speed' ? 68 : 148}
          bottom={barH + 8}
          center={menu.x}
          containerWidth={width}
          items={
            menu.kind === 'speed'
              ? SPEEDS.map((v) => ({ key: String(v), label: `${v}x`, selected: v === replay.speed, onPress: () => replay.setSpeed(v) }))
              : options.map((o) => ({
                  key: o.value,
                  label: o.label,
                  selected: o.value === replay.granularity,
                  onPress: () => replay.setGranularity(o.value),
                }))
          }
          onClose={() => setMenu(null)}
          label={menu.kind === 'speed' ? 'Playback speed' : 'Update interval'}
        />
      ) : null}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        onScroll={(e) => {
          scrollX.current = e.nativeEvent.contentOffset.x;
          if (menu) setMenu(null);
        }}
        scrollEventThrottle={32}
        onLayout={(e) => setBarH(e.nativeEvent.layout.height)}
        style={[s.bar, { paddingBottom: Math.max(8, insets.bottom) }]}
        contentContainerStyle={s.content}
      >
        <IconBtn icon={Scissors} label="Select a different bar to replay from" onPress={replay.begin} />
        <Sep />
        <IconBtn
          icon={replay.playing ? Pause : Play}
          label={replay.playing ? 'Pause replay' : 'Play replay'}
          onPress={replay.playing ? replay.pause : replay.play}
          disabled={busy || (!replay.playing && replay.atEnd)}
        />
        <IconBtn icon={StepBack} label="Step back one bar" onPress={replay.stepBack} disabled={busy || replay.cursor <= 0} />
        <IconBtn icon={StepForward} label="Step forward one bar" onPress={replay.stepForward} disabled={busy || replay.atEnd} />
        <IconBtn icon={SkipForward} label="Jump to real time" onPress={replay.jumpToEnd} disabled={busy || replay.atEnd} />
        <Sep />
        <View onLayout={anchor('speed')}>
          <TextBtn
            text={`${replay.speed}x`}
            label={`Playback speed, currently ${replay.speed}x`}
            onPress={() => toggle('speed')}
          />
        </View>
        <View onLayout={anchor('interval')}>
          <TextBtn
            text={current?.short ?? 'Tick'}
            label={`Update interval, currently ${current?.label ?? '1 tick'}`}
            onPress={() => toggle('interval')}
            badge={replay.fallback}
          />
        </View>
        <Sep />
        <Text style={s.counter} accessibilityLabel={`Bar ${replay.cursor + 1} of ${replay.total}`}>
          {replay.cursor + 1} / {replay.total}
        </Text>
        <Sep />
        <IconBtn icon={EyeOff} label="Hide replay bar" onPress={replay.hideBar} muted />
        <IconBtn icon={X} label="Exit replay" onPress={replay.exit} muted />
      </ScrollView>
    </View>
  );
}

function IconBtn({ icon: I, label, onPress, disabled, muted }: { icon: Icon; label: string; onPress: () => void; disabled?: boolean; muted?: boolean }) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!disabled }}
      style={({ pressed }) => [s.iconBtn, pressed && s.pressed]}
    >
      <I size={16} color={disabled || muted ? colors.muted : colors.text} />
    </Pressable>
  );
}

function TextBtn({ text, label, onPress, badge }: { text: string; label: string; onPress: () => void; badge?: boolean }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label} style={({ pressed }) => [s.textBtn, pressed && s.pressed]}>
      <Text style={s.textBtnText}>{text}</Text>
      {badge ? <Text style={s.badge} accessibilityLabel="Approximate animation: no real sub-interval data for this candle">~</Text> : null}
    </Pressable>
  );
}

const Sep = () => <View style={s.sep} />;

type Item = { key: string; label: string; selected: boolean; onPress: () => void };

function MenuPopover({ width, bottom, center, containerWidth, items, onClose, label }: {
  width: number; bottom: number; center: number; containerWidth: number; items: Item[]; onClose: () => void; label: string;
}) {
  const left = Math.max(8, Math.min(containerWidth - width - 8, center - width / 2));
  return (
    <>
      <Pressable style={s.menuBackdrop} onPress={onClose} accessibilityLabel="Close menu" />
      <View style={[s.menu, { width, left, bottom }]} accessibilityRole="menu" accessibilityLabel={label}>
        {items.map((it) => (
          <Pressable
            key={it.key}
            onPress={() => {
              it.onPress();
              onClose();
            }}
            accessibilityRole="menuitem"
            accessibilityState={{ selected: it.selected }}
            style={[s.option, it.selected && s.optionSelected]}
          >
            <Text style={[s.optionText, it.selected && s.optionTextSelected]}>{it.label}</Text>
          </Pressable>
        ))}
      </View>
    </>
  );
}

const s = StyleSheet.create({
  dock: { position: "absolute", top: 0, left: 0, right: 0, bottom: 0, justifyContent: 'flex-end' },
  bar: {
    flexGrow: 0,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    backgroundColor: alpha(colors.bg, 0.9),
    paddingTop: 8,
  },
  content: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 12 },
  iconBtn: { width: 44, height: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  pressed: { backgroundColor: alpha(colors.border, 0.4) },
  textBtn: { minWidth: 42, height: 44, borderRadius: 12, paddingHorizontal: 6, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4 },
  textBtnText: { color: colors.text, fontFamily: font.medium, fontSize: 11, fontVariant: ['tabular-nums'] },
  badge: { color: colors.muted, fontFamily: font.medium, fontSize: 11 },
  sep: { width: 1, height: 20, marginHorizontal: 4, backgroundColor: colors.border },
  counter: { color: colors.muted, fontFamily: font.regular, fontSize: 11, paddingHorizontal: 4, fontVariant: ['tabular-nums'] },
  showBtn: {
    position: 'absolute',
    alignSelf: 'center',
    padding: 8,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: alpha(colors.bg, 0.9),
  },
  menuBackdrop: { position: "absolute", top: 0, left: 0, right: 0, bottom: 0 },
  menu: {
    position: 'absolute',
    padding: 4,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.bg,
    shadowColor: '#000',
    shadowOpacity: 0.5,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 6 },
    elevation: 12,
  },
  option: { paddingHorizontal: 8, paddingVertical: 4, borderRadius: 4 },
  optionSelected: { backgroundColor: alpha(colors.accent, 0.2) },
  optionText: { color: colors.muted, fontFamily: font.medium, fontSize: 11, lineHeight: 16.5, fontVariant: ['tabular-nums'] },
  optionTextSelected: { color: colors.accent },
});
