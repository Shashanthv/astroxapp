import React, { useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { zodResolver } from '@hookform/resolvers/zod';
import { ArrowLeft, EnvelopeSimple, Key, LockKey } from 'phosphor-react-native';
import { useAppTheme } from '../../src/theme/ThemeProvider';
import { radii, spacing, typography } from '../../src/theme/tokens';
import { authApi } from '../../src/api/authApi';
import { ApiClientError } from '../../src/api/client';
import { FormField } from '../../src/components/ui/FormField';
import { PrimaryButton } from '../../src/components/ui/PrimaryButton';
import { StatusFeedbackBanner } from '../../src/components/ui/StatusFeedbackBanner';

const schema = z.object({
  email: z.string().trim().email('Enter a valid email address.'),
  token: z.string().trim().min(16, 'Enter the reset token provided.'),
  newPassword: z
    .string()
    .min(10, 'Password must be at least 10 characters.')
    .regex(/[A-Z]/, 'Must contain an uppercase letter.')
    .regex(/[a-z]/, 'Must contain a lowercase letter.')
    .regex(/[0-9]/, 'Must contain a digit.')
    .regex(/[^a-zA-Z0-9]/, 'Must contain a special character.'),
});

type Values = z.infer<typeof schema>;

export default function ResetPasswordScreen() {
  const { theme } = useAppTheme();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const params = useLocalSearchParams<{ email?: string }>();
  const [success, setSuccess] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const {
    control,
    handleSubmit,
    formState: { isSubmitting },
  } = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: {
      email: typeof params.email === 'string' ? params.email : '',
      token: '',
      newPassword: '',
    },
  });

  const onSubmit = async (values: Values) => {
    setErrorMessage(null);
    try {
      await authApi.resetPassword(values.email, values.token, values.newPassword);
      setSuccess(true);
    } catch (err) {
      setErrorMessage(err instanceof ApiClientError ? err.message : 'Unable to reset password.');
    }
  };

  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: theme.background }}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView
        contentContainerStyle={[
          styles.content,
          { paddingTop: Math.max(insets.top, spacing.lg) + 8 },
        ]}
        keyboardShouldPersistTaps="handled"
      >
        <Pressable
          onPress={() => router.back()}
          style={[styles.backBtn, { backgroundColor: theme.surface, borderColor: theme.border }]}
        >
          <ArrowLeft size={20} color={theme.textPrimary} />
        </Pressable>

        <Text style={[typography.h1, { color: theme.textPrimary, marginTop: spacing.xl }]}>
          Create new password
        </Text>
        <Text style={[typography.body, { color: theme.textSecondary, marginTop: 6, marginBottom: spacing.xl }]}>
          Resetting your password revokes all active sessions across devices.
        </Text>

        <View style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.border }]}>
          {success ? (
            <View style={{ marginBottom: spacing.md }}>
              <StatusFeedbackBanner
                variant="success"
                message="Password updated successfully. You can now sign in with your new password."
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
            leftIcon={<EnvelopeSimple size={18} color={theme.textMuted} />}
          />

          <FormField
            control={control}
            name="token"
            label="Reset Token"
            placeholder="Paste reset token"
            autoCapitalize="none"
            leftIcon={<Key size={18} color={theme.textMuted} />}
          />

          <FormField
            control={control}
            name="newPassword"
            label="New Password"
            placeholder="Minimum 10 chars, mixed case, digit & symbol"
            isPassword
            autoCapitalize="none"
            leftIcon={<LockKey size={18} color={theme.textMuted} />}
          />

          {success ? (
            <PrimaryButton title="Back to Sign In" onPress={() => router.replace('/(auth)/login')} />
          ) : (
            <PrimaryButton
              title="Reset Password"
              onPress={handleSubmit(onSubmit)}
              loading={isSubmitting}
            />
          )}
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  content: {
    flexGrow: 1,
    paddingHorizontal: spacing.xl,
  },
  backBtn: {
    width: 40,
    height: 40,
    borderRadius: radii.full,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  card: {
    borderRadius: radii.xl,
    borderWidth: 1,
    padding: spacing.xl,
  },
});
