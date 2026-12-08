import React, { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import { Stack, useRouter, useSegments } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ThemeProvider, useAppTheme } from '../src/theme/ThemeProvider';
import { useAuthStore } from '../src/store/authStore';
import { secureStorage } from '../src/storage/secureStorage';
import { AnimatedSplashOverlay } from '../src/components/ui/AnimatedSplashOverlay';
import { CompulsoryUpdateModal } from '../src/components/ui/CompulsoryUpdateModal';
import { ThemePreference } from '../src/theme/ThemeProvider';
import { reportsApi } from '../src/api/reportsApi';
import { configureAndroidNotificationChannels } from '../src/utils/notifications';

SplashScreen.preventAutoHideAsync().catch(() => undefined);

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      staleTime: 30_000,
      gcTime: 1000 * 60 * 60 * 24,
    },
  },
});

function RootNavigator() {
  const { theme, setPreference, setBrandConfig } = useAppTheme();
  const router = useRouter();
  const segments = useSegments();
  const { isHydrated, isAuthenticated, bootstrapSession } = useAuthStore();

  useEffect(() => {
    (async () => {
      const savedTheme = await secureStorage.getThemePreference();
      if (savedTheme === 'light' || savedTheme === 'dark' || savedTheme === 'system') {
        setPreference(savedTheme as ThemePreference);
      }
      await configureAndroidNotificationChannels().catch(() => undefined);
      await bootstrapSession();
      await SplashScreen.hideAsync().catch(() => undefined);
    })();
  }, [bootstrapSession, setPreference]);

  useEffect(() => {
    if (!isAuthenticated) return;
    reportsApi
      .getCompanySettings()
      .then((cfg) => {
        if (!cfg) return;
        const primary = typeof cfg.brandPrimaryColor === 'string' ? cfg.brandPrimaryColor : undefined;
        const accent = typeof cfg.brandAccentColor === 'string' ? cfg.brandAccentColor : undefined;
        if (primary || accent) {
          setBrandConfig({
            ...(primary ? { primary } : {}),
            ...(accent ? { accent } : {}),
          });
        }
      })
      .catch(() => undefined);
  }, [isAuthenticated, setBrandConfig]);

  useEffect(() => {
    if (!isHydrated) return;

    const inAuthGroup = segments[0] === '(auth)';
    if (!isAuthenticated && !inAuthGroup) {
      router.replace('/(auth)/login');
    } else if (isAuthenticated && inAuthGroup) {
      router.replace('/(tabs)');
    }
  }, [isHydrated, isAuthenticated, segments, router]);

  return (
    <View style={[styles.root, { backgroundColor: theme.background }]}>
      <StatusBar style={theme.mode === 'dark' ? 'light' : 'dark'} />
      <Stack
        screenOptions={{
          headerShown: false,
          animation: 'fade',
          contentStyle: { backgroundColor: theme.background },
        }}
      >
        <Stack.Screen name="index" />
        <Stack.Screen name="(auth)" />
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="employees/index" options={{ animation: 'slide_from_right' }} />
        <Stack.Screen name="employees/create" options={{ animation: 'slide_from_bottom' }} />
        <Stack.Screen name="employees/[id]" options={{ animation: 'slide_from_right' }} />
        <Stack.Screen name="employees/[id]/edit" options={{ animation: 'slide_from_bottom' }} />
        <Stack.Screen name="employees/[id]/permissions" options={{ animation: 'slide_from_right' }} />
        <Stack.Screen name="leads/create" options={{ animation: 'slide_from_bottom' }} />
        <Stack.Screen name="leads/[id]" options={{ animation: 'slide_from_right' }} />
        <Stack.Screen name="clients/create" options={{ animation: 'slide_from_bottom' }} />
        <Stack.Screen name="clients/[id]" options={{ animation: 'slide_from_right' }} />
        <Stack.Screen name="services/index" options={{ animation: 'slide_from_right' }} />
        <Stack.Screen name="services/create" options={{ animation: 'slide_from_bottom' }} />
        <Stack.Screen name="quotations/index" options={{ animation: 'slide_from_right' }} />
        <Stack.Screen name="quotations/create" options={{ animation: 'slide_from_bottom' }} />
        <Stack.Screen name="quotations/[id]" options={{ animation: 'slide_from_right' }} />
        <Stack.Screen name="invoices/index" options={{ animation: 'slide_from_right' }} />
        <Stack.Screen name="invoices/create" options={{ animation: 'slide_from_bottom' }} />
        <Stack.Screen name="invoices/[id]" options={{ animation: 'slide_from_right' }} />
        <Stack.Screen name="meetings/index" options={{ animation: 'slide_from_right' }} />
        <Stack.Screen name="meetings/create" options={{ animation: 'slide_from_bottom' }} />
        <Stack.Screen name="meetings/[id]" options={{ animation: 'slide_from_right' }} />
        <Stack.Screen name="reminders/index" options={{ animation: 'slide_from_right' }} />
        <Stack.Screen name="tasks/index" options={{ animation: 'slide_from_right' }} />
        <Stack.Screen name="tasks/create" options={{ animation: 'slide_from_bottom' }} />
        <Stack.Screen name="tasks/[id]" options={{ animation: 'slide_from_right' }} />
        <Stack.Screen name="influencers/index" options={{ animation: 'slide_from_right' }} />
        <Stack.Screen name="influencers/create" options={{ animation: 'slide_from_bottom' }} />
        <Stack.Screen name="influencers/[id]" options={{ animation: 'slide_from_right' }} />
        <Stack.Screen name="notifications/index" options={{ animation: 'slide_from_right' }} />
        <Stack.Screen name="documents/index" options={{ animation: 'slide_from_right' }} />
        <Stack.Screen name="reports/index" options={{ animation: 'slide_from_right' }} />
        <Stack.Screen name="settings/index" options={{ animation: 'slide_from_right' }} />
        <Stack.Screen name="settings/activity-logs" options={{ animation: 'slide_from_right' }} />
      </Stack>
      <AnimatedSplashOverlay isReady={isHydrated} />
      <CompulsoryUpdateModal />
    </View>
  );
}

export default function RootLayout() {
  return (
    <GestureHandlerRootView style={styles.root}>
      <SafeAreaProvider>
        <QueryClientProvider client={queryClient}>
          <ThemeProvider>
            <RootNavigator />
          </ThemeProvider>
        </QueryClientProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
});
