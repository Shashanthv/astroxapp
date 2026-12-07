import React from 'react';
import { ActivityIndicator, Pressable, StyleProp, StyleSheet, Text, View, ViewStyle } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import * as Haptics from 'expo-haptics';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { useAppTheme } from '../../theme/ThemeProvider';
import { radii, spacing, typography } from '../../theme/tokens';

interface PrimaryButtonProps {
  title: string;
  onPress: () => void;
  loading?: boolean;
  disabled?: boolean;
  variant?: 'brand' | 'outline' | 'ghost';
  leftIcon?: React.ReactNode;
  style?: StyleProp<ViewStyle>;
}

export function PrimaryButton({
  title,
  onPress,
  loading = false,
  disabled = false,
  variant = 'brand',
  leftIcon,
  style,
}: PrimaryButtonProps) {
  const { theme, reducedMotion } = useAppTheme();
  const scale = useSharedValue(1);
  const isDisabled = disabled || loading;

  const animStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  const handlePress = () => {
    if (isDisabled) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => undefined);
    onPress();
  };

  const innerContent = (
    <View style={styles.contentRow}>
      {loading ? (
        <ActivityIndicator
          size="small"
          color={variant === 'brand' ? theme.textOnBrand : theme.brand.primary}
        />
      ) : (
        <>
          {leftIcon}
          <Text
            style={[
              typography.h3,
              {
                color:
                  variant === 'brand'
                    ? theme.textOnBrand
                    : variant === 'outline'
                    ? theme.textPrimary
                    : theme.brand.primary,
              },
            ]}
          >
            {title}
          </Text>
        </>
      )}
    </View>
  );

  return (
    <Animated.View style={[animStyle, { opacity: isDisabled ? 0.6 : 1 }, style]}>
      <Pressable
        onPress={handlePress}
        disabled={isDisabled}
        onPressIn={() => {
          if (!reducedMotion && !isDisabled) {
            scale.value = withSpring(0.97, { damping: 18, stiffness: 280 });
          }
        }}
        onPressOut={() => {
          if (!reducedMotion) {
            scale.value = withSpring(1, { damping: 18, stiffness: 280 });
          }
        }}
        style={styles.pressable}
      >
        {variant === 'brand' ? (
          <LinearGradient
            colors={[theme.brand.primary, theme.brand.primaryDark]}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={styles.buttonBase}
          >
            {innerContent}
          </LinearGradient>
        ) : (
          <View
            style={[
              styles.buttonBase,
              variant === 'outline'
                ? {
                    backgroundColor: theme.surfaceElevated,
                    borderWidth: 1,
                    borderColor: theme.border,
                  }
                : { backgroundColor: 'transparent' },
            ]}
          >
            {innerContent}
          </View>
        )}
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  pressable: {
    borderRadius: radii.md,
    overflow: 'hidden',
  },
  buttonBase: {
    minHeight: 50,
    borderRadius: radii.md,
    paddingHorizontal: spacing.xl,
    alignItems: 'center',
    justifyContent: 'center',
  },
  contentRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
  },
});
