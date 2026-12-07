import React, { useEffect, useState } from 'react';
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
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { zodResolver } from '@hookform/resolvers/zod';
import { ArrowLeft, Buildings, CurrencyInr, EnvelopeSimple, Globe, MapPin, Phone, User } from 'phosphor-react-native';
import { useAppTheme } from '../../src/theme/ThemeProvider';
import { radii, spacing, typography } from '../../src/theme/tokens';
import { useAuthStore } from '../../src/store/authStore';
import { PERMISSIONS } from '../../src/types/api';
import { LEAD_STATUSES, LeadPriorityType, LeadStatusType } from '../../src/types/crm';
import { crmApi } from '../../src/api/crmApi';
import { employeesApi } from '../../src/api/employeesApi';
import { ApiClientError } from '../../src/api/client';
import { FormField } from '../../src/components/ui/FormField';
import { PrimaryButton } from '../../src/components/ui/PrimaryButton';
import { StatusFeedbackBanner } from '../../src/components/ui/StatusFeedbackBanner';

const schema = z.object({
  businessName: z.string().trim().min(2, 'Business name is required.'),
  contactPerson: z.string().trim().min(2, 'Contact person is required.'),
  phoneNumber: z.string().trim().min(7, 'Phone number is required.'),
  whatsAppNumber: z.string().optional(),
  email: z.string().trim().email('Invalid email.').optional().or(z.literal('')),
  businessCategory: z.string().optional(),
  website: z.string().optional(),
  businessAddress: z.string().optional(),
  city: z.string().optional(),
  estimatedBudget: z.string().optional(),
  additionalNotes: z.string().optional(),
});

type Values = z.infer<typeof schema>;

export default function CreateLeadScreen() {
  const { theme } = useAppTheme();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const queryClient = useQueryClient();
  const hasPermission = useAuthStore((s) => s.hasPermission);
  const currentUser = useAuthStore((s) => s.user);
  const canAssign = hasPermission(PERMISSIONS.LEADS_ASSIGN);

  const [leadSourceId, setLeadSourceId] = useState<string>('');
  const [priority, setPriority] = useState<LeadPriorityType>('Medium');
  const [status, setStatus] = useState<LeadStatusType>('New');
  const [assignedEmployeeId, setAssignedEmployeeId] = useState<string | null>(
    currentUser?.employeeId ?? null
  );
  const [duplicateNotice, setDuplicateNotice] = useState<string | null>(null);
  const [allowDuplicate, setAllowDuplicate] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const { data: sources } = useQuery({
    queryKey: ['leads', 'sources'],
    queryFn: () => crmApi.getLeadSources(),
  });

  const { data: employees } = useQuery({
    queryKey: ['employees', 'assignable'],
    queryFn: () => employeesApi.list({ status: 'Active', pageSize: 50 }),
    enabled: canAssign,
  });

  useEffect(() => {
    if (sources && sources.length > 0 && !leadSourceId) {
      setLeadSourceId(sources[0].id);
    }
  }, [sources, leadSourceId]);

  const {
    control,
    handleSubmit,
    watch,
    formState: { isSubmitting },
  } = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: {
      businessName: '',
      contactPerson: '',
      phoneNumber: '',
      whatsAppNumber: '',
      email: '',
      businessCategory: '',
      website: '',
      businessAddress: '',
      city: '',
      estimatedBudget: '',
      additionalNotes: '',
    },
  });

  const watchedPhone = watch('phoneNumber');
  const watchedEmail = watch('email');

  const checkDuplicatesNow = async () => {
    if (!watchedPhone && !watchedEmail) return;
    try {
      const matches = await crmApi.checkLeadDuplicates({
        phoneNumber: watchedPhone || undefined,
        email: watchedEmail || undefined,
      });
      if (matches.length > 0) {
        setDuplicateNotice(
          `Potential duplicate: ${matches[0].businessName} (${matches[0].leadCode}) matched on ${matches[0].matchReason}.`
        );
      } else {
        setDuplicateNotice(null);
      }
    } catch {
      // ignore transient check failure
    }
  };

  const onSubmit = async (values: Values) => {
    setErrorMessage(null);
    if (!leadSourceId) {
      setErrorMessage('Please select a lead source.');
      return;
    }

    const parsedBudget =
      values.estimatedBudget && values.estimatedBudget.trim() !== ''
        ? Number(values.estimatedBudget)
        : null;

    if (parsedBudget !== null && (Number.isNaN(parsedBudget) || parsedBudget < 0)) {
      setErrorMessage('Estimated budget must be a positive number.');
      return;
    }

    try {
      const created = await crmApi.createLead({
        businessName: values.businessName,
        contactPerson: values.contactPerson,
        phoneNumber: values.phoneNumber,
        whatsAppNumber: values.whatsAppNumber || null,
        email: values.email || null,
        businessCategory: values.businessCategory || null,
        website: values.website || null,
        businessAddress: values.businessAddress || null,
        city: values.city || null,
        leadSourceId,
        estimatedBudget: parsedBudget,
        priority,
        assignedEmployeeId,
        status,
        additionalNotes: values.additionalNotes || null,
        ignoreDuplicateWarning: allowDuplicate,
      });
      await queryClient.invalidateQueries({ queryKey: ['leads'] });
      await queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      router.replace(`/leads/${created.id}`);
    } catch (err) {
      if (err instanceof ApiClientError && err.code === 'leads.duplicate_detected') {
        setDuplicateNotice(err.message);
        setAllowDuplicate(true);
        return;
      }
      setErrorMessage(err instanceof ApiClientError ? err.message : 'Unable to create lead.');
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
          <Text style={[typography.h1, { color: theme.textPrimary }]}>New Lead</Text>
        </View>

        {duplicateNotice ? (
          <View style={{ marginBottom: spacing.md }}>
            <StatusFeedbackBanner variant="warning" message={duplicateNotice} />
          </View>
        ) : null}

        {errorMessage ? (
          <View style={{ marginBottom: spacing.md }}>
            <StatusFeedbackBanner variant="error" message={errorMessage} />
          </View>
        ) : null}

        <View style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.border }]}>
          <FormField
            control={control}
            name="businessName"
            label="Client / Business Name *"
            placeholder="e.g. Zenith Dental Clinic"
            leftIcon={<Buildings size={18} color={theme.textMuted} />}
          />
          <FormField
            control={control}
            name="contactPerson"
            label="Contact Person *"
            placeholder="e.g. Dr. Sneha Rao"
            leftIcon={<User size={18} color={theme.textMuted} />}
          />
          <FormField
            control={control}
            name="phoneNumber"
            label="Phone Number *"
            placeholder="+91 9876543210"
            keyboardType="phone-pad"
            onBlur={checkDuplicatesNow}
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
            placeholder="contact@business.com"
            keyboardType="email-address"
            autoCapitalize="none"
            onBlur={checkDuplicatesNow}
            leftIcon={<EnvelopeSimple size={18} color={theme.textMuted} />}
          />
          <FormField
            control={control}
            name="businessCategory"
            label="Business Category"
            placeholder="e.g. Healthcare, Real Estate, Retail"
          />
          <FormField
            control={control}
            name="city"
            label="City"
            placeholder="e.g. Bengaluru"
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
          <FormField
            control={control}
            name="estimatedBudget"
            label="Estimated Budget (INR)"
            placeholder="50000"
            keyboardType="numeric"
            leftIcon={<CurrencyInr size={18} color={theme.textMuted} />}
          />

          <Text style={[typography.caption, { color: theme.textSecondary, marginBottom: 6 }]}>
            Lead Source
          </Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipScroll}>
            {(sources ?? []).map((src) => {
              const active = leadSourceId === src.id;
              return (
                <Pressable
                  key={src.id}
                  onPress={() => setLeadSourceId(src.id)}
                  style={[
                    styles.chip,
                    {
                      backgroundColor: active ? theme.brand.primary : theme.surfaceElevated,
                      borderColor: active ? theme.brand.primary : theme.border,
                    },
                  ]}
                >
                  <Text style={[typography.caption, { color: active ? '#FFFFFF' : theme.textSecondary }]}>
                    {src.name}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>

          <Text style={[typography.caption, { color: theme.textSecondary, marginTop: spacing.md, marginBottom: 6 }]}>
            Priority
          </Text>
          <View style={styles.rowChips}>
            {(['Low', 'Medium', 'High', 'Urgent'] as LeadPriorityType[]).map((p) => {
              const active = priority === p;
              return (
                <Pressable
                  key={p}
                  onPress={() => setPriority(p)}
                  style={[
                    styles.flexChip,
                    {
                      backgroundColor: active ? theme.brand.primary : theme.surfaceElevated,
                      borderColor: active ? theme.brand.primary : theme.border,
                    },
                  ]}
                >
                  <Text style={[typography.caption, { color: active ? '#FFFFFF' : theme.textSecondary }]}>{p}</Text>
                </Pressable>
              );
            })}
          </View>

          <Text style={[typography.caption, { color: theme.textSecondary, marginTop: spacing.md, marginBottom: 6 }]}>
            Initial Stage
          </Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipScroll}>
            {LEAD_STATUSES.map((st) => {
              const active = status === st;
              return (
                <Pressable
                  key={st}
                  onPress={() => setStatus(st)}
                  style={[
                    styles.chip,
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
          </ScrollView>

          {canAssign ? (
            <>
              <Text style={[typography.caption, { color: theme.textSecondary, marginTop: spacing.md, marginBottom: 6 }]}>
                Assign To
              </Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipScroll}>
                {(employees?.items ?? []).map((emp) => {
                  const active = assignedEmployeeId === emp.id;
                  return (
                    <Pressable
                      key={emp.id}
                      onPress={() => setAssignedEmployeeId(emp.id)}
                      style={[
                        styles.chip,
                        {
                          backgroundColor: active ? theme.brand.primary : theme.surfaceElevated,
                          borderColor: active ? theme.brand.primary : theme.border,
                        },
                      ]}
                    >
                      <Text style={[typography.caption, { color: active ? '#FFFFFF' : theme.textSecondary }]}>
                        {emp.fullName}
                      </Text>
                    </Pressable>
                  );
                })}
              </ScrollView>
            </>
          ) : null}

          <FormField
            control={control}
            name="additionalNotes"
            label="Additional Notes"
            placeholder="Discovery details, requirements, or context..."
            multiline
          />

          <PrimaryButton
            title={allowDuplicate ? 'Create Lead Anyway' : 'Create Lead'}
            onPress={handleSubmit(onSubmit)}
            loading={isSubmitting}
          />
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
  chipScroll: { gap: spacing.sm, paddingBottom: spacing.xs },
  chip: { paddingHorizontal: spacing.md, paddingVertical: 7, borderRadius: radii.full, borderWidth: 1 },
  rowChips: { flexDirection: 'row', gap: spacing.sm },
  flexChip: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 8,
    borderRadius: radii.md,
    borderWidth: 1,
  },
});
