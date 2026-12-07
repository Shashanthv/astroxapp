import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, { FadeInUp, FadeOutUp } from 'react-native-reanimated';
import { CheckCircle, WarningCircle, WifiSlash } from 'phosphor-react-native';
import { useAppTheme } from '../../theme/ThemeProvider';
import { radii, spacing, typography } from '../../theme/tokens';

export type BannerVariant = 'success' | 'error' | 'warning' | 'offline';

interface StatusFeedbackBannerProps {
  variant: BannerVariant;
  message: string;
}

export function StatusFeedbackBanner({ variant, message }: StatusFeedbackBannerProps) {
  const { theme, reducedMotion } = useAppTheme();

  const config = {
    success: {
      bg: theme.successSoft,
      color: theme.success,
      icon: <CheckCircle size={18} color={theme.success} weight="fill" />,
    },
    error: {
      bg: theme.dangerSoft,
      color: theme.danger,
      icon: <WarningCircle size={18} color={theme.danger} weight="fill" />,
    },
    warning: {
      bg: theme.warningSoft,
      color: theme.warning,
      icon: <WarningCircle size={18} color={theme.warning} weight="fill" />,
    },
    offline: {
      bg: theme.warningSoft,
      color: theme.warning,
      icon: <WifiSlash size={18} color={theme.warning} weight="bold" />,
    },
  }[variant];

  return (
    <Animated.View
      entering={reducedMotion ? undefined : FadeInUp.duration(220)}
      exiting={reducedMotion ? undefined : FadeOutUp.duration(180)}
      style={[
        styles.banner,
        {
          backgroundColor: config.bg,
          borderColor: config.color,
        },
      ]}
    >
      <View style={styles.icon}>{config.icon}</View>
      <Text style={[typography.bodyMedium, { color: config.color, flex: 1 }]}>{message}</Text>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: radii.md,
    borderWidth: 1,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm + 2,
    gap: spacing.sm,
  },
  icon: {
    alignItems: 'center',
    justifyContent: 'center',
  },
});
