import React, { useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { zodResolver } from '@hookform/resolvers/zod';
import { ArrowLeft, EnvelopeSimple } from 'phosphor-react-native';
import { useAppTheme } from '../../src/theme/ThemeProvider';
import { radii, spacing, typography } from '../../src/theme/tokens';
import { authApi } from '../../src/api/authApi';
import { ApiClientError } from '../../src/api/client';
import { FormField } from '../../src/components/ui/FormField';
import { PrimaryButton } from '../../src/components/ui/PrimaryButton';
import { StatusFeedbackBanner } from '../../src/components/ui/StatusFeedbackBanner';

const schema = z.object({
  email: z.string().trim().email('Enter a valid work email address.'),
});

type Values = z.infer<typeof schema>;

export default function ForgotPasswordScreen() {
  const { theme } = useAppTheme();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const [submitted, setSubmitted] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const {
    control,
    handleSubmit,
    getValues,
    formState: { isSubmitting },
  } = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: { email: '' },
  });

  const onSubmit = async (values: Values) => {
    setErrorMessage(null);
    try {
      await authApi.forgotPassword(values.email);
      setSubmitted(true);
    } catch (err) {
      setErrorMessage(err instanceof ApiClientError ? err.message : 'Unable to submit request.');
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
          Reset your password
        </Text>
        <Text style={[typography.body, { color: theme.textSecondary, marginTop: 6, marginBottom: spacing.xl }]}>
          Enter your registered AstroX email. If your account is active, you will receive a password reset token.
        </Text>

        <View style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.border }]}>
          {submitted ? (
            <View style={{ marginBottom: spacing.md }}>
              <StatusFeedbackBanner
                variant="success"
                message="If the account exists and is active, a reset token has been dispatched."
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

          <PrimaryButton
            title="Send Reset Instructions"
            onPress={handleSubmit(onSubmit)}
            loading={isSubmitting}
          />

          <PrimaryButton
            title="I already have a reset token"
            variant="ghost"
            onPress={() =>
              router.push({
                pathname: '/(auth)/reset-password',
                params: { email: getValues('email') },
              })
            }
            style={{ marginTop: spacing.sm }}
          />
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
