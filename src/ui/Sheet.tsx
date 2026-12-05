import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Animated, Dimensions, Keyboard, Modal, PanResponder, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { X } from 'lucide-react-native';
import { colors, font } from '../theme';

const SCREEN_H = Dimensions.get('window').height;

type Props = {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  footer?: ReactNode;
  scroll?: boolean;
  overlay?: ReactNode; // drawn above the sheet inside its modal, e.g. a toast
  onClosed?: () => void; // after the modal is fully gone; safe to present another one
  closeButton?: boolean; // the alert drawer has an X under its title
  fullHeight?: boolean; // keep one height while the content changes (tabs)
};

// Bottom drawer in the site's style: green-edged top, drag handle, centered title, drag down to close.
export function Sheet({ open, onClose, title, children, footer, scroll = true, overlay, onClosed, closeButton, fullHeight }: Props) {
  const insets = useSafeAreaInsets();
  const [mounted, setMounted] = useState(open);
  const y = useRef(new Animated.Value(SCREEN_H)).current;
  const fade = useRef(new Animated.Value(0)).current;
  const keyboard = useAndroidKeyboard();

  useEffect(() => {
    if (open) {
      setMounted(true);
      Animated.parallel([
        Animated.spring(y, { toValue: 0, useNativeDriver: true, damping: 26, stiffness: 260, mass: 0.9 }),
        Animated.timing(fade, { toValue: 1, duration: 200, useNativeDriver: true }),
      ]).start();
    } else if (mounted) {
      Animated.parallel([
        Animated.timing(y, { toValue: SCREEN_H, duration: 220, useNativeDriver: true }),
        Animated.timing(fade, { toValue: 0, duration: 200, useNativeDriver: true }),
      ]).start(() => {
        setMounted(false);
        if (Platform.OS !== 'ios') onClosed?.(); // iOS reports through Modal.onDismiss
      });
    }
  }, [open]);

  const drag = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponder: (_, g) => g.dy > 6 && Math.abs(g.dy) > Math.abs(g.dx),
      onPanResponderMove: (_, g) => y.setValue(Math.max(0, g.dy)),
      onPanResponderRelease: (_, g) => {
        if (g.dy > 120 || g.vy > 1.2) onClose();
        else Animated.spring(y, { toValue: 0, useNativeDriver: true, damping: 26, stiffness: 260 }).start();
      },
    }),
  ).current;

  const Body = scroll ? ScrollView : View;

  return (
    <Modal transparent visible={mounted} animationType="none" onRequestClose={onClose} onDismiss={onClosed} statusBarTranslucent>
      <Animated.View style={[StyleSheet.absoluteFill, s.overlay, { opacity: fade }]}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel="Close" />
      </Animated.View>
      <Animated.View
        style={[
          s.sheet,
          { [fullHeight ? 'height' : 'maxHeight']: SCREEN_H - Math.max(fullHeight ? 87 : 96, insets.top + 40) },
          // Android: the keyboard covers the sheet instead of resizing it. Lift the content above it; the
          // scroll view then keeps the focused field in view. The reported height leaves out the nav bar.
          keyboard > 0 && { paddingBottom: keyboard + insets.bottom },
          { transform: [{ translateY: y }] },
        ]}
        accessibilityViewIsModal
      >
        <View {...drag.panHandlers}>
          <View style={s.handle} />
          <View style={s.header}>
            <Text style={s.title} accessibilityRole="header">
              {title}
            </Text>
          </View>
          {closeButton ? (
            <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel="Close alert popup" hitSlop={12} style={s.close}>
              <X size={16} color={colors.muted} />
            </Pressable>
          ) : null}
        </View>
        <Body
          style={s.body}
          contentContainerStyle={scroll ? { paddingBottom: 18 + insets.bottom } : undefined}
          keyboardShouldPersistTaps="handled"
          // iOS: inset the content by the keyboard and keep the focused field visible above it.
          automaticallyAdjustKeyboardInsets
        >
          {/* Closed sheets render nothing, so live ticks don't re-render hidden content. */}
          {mounted ? children : null}
        </Body>
        {footer ? <View style={{ paddingBottom: insets.bottom }}>{footer}</View> : null}
      </Animated.View>
      {mounted ? overlay : null}
    </Modal>
  );
}

const s = StyleSheet.create({
  overlay: { backgroundColor: 'rgba(0,0,0,0.5)' },
  sheet: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgb(10,10,10)',
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    borderWidth: 1,
    borderBottomWidth: 0,
    borderColor: 'rgba(83,244,69,0.26)',
    shadowColor: colors.accent,
    shadowOpacity: 0.34,
    shadowRadius: 17,
    shadowOffset: { width: 0, height: 0 },
    elevation: 24,
  },
  handle: { alignSelf: 'center', marginTop: 16, width: 100, height: 8, borderRadius: 999, backgroundColor: '#1b1c22' },
  header: { paddingHorizontal: 16, paddingTop: 16, paddingBottom: 4, alignItems: 'center' },
  title: { color: '#ffffff', fontFamily: font.semibold, fontSize: 16, lineHeight: 24, letterSpacing: -0.4 },
  body: { paddingHorizontal: 16 },
  close: { alignSelf: 'flex-end', marginRight: 16, marginBottom: 12, width: 20, height: 20, alignItems: 'center', justifyContent: 'center' },
});

function useAndroidKeyboard() {
  const [height, setHeight] = useState(0);
  useEffect(() => {
    if (Platform.OS !== 'android') return;
    const show = Keyboard.addListener('keyboardDidShow', (e) => setHeight(e.endCoordinates.height));
    const hide = Keyboard.addListener('keyboardDidHide', () => setHeight(0));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);
  return height;
}

// Shared pieces for sheet content.
export function SectionLabel({ children, first }: { children: string; first?: boolean }) {
  return <Text style={[parts.section, first && { paddingTop: 0 }]}>{children.toUpperCase()}</Text>;
}

export function SubLabel({ children }: { children: string }) {
  return <Text style={parts.sub}>{children.toUpperCase()}</Text>;
}

export const parts = StyleSheet.create({
  section: {
    color: colors.muted2,
    fontFamily: font.semibold,
    fontSize: 12,
    lineHeight: 16,
    letterSpacing: 0.3,
    paddingTop: 12,
    paddingHorizontal: 4,
    paddingBottom: 4,
  },
  sub: { color: colors.muted2, fontFamily: font.medium, fontSize: 11, lineHeight: 16.5, letterSpacing: 0.275, padding: 4 },
});
