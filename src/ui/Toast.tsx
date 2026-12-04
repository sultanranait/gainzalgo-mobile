import { useCallback, useEffect, useRef, useState } from 'react';
import { Animated, StyleSheet, Text } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { alpha, colors, font } from '../theme';

export function useToast() {
  const [msg, setMsg] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const show = useCallback((m: string) => {
    clearTimeout(timer.current);
    setMsg(m);
    timer.current = setTimeout(() => setMsg(null), 3200);
  }, []);
  useEffect(() => () => clearTimeout(timer.current), []);
  return { msg, show };
}

export function Toast({ msg }: { msg: string | null }) {
  const insets = useSafeAreaInsets();
  const fade = useRef(new Animated.Value(0)).current;
  const [text, setText] = useState(msg);
  useEffect(() => {
    if (msg) setText(msg);
    Animated.timing(fade, { toValue: msg ? 1 : 0, duration: 180, useNativeDriver: true }).start();
  }, [msg]);
  return (
    <Animated.View pointerEvents="none" style={[s.wrap, { top: insets.top + 12, opacity: fade }]}>
      <Text style={s.text} accessibilityLiveRegion="polite">
        {text}
      </Text>
    </Animated.View>
  );
}

const s = StyleSheet.create({
  wrap: {
    position: 'absolute',
    alignSelf: 'center',
    maxWidth: '90%',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: alpha(colors.accent, 0.4),
    backgroundColor: alpha(colors.bg, 0.95),
  },
  text: { color: colors.text, fontFamily: font.medium, fontSize: 12, lineHeight: 16 },
});
