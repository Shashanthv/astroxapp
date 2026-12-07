import React from 'react';
import type { BottomTabBarProps } from 'expo-router/build/layouts/Tabs';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Haptics from 'expo-haptics';
import Animated, { FadeIn, useAnimatedStyle, withSpring } from 'react-native-reanimated';
import {
  Briefcase,
  CalendarCheck,
  DotsNine,
  Funnel,
  House,
} from 'phosphor-react-native';
import { useAppTheme } from '../../theme/ThemeProvider';
import { radii, spacing, typography } from '../../theme/tokens';

function TabIcon({ name, focused, color }: { name: string; focused: boolean; color: string }) {
  const weight = focused ? 'fill' : 'regular';
  const size = 22;

  switch (name) {
    case 'index':
      return <House size={size} color={color} weight={weight} />;
    case 'leads':
      return <Funnel size={size} color={color} weight={weight} />;
    case 'clients':
      return <Briefcase size={size} color={color} weight={weight} />;
    case 'activities':
      return <CalendarCheck size={size} color={color} weight={weight} />;
    default:
      return <DotsNine size={size} color={color} weight={weight} />;
  }
}

function TabButton({
  label,
  routeName,
  isFocused,
  onPress,
}: {
  label: string;
  routeName: string;
  isFocused: boolean;
  onPress: () => void;
}) {
  const { theme, reducedMotion } = useAppTheme();
  const color = isFocused ? theme.brand.primary : theme.textMuted;

  const pillStyle = useAnimatedStyle(() => ({
    transform: [
      {
        scale: reducedMotion
          ? 1
          : withSpring(isFocused ? 1 : 0.9, { damping: 16, stiffness: 220 }),
      },
    ],
  }));

  return (
    <Pressable
      onPress={() => {
        Haptics.selectionAsync().catch(() => undefined);
        onPress();
      }}
      style={styles.tabItem}
    >
      <Animated.View
        style={[
          styles.iconPill,
          isFocused && { backgroundColor: theme.brand.primarySoft },
          pillStyle,
        ]}
      >
        <TabIcon name={routeName} focused={isFocused} color={color} />
      </Animated.View>
      <Text
        style={[
          typography.micro,
          { color: isFocused ? theme.textPrimary : theme.textMuted, marginTop: 3 },
        ]}
        numberOfLines={1}
      >
        {label}
      </Text>
    </Pressable>
  );
}

export function CustomTabBar({ state, descriptors, emitter, navigateToTab }: BottomTabBarProps) {
  const { theme } = useAppTheme();
  const insets = useSafeAreaInsets();

  return (
    <Animated.View
      entering={FadeIn.duration(220)}
      style={[
        styles.container,
        {
          backgroundColor: theme.tabBarBg,
          borderTopColor: theme.border,
          paddingBottom: Math.max(insets.bottom, spacing.sm),
        },
      ]}
    >
      <View style={styles.row}>
        {state.routes.map((route, index) => {
          const { options } = descriptors[route.key];
          const label =
            typeof options.tabBarLabel === 'string'
              ? options.tabBarLabel
              : options.title ?? route.name;

          const isFocused = state.index === index;
          const onPress = () => {
            const event = emitter.emit({
              type: 'tabPress',
              target: route.key,
              canPreventDefault: true,
            });
            if (!isFocused && !event.defaultPrevented) {
              navigateToTab(route.key);
            }
          };

          return (
            <TabButton
              key={route.key}
              label={label}
              routeName={route.name}
              isFocused={isFocused}
              onPress={onPress}
            />
          );
        })}
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  container: {
    borderTopWidth: 1,
    paddingTop: spacing.sm,
    paddingHorizontal: spacing.sm,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
  },
  tabItem: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 2,
  },
  iconPill: {
    paddingHorizontal: 14,
    paddingVertical: 5,
    borderRadius: radii.full,
  },
});
