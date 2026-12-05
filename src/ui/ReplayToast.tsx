import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Scissors } from 'lucide-react-native';
import { alpha, colors, font } from '../theme';

// Shown while choosing the bar to replay from.
export function ReplayToast({ onCancel }: { onCancel: () => void }) {
  return (
    <View style={s.wrap} pointerEvents="box-none">
      <View style={s.toast} accessibilityLiveRegion="polite">
        <Scissors size={12} color={colors.accent} />
        <Text style={s.text}>Click a candle to start replay from there</Text>
        <Pressable onPress={onCancel} accessibilityRole="button" hitSlop={10} style={s.cancelWrap}>
          <Text style={s.cancel}>Esc to cancel</Text>
        </Pressable>
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  wrap: { position: 'absolute', top: 12, left: 0, right: 0, alignItems: 'center' },
  toast: {
    maxWidth: '50%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: alpha(colors.accent, 0.4),
    backgroundColor: alpha(colors.bg, 0.9),
  },
  text: { flexShrink: 1, color: colors.text, fontFamily: font.medium, fontSize: 12, lineHeight: 16 },
  // Both texts shrink, like CSS flex items on the site, so "Esc to cancel" wraps too.
  cancelWrap: { flexShrink: 1 },
  cancel: { color: colors.muted, fontFamily: font.medium, fontSize: 12, lineHeight: 16, textDecorationLine: 'underline', marginLeft: 4 },
});
