import React, { useEffect, useState } from 'react';
import { Dimensions, StyleSheet, Text, View } from 'react-native';
import Animated, {
  Easing,
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withTiming,
} from 'react-native-reanimated';
import { Canvas, RadialGradient, Rect, vec } from '@shopify/react-native-skia';
import { useAppTheme } from '../../theme/ThemeProvider';
import { typography } from '../../theme/tokens';
import { AstroXLogo } from './AstroXLogo';

interface AnimatedSplashOverlayProps {
  isReady: boolean;
}

const { width, height } = Dimensions.get('window');

export function AnimatedSplashOverlay({ isReady }: AnimatedSplashOverlayProps) {
  const { theme, reducedMotion } = useAppTheme();
  const [hidden, setHidden] = useState(false);

  const overlayOpacity = useSharedValue(1);
  const textOpacity = useSharedValue(reducedMotion ? 1 : 0);
  const textTranslateY = useSharedValue(reducedMotion ? 0 : 14);

  useEffect(() => {
    if (!reducedMotion) {
      textOpacity.value = withDelay(
        220,
        withTiming(1, { duration: 480, easing: Easing.out(Easing.cubic) })
      );
      textTranslateY.value = withDelay(
        220,
        withTiming(0, { duration: 480, easing: Easing.out(Easing.cubic) })
      );
    }
  }, [reducedMotion, textOpacity, textTranslateY]);

  useEffect(() => {
    if (!isReady) return;

    const delayMs = reducedMotion ? 100 : 650;
    overlayOpacity.value = withDelay(
      delayMs,
      withTiming(0, { duration: 360, easing: Easing.inOut(Easing.cubic) }, (finished) => {
        if (finished) {
          runOnJS(setHidden)(true);
        }
      })
    );
  }, [isReady, reducedMotion, overlayOpacity]);

  const overlayStyle = useAnimatedStyle(() => ({
    opacity: overlayOpacity.value,
  }));

  const textStyle = useAnimatedStyle(() => ({
    opacity: textOpacity.value,
    transform: [{ translateY: textTranslateY.value }],
  }));

  if (hidden) return null;

  const isDark = theme.mode === 'dark';
  const monoBg = isDark ? '#0A0A0A' : '#FFFFFF';
  const monoFg = isDark ? '#FFFFFF' : '#0A0A0A';
  const monoSubtle = isDark ? '#A1A1AA' : '#52525B';
  const monoGlow = isDark ? 'rgba(255,255,255,0.08)' : 'rgba(10,10,10,0.06)';

  return (
    <Animated.View
      pointerEvents={isReady ? 'none' : 'auto'}
      style={[styles.overlay, { backgroundColor: monoBg }, overlayStyle]}
    >
      <Canvas style={StyleSheet.absoluteFill} pointerEvents="none">
        <Rect x={0} y={0} width={width} height={height}>
          <RadialGradient
            c={vec(width * 0.5, height * 0.42)}
            r={width * 0.68}
            colors={[monoGlow, 'transparent']}
          />
        </Rect>
      </Canvas>

      <View style={styles.content}>
        <AstroXLogo size={96} variant="icon" animate tintColor={monoFg} />
        <Animated.View style={[styles.textContainer, textStyle]}>
          <Text style={[typography.display, { color: monoFg, letterSpacing: 0.5 }]}>
            AstroX
          </Text>
          <Text style={[typography.caption, { color: monoSubtle, marginTop: 4, letterSpacing: 2 }]}>
            BUSINESS SUITE
          </Text>
        </Animated.View>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  overlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 999,
    alignItems: 'center',
    justifyContent: 'center',
  },
  content: {
    alignItems: 'center',
  },
  textContainer: {
    alignItems: 'center',
    marginTop: 20,
  },
});
