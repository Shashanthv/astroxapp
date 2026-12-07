import React, { useCallback, useEffect, useState } from 'react';
import { Text, TextStyle } from 'react-native';
import {
  Easing,
  runOnJS,
  useAnimatedReaction,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { useAppTheme } from '../../theme/ThemeProvider';

interface AnimatedCounterProps {
  value: number;
  isCurrency?: boolean;
  style?: TextStyle | TextStyle[];
  durationMs?: number;
}

export function formatCounterValue(val: number, isCurrency: boolean): string {
  if (isCurrency) {
    return `₹${Math.round(val).toLocaleString('en-IN')}`;
  }
  return Math.round(val).toLocaleString('en-IN');
}

export function AnimatedCounter({
  value,
  isCurrency = false,
  style,
  durationMs = 700,
}: AnimatedCounterProps) {
  const { reducedMotion } = useAppTheme();
  const [display, setDisplay] = useState(() => formatCounterValue(value, isCurrency));
  const animatedVal = useSharedValue(reducedMotion ? value : 0);

  useEffect(() => {
    if (reducedMotion) {
      animatedVal.value = value;
      setDisplay(formatCounterValue(value, isCurrency));
      return;
    }

    animatedVal.value = withTiming(value, {
      duration: durationMs,
      easing: Easing.out(Easing.cubic),
    });
  }, [value, isCurrency, durationMs, reducedMotion, animatedVal]);

  const updateDisplay = useCallback(
    (num: number) => {
      setDisplay(formatCounterValue(num, isCurrency));
    },
    [isCurrency]
  );

  useAnimatedReaction(
    () => Math.round(animatedVal.value),
    (current, prev) => {
      if (current !== prev) {
        runOnJS(updateDisplay)(current);
      }
    },
    [updateDisplay]
  );

  return <Text style={style}>{display}</Text>;
}
