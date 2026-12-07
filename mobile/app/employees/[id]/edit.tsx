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
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { zodResolver } from '@hookform/resolvers/zod';
import { ArrowLeft, Briefcase, Buildings, Calendar, Phone, User } from 'phosphor-react-native';
import { useAppTheme } from '../../../src/theme/ThemeProvider';
import { radii, spacing, typography } from '../../../src/theme/tokens';
import { employeesApi } from '../../../src/api/employeesApi';
import { ApiClientError } from '../../../src/api/client';
import { EmployeeStatusType } from '../../../src/types/employees';
import { FormField } from '../../../src/components/ui/FormField';
import { PrimaryButton } from '../../../src/components/ui/PrimaryButton';
import { SkeletonBox } from '../../../src/components/ui/SkeletonBox';
import { StatusFeedbackBanner } from '../../../src/components/ui/StatusFeedbackBanner';

const schema = z.object({
  fullName: z.string().trim().min(2, 'Full name is required.'),
  mobileNumber: z.string().trim().min(7, 'Valid mobile number is required.'),
  designation: z.string().trim().min(2, 'Designation is required.'),
  department: z.string().trim().min(2, 'Department is required.'),
  joiningDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD format.'),
});

type Values = z.infer<typeof schema>;

export default function EditEmployeeScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const employeeId = typeof id === 'string' ? id : '';
  const { theme } = useAppTheme();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const queryClient = useQueryClient();

  const [roleName, setRoleName] = useState<'Employee' | 'Admin'>('Employee');
  const [empStatus, setEmpStatus] = useState<EmployeeStatusType>('Active');
  const [reportingManagerId, setReportingManagerId] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const { data: detail, isLoading } = useQuery({
    queryKey: ['employees', 'detail', employeeId],
    queryFn: () => employeesApi.getById(employeeId),
    enabled: Boolean(employeeId),
  });

  const { data: managersData } = useQuery({
    queryKey: ['employees', 'managers'],
    queryFn: () => employeesApi.list({ status: 'Active', pageSize: 50 }),
  });

  const {
    control,
    handleSubmit,
    reset,
    formState: { isSubmitting },
  } = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: {
      fullName: '',
      mobileNumber: '',
      designation: '',
      department: '',
      joiningDate: '',
    },
  });

  useEffect(() => {
    if (!detail) return;
    reset({
      fullName: detail.fullName,
      mobileNumber: detail.mobileNumber,
      designation: detail.designation,
      department: detail.department,
      joiningDate: detail.joiningDate,
    });
    setRoleName(detail.roles.includes('Admin') ? 'Admin' : 'Employee');
    setEmpStatus((detail.employeeStatus as EmployeeStatusType) || 'Active');
    setReportingManagerId(detail.reportingManagerId);
  }, [detail, reset]);

  const onSubmit = async (values: Values) => {
    setErrorMessage(null);
    try {
      await employeesApi.update(employeeId, {
        ...values,
        roleName,
        employeeStatus: empStatus,
        reportingManagerId,
      });
      await queryClient.invalidateQueries({ queryKey: ['employees'] });
      router.back();
    } catch (err) {
      setErrorMessage(err instanceof ApiClientError ? err.message : 'Unable to update employee.');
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
          <Text style={[typography.h1, { color: theme.textPrimary }]}>Edit Employee</Text>
        </View>

        {errorMessage ? (
          <View style={{ marginBottom: spacing.md }}>
            <StatusFeedbackBanner variant="error" message={errorMessage} />
          </View>
        ) : null}

        {isLoading ? (
          <SkeletonBox height={320} />
        ) : (
          <View style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.border }]}>
            <FormField
              control={control}
              name="fullName"
              label="Full Name"
              leftIcon={<User size={18} color={theme.textMuted} />}
            />
            <FormField
              control={control}
              name="mobileNumber"
              label="Mobile Number"
              keyboardType="phone-pad"
              leftIcon={<Phone size={18} color={theme.textMuted} />}
            />
            <FormField
              control={control}
              name="designation"
              label="Designation"
              leftIcon={<Briefcase size={18} color={theme.textMuted} />}
            />
            <FormField
              control={control}
              name="department"
              label="Department"
              leftIcon={<Buildings size={18} color={theme.textMuted} />}
            />
            <FormField
              control={control}
              name="joiningDate"
              label="Joining Date (YYYY-MM-DD)"
              leftIcon={<Calendar size={18} color={theme.textMuted} />}
            />

            <Text style={[typography.caption, { color: theme.textSecondary, marginBottom: 6 }]}>
              Role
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
              Employee Status
            </Text>
            <View style={styles.segmentRow}>
              {(['Active', 'OnLeave', 'Deactivated'] as EmployeeStatusType[]).map((st) => {
                const active = empStatus === st;
                return (
                  <Pressable
                    key={st}
                    onPress={() => setEmpStatus(st)}
                    style={[
                      styles.segmentBtn,
                      {
                        backgroundColor: active ? theme.brand.primary : theme.surfaceElevated,
                        borderColor: active ? theme.brand.primary : theme.border,
                      },
                    ]}
                  >
                    <Text style={[typography.caption, { color: active ? '#FFFFFF' : theme.textSecondary }]}>
                      {st}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            <Text style={[typography.caption, { color: theme.textSecondary, marginTop: spacing.md, marginBottom: 6 }]}>
              Reporting Manager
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
              {(managersData?.items ?? [])
                .filter((m) => m.id !== employeeId)
                .map((m) => {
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

            <PrimaryButton
              title="Save Changes"
              onPress={handleSubmit(onSubmit)}
              loading={isSubmitting}
            />
          </View>
        )}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: spacing.lg },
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
    paddingBottom: spacing.lg,
  },
  managerChip: {
    paddingHorizontal: spacing.md,
    paddingVertical: 7,
    borderRadius: radii.full,
    borderWidth: 1,
  },
});
