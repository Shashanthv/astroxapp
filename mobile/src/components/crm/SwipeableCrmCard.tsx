import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  FadeInDown,
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';
import * as Haptics from 'expo-haptics';
import { useAppTheme } from '../../theme/ThemeProvider';
import { radii, spacing, typography } from '../../theme/tokens';

interface SwipeableCrmCardProps {
  children: React.ReactNode;
  index?: number;
  rightSwipeLabel?: string;
  leftSwipeLabel?: string;
  onSwipeRight?: () => void;
  onSwipeLeft?: () => void;
  onPress?: () => void;
}

const SWIPE_THRESHOLD = 82;

export function SwipeableCrmCard({
  children,
  index = 0,
  rightSwipeLabel = 'WhatsApp',
  leftSwipeLabel = 'Call',
  onSwipeRight,
  onSwipeLeft,
  onPress,
}: SwipeableCrmCardProps) {
  const { theme, reducedMotion } = useAppTheme();
  const translateX = useSharedValue(0);

  const triggerHapticAndCall = (fn?: () => void) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => undefined);
    fn?.();
  };

  const pan = Gesture.Pan()
    .activeOffsetX([-18, 18])
    .failOffsetY([-12, 12])
    .onUpdate((e) => {
      if (reducedMotion) return;
      translateX.value = Math.max(-120, Math.min(120, e.translationX));
    })
    .onEnd((e) => {
      if (e.translationX > SWIPE_THRESHOLD && onSwipeRight) {
        runOnJS(triggerHapticAndCall)(onSwipeRight);
      } else if (e.translationX < -SWIPE_THRESHOLD && onSwipeLeft) {
        runOnJS(triggerHapticAndCall)(onSwipeLeft);
      }
      translateX.value = withSpring(0, { damping: 18, stiffness: 240 });
    });

  const tap = Gesture.Tap().onEnd(() => {
    if (onPress) runOnJS(onPress)();
  });

  const composed = Gesture.Race(pan, tap);

  const cardStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: translateX.value }],
  }));

  return (
    <Animated.View
      entering={reducedMotion ? undefined : FadeInDown.delay(Math.min(index * 45, 280)).duration(280)}
      style={styles.wrapper}
    >
      <View style={[styles.backdropRow, { borderRadius: radii.lg, backgroundColor: theme.surfaceMuted }]}>
        <View style={[styles.sideHint, { backgroundColor: theme.successSoft }]}>
          <Text style={[typography.micro, { color: theme.success }]}>{rightSwipeLabel.toUpperCase()}</Text>
        </View>
        <View style={[styles.sideHint, { backgroundColor: theme.brand.primarySoft }]}>
          <Text style={[typography.micro, { color: theme.brand.primary }]}>{leftSwipeLabel.toUpperCase()}</Text>
        </View>
      </View>

      <GestureDetector gesture={composed}>
        <Animated.View
          style={[
            styles.card,
            { backgroundColor: theme.surface, borderColor: theme.border },
            cardStyle,
          ]}
        >
          {children}
        </Animated.View>
      </GestureDetector>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    marginBottom: spacing.md,
    position: 'relative',
  },
  backdropRow: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.md,
  },
  sideHint: {
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
    borderRadius: radii.full,
  },
  card: {
    borderRadius: radii.lg,
    borderWidth: 1,
    padding: spacing.lg,
  },
});
