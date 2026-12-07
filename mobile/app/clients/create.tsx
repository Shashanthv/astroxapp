import React, { useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { zodResolver } from '@hookform/resolvers/zod';
import { ArrowLeft, Buildings, EnvelopeSimple, Globe, MapPin, Phone, Receipt, User } from 'phosphor-react-native';
import { useAppTheme } from '../../src/theme/ThemeProvider';
import { radii, spacing, typography } from '../../src/theme/tokens';
import { useAuthStore } from '../../src/store/authStore';
import { ClientStatusType } from '../../src/types/crm';
import { crmApi } from '../../src/api/crmApi';
import { ApiClientError } from '../../src/api/client';
import { FormField } from '../../src/components/ui/FormField';
import { PrimaryButton } from '../../src/components/ui/PrimaryButton';
import { StatusFeedbackBanner } from '../../src/components/ui/StatusFeedbackBanner';

const schema = z.object({
  businessName: z.string().trim().min(2, 'Business name is required.'),
  contactPerson: z.string().trim().min(2, 'Contact person is required.'),
  mobileNumber: z.string().trim().min(7, 'Mobile number is required.'),
  whatsAppNumber: z.string().optional(),
  email: z.string().trim().email('Invalid email.').optional().or(z.literal('')),
  website: z.string().optional(),
  businessAddress: z.string().optional(),
  gstNumber: z.string().optional(),
  industry: z.string().optional(),
  notes: z.string().optional(),
});

type Values = z.infer<typeof schema>;

export default function CreateClientScreen() {
  const { theme } = useAppTheme();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const queryClient = useQueryClient();
  const currentUser = useAuthStore((s) => s.user);
  const [status, setStatus] = useState<ClientStatusType>('Active');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const {
    control,
    handleSubmit,
    formState: { isSubmitting },
  } = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: {
      businessName: '',
      contactPerson: '',
      mobileNumber: '',
      whatsAppNumber: '',
      email: '',
      website: '',
      businessAddress: '',
      gstNumber: '',
      industry: '',
      notes: '',
    },
  });

  const onSubmit = async (values: Values) => {
    setErrorMessage(null);
    try {
      const created = await crmApi.createClient({
        businessName: values.businessName,
        contactPerson: values.contactPerson,
        mobileNumber: values.mobileNumber,
        whatsAppNumber: values.whatsAppNumber || null,
        email: values.email || null,
        website: values.website || null,
        businessAddress: values.businessAddress || null,
        gstNumber: values.gstNumber || null,
        industry: values.industry || null,
        assignedAccountManagerId: currentUser?.employeeId ?? null,
        status,
        notes: values.notes || null,
      });
      await queryClient.invalidateQueries({ queryKey: ['clients'] });
      await queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      router.replace(`/clients/${created.id}`);
    } catch (err) {
      setErrorMessage(err instanceof ApiClientError ? err.message : 'Unable to create client.');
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
          {
            paddingTop: Math.max(insets.top, spacing.md) + 8,
            paddingBottom: Math.max(insets.bottom, spacing.xl) + 24,
          },
        ]}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.topBar}>
          <Pressable
            onPress={() => router.back()}
            style={[styles.iconBtn, { backgroundColor: theme.surface, borderColor: theme.border }]}
          >
            <ArrowLeft size={20} color={theme.textPrimary} />
          </Pressable>
          <Text style={[typography.h1, { color: theme.textPrimary }]}>New Client</Text>
        </View>

        {errorMessage ? (
          <View style={{ marginBottom: spacing.md }}>
            <StatusFeedbackBanner variant="error" message={errorMessage} />
          </View>
        ) : null}

        <View style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.border }]}>
          <FormField
            control={control}
            name="businessName"
            label="Business Name *"
            placeholder="e.g. Horizon Realty Group"
            leftIcon={<Buildings size={18} color={theme.textMuted} />}
          />
          <FormField
            control={control}
            name="contactPerson"
            label="Primary Contact *"
            placeholder="e.g. Vikram Malhotra"
            leftIcon={<User size={18} color={theme.textMuted} />}
          />
          <FormField
            control={control}
            name="mobileNumber"
            label="Mobile Number *"
            placeholder="+91 9876543210"
            keyboardType="phone-pad"
            leftIcon={<Phone size={18} color={theme.textMuted} />}
          />
          <FormField
            control={control}
            name="whatsAppNumber"
            label="WhatsApp Number"
            placeholder="+91 9876543210"
            keyboardType="phone-pad"
            leftIcon={<Phone size={18} color={theme.textMuted} />}
          />
          <FormField
            control={control}
            name="email"
            label="Email Address"
            placeholder="accounts@client.com"
            keyboardType="email-address"
            autoCapitalize="none"
            leftIcon={<EnvelopeSimple size={18} color={theme.textMuted} />}
          />
          <FormField
            control={control}
            name="gstNumber"
            label="GST Number"
            placeholder="29ABCDE1234F1Z5"
            autoCapitalize="characters"
            leftIcon={<Receipt size={18} color={theme.textMuted} />}
          />
          <FormField
            control={control}
            name="industry"
            label="Industry"
            placeholder="e.g. Real Estate, Healthcare"
          />
          <FormField
            control={control}
            name="businessAddress"
            label="Billing / Business Address"
            placeholder="Street, City, State, PIN"
            leftIcon={<MapPin size={18} color={theme.textMuted} />}
          />
          <FormField
            control={control}
            name="website"
            label="Website"
            placeholder="https://..."
            autoCapitalize="none"
            leftIcon={<Globe size={18} color={theme.textMuted} />}
          />

          <Text style={[typography.caption, { color: theme.textSecondary, marginBottom: 6 }]}>
            Client Status
          </Text>
          <View style={styles.rowChips}>
            {(['Active', 'OnHold', 'Inactive'] as ClientStatusType[]).map((st) => {
              const active = status === st;
              return (
                <Pressable
                  key={st}
                  onPress={() => setStatus(st)}
                  style={[
                    styles.flexChip,
                    {
                      backgroundColor: active ? theme.brand.primary : theme.surfaceElevated,
                      borderColor: active ? theme.brand.primary : theme.border,
                    },
                  ]}
                >
                  <Text style={[typography.caption, { color: active ? '#FFFFFF' : theme.textSecondary }]}>{st}</Text>
                </Pressable>
              );
            })}
          </View>

          <View style={{ marginTop: spacing.md }}>
            <FormField
              control={control}
              name="notes"
              label="Internal Notes"
              placeholder="Account preferences, billing cycle, or onboarding notes"
              multiline
            />
          </View>

          <PrimaryButton title="Create Client" onPress={handleSubmit(onSubmit)} loading={isSubmitting} />
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: spacing.lg },
  topBar: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, marginBottom: spacing.lg },
  iconBtn: {
    width: 40,
    height: 40,
    borderRadius: radii.full,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  card: { borderRadius: radii.xl, borderWidth: 1, padding: spacing.xl },
  rowChips: { flexDirection: 'row', gap: spacing.sm },
  flexChip: { flex: 1, alignItems: 'center', paddingVertical: 8, borderRadius: radii.md, borderWidth: 1 },
});
