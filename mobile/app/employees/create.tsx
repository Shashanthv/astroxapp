import React, { useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { zodResolver } from '@hookform/resolvers/zod';
import { ArrowLeft, Briefcase, Buildings, Calendar, EnvelopeSimple, LockKey, Phone, User } from 'phosphor-react-native';
import { useAppTheme } from '../../src/theme/ThemeProvider';
import { radii, spacing, typography } from '../../src/theme/tokens';
import { employeesApi } from '../../src/api/employeesApi';
import { ApiClientError } from '../../src/api/client';
import { FormField } from '../../src/components/ui/FormField';
import { PrimaryButton } from '../../src/components/ui/PrimaryButton';
import { StatusFeedbackBanner } from '../../src/components/ui/StatusFeedbackBanner';
import { DatePickerField } from '../../src/components/ui/DatePickerField';

const schema = z.object({
  fullName: z.string().trim().min(2, 'Full name is required.'),
  email: z.string().trim().email('Valid email is required.'),
  mobileNumber: z.string().trim().min(7, 'Valid mobile number is required.'),
  designation: z.string().trim().min(2, 'Designation is required.'),
  department: z.string().trim().min(2, 'Department is required.'),
  joiningDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD format.'),
  initialPassword: z
    .string()
    .min(10, 'Minimum 10 characters.')
    .regex(/[A-Z]/, 'Include an uppercase letter.')
    .regex(/[a-z]/, 'Include a lowercase letter.')
    .regex(/[0-9]/, 'Include a digit.')
    .regex(/[^a-zA-Z0-9]/, 'Include a special character.'),
});

type Values = z.infer<typeof schema>;

export default function CreateEmployeeScreen() {
  const { theme } = useAppTheme();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const queryClient = useQueryClient();

  const [roleName, setRoleName] = useState<'Employee' | 'Admin'>('Employee');
  const [reportingManagerId, setReportingManagerId] = useState<string | null>(null);
  const [activateImmediately, setActivateImmediately] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const { data: managersData } = useQuery({
    queryKey: ['employees', 'managers'],
    queryFn: () => employeesApi.list({ status: 'Active', pageSize: 50 }),
  });

  const todayStr = new Date().toISOString().slice(0, 10);

  const {
    control,
    handleSubmit,
    watch,
    setValue,
    formState: { isSubmitting },
  } = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: {
      fullName: '',
      email: '',
      mobileNumber: '',
      designation: '',
      department: '',
      joiningDate: todayStr,
      initialPassword: '',
    },
  });

  const onSubmit = async (values: Values) => {
    setErrorMessage(null);
    try {
      const created = await employeesApi.create({
        ...values,
        roleName,
        reportingManagerId,
        activateImmediately,
      });
      await queryClient.invalidateQueries({ queryKey: ['employees'] });
      router.replace(`/employees/${created.id}`);
    } catch (err) {
      setErrorMessage(err instanceof ApiClientError ? err.message : 'Unable to create employee.');
    }
  };

  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: theme.background }}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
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
          <Text style={[typography.h1, { color: theme.textPrimary }]}>New Employee</Text>
        </View>

        {errorMessage ? (
          <View style={{ marginBottom: spacing.md }}>
            <StatusFeedbackBanner variant="error" message={errorMessage} />
          </View>
        ) : null}

        <View style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.border }]}>
          <FormField
            control={control}
            name="fullName"
            label="Full Name"
            placeholder="e.g. Aarav Sharma"
            leftIcon={<User size={18} color={theme.textMuted} />}
          />
          <FormField
            control={control}
            name="email"
            label="Work Email"
            placeholder="aarav@astroxdigital.com"
            keyboardType="email-address"
            autoCapitalize="none"
            leftIcon={<EnvelopeSimple size={18} color={theme.textMuted} />}
          />
          <FormField
            control={control}
            name="mobileNumber"
            label="Mobile Number"
            placeholder="+91 9876543210"
            keyboardType="phone-pad"
            leftIcon={<Phone size={18} color={theme.textMuted} />}
          />
          <Text style={[typography.micro, { color: theme.textMuted, marginBottom: 4 }]}>
            QUICK ROLE PRESETS
          </Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6, marginBottom: spacing.sm }}>
            {[
              { des: 'Field Work', dept: 'Field Operations' },
              { des: 'Web Developer', dept: 'Engineering' },
              { des: 'Telecalling', dept: 'Sales' },
              { des: 'Social Media Manager', dept: 'Social Media' },
              { des: 'Graphic Designer', dept: 'Design' },
              { des: 'Video Editor', dept: 'Production' },
              { des: 'Influencer Manager', dept: 'Influencer Marketing' },
            ].map((preset) => (
              <Pressable
                key={preset.des}
                onPress={() => {
                  setValue('designation', preset.des);
                  setValue('department', preset.dept);
                }}
                style={[styles.chip, { backgroundColor: theme.surfaceMuted, borderColor: theme.border }]}
              >
                <Text style={[typography.micro, { color: theme.textPrimary }]}>{preset.des}</Text>
              </Pressable>
            ))}
          </ScrollView>
          <FormField
            control={control}
            name="designation"
            label="Designation"
            placeholder="e.g. Web Developer"
            leftIcon={<Briefcase size={18} color={theme.textMuted} />}
          />
          <FormField
            control={control}
            name="department"
            label="Department"
            placeholder="e.g. Engineering"
            leftIcon={<Buildings size={18} color={theme.textMuted} />}
          />
          <View style={{ marginBottom: spacing.md }}>
            <DatePickerField
              label="Joining Date"
              value={watch('joiningDate')}
              onChange={(d) => setValue('joiningDate', d)}
            />
          </View>
          <FormField
            control={control}
            name="initialPassword"
            label="Initial Password"
            placeholder="Min 10 chars, mixed case, digit & symbol"
            isPassword
            autoCapitalize="none"
            leftIcon={<LockKey size={18} color={theme.textMuted} />}
          />

          <Text style={[typography.caption, { color: theme.textSecondary, marginBottom: 6 }]}>
            System Role
          </Text>
          <View style={styles.segmentRow}>
            {(['Employee', 'Admin'] as const).map((r) => {
              const active = roleName === r;
              return (
                <Pressable
                  key={r}
                  onPress={() => setRoleName(r)}
                  style={[
                    styles.segmentBtn,
                    {
                      backgroundColor: active ? theme.brand.primary : theme.surfaceElevated,
                      borderColor: active ? theme.brand.primary : theme.border,
                    },
                  ]}
                >
                  <Text style={[typography.bodyMedium, { color: active ? '#FFFFFF' : theme.textSecondary }]}>
                    {r}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <Text style={[typography.caption, { color: theme.textSecondary, marginTop: spacing.md, marginBottom: 6 }]}>
            Reporting Manager (Optional)
          </Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.managerRow}>
            <Pressable
              onPress={() => setReportingManagerId(null)}
              style={[
                styles.managerChip,
                {
                  backgroundColor: reportingManagerId === null ? theme.brand.primary : theme.surfaceElevated,
                  borderColor: reportingManagerId === null ? theme.brand.primary : theme.border,
                },
              ]}
            >
              <Text style={[typography.caption, { color: reportingManagerId === null ? '#FFFFFF' : theme.textSecondary }]}>
                None
              </Text>
            </Pressable>
            {(managersData?.items ?? []).map((m) => {
              const selected = reportingManagerId === m.id;
              return (
                <Pressable
                  key={m.id}
                  onPress={() => setReportingManagerId(m.id)}
                  style={[
                    styles.managerChip,
                    {
                      backgroundColor: selected ? theme.brand.primary : theme.surfaceElevated,
                      borderColor: selected ? theme.brand.primary : theme.border,
                    },
                  ]}
                >
                  <Text style={[typography.caption, { color: selected ? '#FFFFFF' : theme.textSecondary }]}>
                    {m.fullName}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>

          <View style={styles.switchRow}>
            <View style={{ flex: 1 }}>
              <Text style={[typography.bodyMedium, { color: theme.textPrimary }]}>
                Activate Account Immediately
              </Text>
              <Text style={[typography.caption, { color: theme.textMuted }]}>
                Disable to keep account in Pending Approval
              </Text>
            </View>
            <Switch
              value={activateImmediately}
              onValueChange={setActivateImmediately}
              trackColor={{ false: theme.border, true: theme.brand.primary }}
            />
          </View>

          <PrimaryButton
            title="Create Employee"
            onPress={handleSubmit(onSubmit)}
            loading={isSubmitting}
          />
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  content: {
    paddingHorizontal: spacing.lg,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    marginBottom: spacing.lg,
  },
  iconBtn: {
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
  segmentRow: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  segmentBtn: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: spacing.sm + 2,
    borderRadius: radii.md,
    borderWidth: 1,
  },
  managerRow: {
    gap: spacing.sm,
    paddingBottom: spacing.md,
  },
  managerChip: {
    paddingHorizontal: spacing.md,
    paddingVertical: 7,
    borderRadius: radii.full,
    borderWidth: 1,
  },
  chip: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: radii.full,
    borderWidth: 1,
  },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.lg,
    gap: spacing.md,
  },
});
