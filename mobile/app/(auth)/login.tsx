import React, { useEffect, useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TurboModuleRegistry,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { zodResolver } from '@hookform/resolvers/zod';
import Animated, { FadeInDown, FadeInUp } from 'react-native-reanimated';
import { EnvelopeSimple, GoogleLogo, LockKey, Moon, Sun } from 'phosphor-react-native';
import { useAppTheme } from '../../src/theme/ThemeProvider';
import { radii, spacing, typography } from '../../src/theme/tokens';
import { authApi } from '../../src/api/authApi';
import { ApiClientError } from '../../src/api/client';
import { getDeviceId, useAuthStore } from '../../src/store/authStore';
import { useNetworkStatus } from '../../src/hooks/useNetworkStatus';
import { AstroXLogo } from '../../src/components/ui/AstroXLogo';
import { FormField } from '../../src/components/ui/FormField';
import { PrimaryButton } from '../../src/components/ui/PrimaryButton';
import { StatusFeedbackBanner } from '../../src/components/ui/StatusFeedbackBanner';
import { secureStorage } from '../../src/storage/secureStorage';

type GoogleSigninPkg = typeof import('@react-native-google-signin/google-signin');

function getGoogleSigninModule(): GoogleSigninPkg | null {
  if (!TurboModuleRegistry.get('RNGoogleSignin')) {
    return null;
  }
  return require('@react-native-google-signin/google-signin') as GoogleSigninPkg;
}

const loginSchema = z.object({
  email: z.string().trim().email('Enter a valid work email address.'),
  password: z.string().min(8, 'Password must be at least 8 characters.'),
});

type LoginFormValues = z.infer<typeof loginSchema>;

export default function LoginScreen() {
  const { theme, setPreference, reducedMotion } = useAppTheme();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const setSession = useAuthStore((s) => s.setSession);
  const { isOffline } = useNetworkStatus();

  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [googleLoading, setGoogleLoading] = useState(false);

  const googleWebClientId = process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID;

  useEffect(() => {
    if (
      googleWebClientId &&
      !googleWebClientId.startsWith('REPLACE_WITH')
    ) {
      const mod = getGoogleSigninModule();
      mod?.GoogleSignin.configure({
        webClientId: googleWebClientId,
        offlineAccess: false,
      });
    }
  }, [googleWebClientId]);

  const {
    control,
    handleSubmit,
    formState: { isSubmitting },
  } = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: '', password: '' },
  });

  const onPasswordSubmit = async (values: LoginFormValues) => {
    setErrorMessage(null);
    try {
      const result = await authApi.loginWithPassword(
        values.email,
        values.password,
        getDeviceId()
      );
      await setSession(result);
      router.replace('/(tabs)');
    } catch (err) {
      setErrorMessage(
        err instanceof ApiClientError ? err.message : 'Unable to sign in. Please try again.'
      );
    }
  };

  const onGoogleSignIn = async () => {
    setErrorMessage(null);

    if (!googleWebClientId || googleWebClientId.startsWith('REPLACE_WITH')) {
      setErrorMessage(
        'Google Sign-In requires EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID to be configured in mobile/.env and linked in an Expo development build.'
      );
      return;
    }

    const googleMod = getGoogleSigninModule();
    if (!googleMod) {
      setErrorMessage(
        'Google Sign-In native module (RNGoogleSignin) is not bundled in Expo Go. Use Email & Password in Expo Go, or run a native EAS/Android dev build.'
      );
      return;
    }

    const { GoogleSignin, statusCodes } = googleMod;
    setGoogleLoading(true);
    try {
      await GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });
      const signInResult = await GoogleSignin.signIn();
      const idToken = signInResult.data?.idToken;
      if (!idToken) {
        setErrorMessage('Google did not return an ID token. Verify Web Client ID configuration.');
        return;
      }

      const authResponse = await authApi.loginWithGoogle(idToken, getDeviceId());
      await setSession(authResponse);
      router.replace('/(tabs)');
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code;
      if (code === statusCodes.SIGN_IN_CANCELLED) {
        return;
      }
      if (code === statusCodes.IN_PROGRESS) {
        setErrorMessage('Google sign-in is already in progress.');
        return;
      }
      if (code === statusCodes.PLAY_SERVICES_NOT_AVAILABLE) {
        setErrorMessage('Google Play Services is unavailable on this device.');
        return;
      }
      const nativeMsg = err instanceof Error ? err.message : '';
      const fallbackMsg = code
        ? `Google Sign-In failed (${code})${nativeMsg ? `: ${nativeMsg}` : ''}`
        : nativeMsg || 'Google authentication failed. Ensure Google Play Services is available.';
      setErrorMessage(
        err instanceof ApiClientError ? err.message : fallbackMsg
      );
    } finally {
      setGoogleLoading(false);
    }
  };

  const toggleTheme = async () => {
    const next = theme.mode === 'dark' ? 'light' : 'dark';
    setPreference(next);
    await secureStorage.saveThemePreference(next);
  };

  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: theme.background }}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
    >
      <ScrollView
        contentContainerStyle={[
          styles.scrollContent,
          {
            paddingTop: Math.max(insets.top, spacing.lg) + 12,
            paddingBottom: Math.max(insets.bottom, spacing.xl),
          },
        ]}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.topRow}>
          <View style={[styles.badge, { backgroundColor: theme.brand.primarySoft }]}>
            <Text style={[typography.micro, { color: theme.brand.primary }]}>
              ASTROX DIGITAL MARKETING
            </Text>
          </View>
          <Pressable
            onPress={toggleTheme}
            style={[styles.themeBtn, { backgroundColor: theme.surface, borderColor: theme.border }]}
          >
            {theme.mode === 'dark' ? (
              <Sun size={18} color={theme.textPrimary} />
            ) : (
              <Moon size={18} color={theme.textPrimary} />
            )}
          </Pressable>
        </View>

        <Animated.View
          entering={reducedMotion ? undefined : FadeInUp.duration(360)}
          style={styles.hero}
        >
          <AstroXLogo size={104} variant="icon" animate />
          <Text style={[typography.display, { color: theme.textPrimary, marginTop: spacing.md }]}>
            Welcome back
          </Text>
          <Text style={[typography.body, { color: theme.textSecondary, marginTop: 6, textAlign: 'center' }]}>
            Sign in to your authorized AstroX Business Suite workspace.
          </Text>
        </Animated.View>

        <Animated.View
          entering={reducedMotion ? undefined : FadeInDown.delay(100).duration(360)}
          style={[
            styles.card,
            { backgroundColor: theme.surface, borderColor: theme.border },
          ]}
        >
          {isOffline ? (
            <View style={{ marginBottom: spacing.md }}>
              <StatusFeedbackBanner
                variant="offline"
                message="You are offline. Connect to the internet to authenticate."
              />
            </View>
          ) : null}

          {errorMessage ? (
            <View style={{ marginBottom: spacing.md }}>
              <StatusFeedbackBanner variant="error" message={errorMessage} />
            </View>
          ) : null}

          <FormField
            control={control}
            name="email"
            label="Work Email"
            placeholder="name@astroxdigital.com"
            keyboardType="email-address"
            autoCapitalize="none"
            autoCorrect={false}
            leftIcon={<EnvelopeSimple size={18} color={theme.textMuted} />}
          />

          <FormField
            control={control}
            name="password"
            label="Password"
            placeholder="Enter your password"
            isPassword
            autoCapitalize="none"
            leftIcon={<LockKey size={18} color={theme.textMuted} />}
          />

          <Pressable
            onPress={() => router.push('/(auth)/forgot-password')}
            style={styles.forgotLink}
          >
            <Text style={[typography.caption, { color: theme.brand.accent }]}>
              Forgot password?
            </Text>
          </Pressable>

          <PrimaryButton
            title="Sign In"
            onPress={handleSubmit(onPasswordSubmit)}
            loading={isSubmitting}
            disabled={isOffline || googleLoading}
          />

          <View style={styles.dividerRow}>
            <View style={[styles.dividerLine, { backgroundColor: theme.border }]} />
            <Text style={[typography.micro, { color: theme.textMuted }]}>OR CONTINUE WITH</Text>
            <View style={[styles.dividerLine, { backgroundColor: theme.border }]} />
          </View>

          <PrimaryButton
            title="Continue with Google"
            variant="outline"
            onPress={onGoogleSignIn}
            loading={googleLoading}
            disabled={isOffline || isSubmitting}
            leftIcon={<GoogleLogo size={20} color={theme.textPrimary} weight="bold" />}
          />
        </Animated.View>

        <Text style={[typography.caption, { color: theme.textMuted, textAlign: 'center', marginTop: spacing.xl }]}>
          Access is restricted to administrator-approved AstroX employees.
        </Text>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  scrollContent: {
    flexGrow: 1,
    paddingHorizontal: spacing.xl,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  badge: {
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
    borderRadius: radii.full,
  },
  themeBtn: {
    width: 38,
    height: 38,
    borderRadius: radii.full,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  hero: {
    alignItems: 'center',
    marginTop: spacing.xxl,
    marginBottom: spacing.xl,
  },
  card: {
    borderRadius: radii.xl,
    borderWidth: 1,
    padding: spacing.xl,
  },
  forgotLink: {
    alignSelf: 'flex-end',
    marginBottom: spacing.lg,
    marginTop: -4,
  },
  dividerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    marginVertical: spacing.lg,
  },
  dividerLine: {
    flex: 1,
    height: 1,
  },
});
