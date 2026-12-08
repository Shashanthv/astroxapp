import React, { useEffect } from 'react';
import { Image, StyleSheet } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { useAppTheme } from '../../theme/ThemeProvider';

interface AstroXLogoProps {
  size?: number;
  animate?: boolean;
  variant?: 'wordmark' | 'icon';
  tintColor?: string;
}

export function AstroXLogo({ size = 72, animate = true, variant = 'wordmark', tintColor }: AstroXLogoProps) {
  const { theme, reducedMotion } = useAppTheme();
  const shouldAnimate = animate && !reducedMotion;

  const scale = useSharedValue(shouldAnimate ? 0.72 : 1);
  const opacity = useSharedValue(shouldAnimate ? 0 : 1);

  useEffect(() => {
    if (!shouldAnimate) {
      scale.value = 1;
      opacity.value = 1;
      return;
    }

    opacity.value = withTiming(1, { duration: 420, easing: Easing.out(Easing.cubic) });
    scale.value = withSpring(1, { damping: 14, stiffness: 150 });
  }, [shouldAnimate, opacity, scale]);

  const containerStyle = useAnimatedStyle(() => ({
    opacity: opacity.value,
    transform: [{ scale: scale.value }],
  }));

  if (variant === 'icon') {
    const iconSource = tintColor
      ? require('../../../assets/splash-icon.png')
      : require('../../../assets/android-icon-foreground.png');
    return (
      <Animated.View style={[styles.wrapper, { width: size, height: size }, containerStyle]}>
        <Image
          source={iconSource}
          style={[{ width: size, height: size }, tintColor ? { tintColor } : undefined]}
          resizeMode="contain"
        />
      </Animated.View>
    );
  }

  const width = Math.round(size * 2.5);
  const source =
    theme.mode === 'dark'
      ? require('../../../assets/logo-dark.png')
      : require('../../../assets/logo-light.png');

  return (
    <Animated.View style={[styles.wrapper, { width, height: size }, containerStyle]}>
      <Image source={source} style={{ width, height: size }} resizeMode="contain" />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    alignItems: 'center',
    justifyContent: 'center',
  },
});
