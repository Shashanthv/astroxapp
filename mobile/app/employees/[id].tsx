import React, { useState } from 'react';
import {
  Alert,
  Modal,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft,
  Key,
  PencilSimple,
  Power,
  ShieldCheck,
  UserCircle,
  X,
} from 'phosphor-react-native';
import { useAppTheme } from '../../src/theme/ThemeProvider';
import { radii, spacing, typography } from '../../src/theme/tokens';
import { useAuthStore } from '../../src/store/authStore';
import { PERMISSIONS } from '../../src/types/api';
import { AccountStatusType, EmployeeStatusType } from '../../src/types/employees';
import { employeesApi } from '../../src/api/employeesApi';
import { ApiClientError } from '../../src/api/client';
import { GlassCard } from '../../src/components/ui/GlassCard';
import { SkeletonBox } from '../../src/components/ui/SkeletonBox';
import { StatusFeedbackBanner } from '../../src/components/ui/StatusFeedbackBanner';
import { PrimaryButton } from '../../src/components/ui/PrimaryButton';
import { AnimatedCounter } from '../../src/components/ui/AnimatedCounter';

type ActivityTab = 'overview' | 'leads' | 'clients' | 'tasks' | 'meetings' | 'audit';

export default function EmployeeDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const employeeId = typeof id === 'string' ? id : '';
  const { theme } = useAppTheme();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const queryClient = useQueryClient();

  const currentUser = useAuthStore((s) => s.user);
  const hasPermission = useAuthStore((s) => s.hasPermission);

  const canManage = hasPermission(PERMISSIONS.EMPLOYEES_MANAGE);
  const canManageRoles = hasPermission(PERMISSIONS.ROLES_MANAGE);
  const canViewActivity =
    canManage ||
    hasPermission(PERMISSIONS.REPORTS_VIEW_PERFORMANCE) ||
    currentUser?.employeeId === employeeId;

  const [tab, setTab] = useState<ActivityTab>('overview');
  const [feedback, setFeedback] = useState<{ variant: 'success' | 'error'; msg: string } | null>(null);
  const [resetModalOpen, setResetModalOpen] = useState(false);
  const [tempPassword, setTempPassword] = useState('');
  const [actionLoading, setActionLoading] = useState(false);

  const {
    data: detail,
    isLoading,
    isFetching,
    error,
    refetch,
  } = useQuery({
    queryKey: ['employees', 'detail', employeeId],
    queryFn: () => employeesApi.getById(employeeId),
    enabled: Boolean(employeeId),
  });

  const { data: activity, refetch: refetchActivity } = useQuery({
    queryKey: ['employees', 'activity', employeeId],
    queryFn: () => employeesApi.getActivity(employeeId),
    enabled: Boolean(employeeId) && canViewActivity,
  });

  const handleStatusChange = (
    accountStatus: AccountStatusType,
    employeeStatus: EmployeeStatusType,
    label: string
  ) => {
    Alert.alert(
      `${label} Employee`,
      `Are you sure you want to set ${detail?.fullName} to ${label}?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: label,
          style: accountStatus === 'Active' ? 'default' : 'destructive',
          onPress: async () => {
            setActionLoading(true);
            setFeedback(null);
            try {
              await employeesApi.changeStatus(employeeId, {
                accountStatus,
                employeeStatus,
                reason: `Updated by admin via mobile app (${label})`,
              });
              await queryClient.invalidateQueries({ queryKey: ['employees'] });
              setFeedback({ variant: 'success', msg: `Account updated to ${label}.` });
            } catch (err) {
              setFeedback({
                variant: 'error',
                msg: err instanceof ApiClientError ? err.message : 'Status update failed.',
              });
            } finally {
              setActionLoading(false);
            }
          },
        },
      ]
    );
  };

  const handleResetAccess = async () => {
    if (tempPassword.length < 10) {
      setFeedback({
        variant: 'error',
        msg: 'Temporary password must be at least 10 characters with mixed case, digit, and symbol.',
      });
      return;
    }

    setActionLoading(true);
    setFeedback(null);
    try {
      await employeesApi.resetAccess(employeeId, tempPassword, true);
      setResetModalOpen(false);
      setTempPassword('');
      setFeedback({
        variant: 'success',
        msg: 'Credentials reset and active sessions revoked.',
      });
    } catch (err) {
      setFeedback({
        variant: 'error',
        msg: err instanceof ApiClientError ? err.message : 'Unable to reset access.',
      });
    } finally {
      setActionLoading(false);
    }
  };

  const isSuspendedOrDeactivated =
    detail?.accountStatus === 'Suspended' ||
    detail?.accountStatus === 'Deactivated' ||
    detail?.employeeStatus === 'Deactivated';

  return (
    <View style={{ flex: 1, backgroundColor: theme.background }}>
      <ScrollView
        contentContainerStyle={[
          styles.content,
          {
            paddingTop: Math.max(insets.top, spacing.md) + 8,
            paddingBottom: Math.max(insets.bottom, spacing.xl) + 24,
          },
        ]}
        refreshControl={
          <RefreshControl
            refreshing={isFetching && !isLoading}
            onRefresh={() => {
              void refetch();
              if (canViewActivity) void refetchActivity();
            }}
            tintColor={theme.brand.primary}
          />
        }
      >
        <View style={styles.topBar}>
          <Pressable
            onPress={() => router.back()}
            style={[styles.iconBtn, { backgroundColor: theme.surface, borderColor: theme.border }]}
          >
            <ArrowLeft size={20} color={theme.textPrimary} />
          </Pressable>
          <Text style={[typography.h1, { color: theme.textPrimary, flex: 1 }]} numberOfLines={1}>
            Employee Profile
          </Text>
          {canManage && detail ? (
            <Pressable
              onPress={() => router.push(`/employees/${detail.id}/edit`)}
              style={[styles.iconBtn, { backgroundColor: theme.surface, borderColor: theme.border }]}
            >
              <PencilSimple size={18} color={theme.brand.primary} />
            </Pressable>
          ) : null}
        </View>

        {feedback ? (
          <View style={{ marginBottom: spacing.md }}>
            <StatusFeedbackBanner variant={feedback.variant} message={feedback.msg} />
          </View>
        ) : null}

        {error ? (
          <StatusFeedbackBanner
            variant="error"
            message={(error as Error).message || 'Failed to load employee profile.'}
          />
        ) : isLoading || !detail ? (
          <View style={{ gap: spacing.md }}>
            <SkeletonBox height={150} />
            <SkeletonBox height={110} />
          </View>
        ) : (
          <>
            {/* Profile Card */}
            <GlassCard style={{ marginBottom: spacing.md }}>
              <View style={styles.profileHeader}>
                <View style={[styles.avatar, { backgroundColor: theme.brand.primarySoft }]}>
                  <UserCircle size={40} color={theme.brand.primary} weight="duotone" />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={[typography.h2, { color: theme.textPrimary }]}>{detail.fullName}</Text>
                  <Text style={[typography.body, { color: theme.textSecondary }]}>
                    {detail.designation} • {detail.department}
                  </Text>
                  <Text style={[typography.micro, { color: theme.brand.accent, marginTop: 4 }]}>
                    {detail.employeeCode} • {detail.roles.join(', ')}
                  </Text>
                </View>
              </View>

              <View style={[styles.metaGrid, { borderTopColor: theme.borderSubtle }]}>
                <View style={styles.metaRow}>
                  <Text style={[typography.caption, { color: theme.textMuted }]}>Email</Text>
                  <Text style={[typography.caption, { color: theme.textPrimary }]}>{detail.email}</Text>
                </View>
                <View style={styles.metaRow}>
                  <Text style={[typography.caption, { color: theme.textMuted }]}>Mobile</Text>
                  <Text style={[typography.caption, { color: theme.textPrimary }]}>{detail.mobileNumber}</Text>
                </View>
                <View style={styles.metaRow}>
                  <Text style={[typography.caption, { color: theme.textMuted }]}>Status</Text>
                  <Text
                    style={[
                      typography.caption,
                      { color: isSuspendedOrDeactivated ? theme.danger : theme.success },
                    ]}
                  >
                    {detail.employeeStatus} ({detail.accountStatus})
                  </Text>
                </View>
                <View style={styles.metaRow}>
                  <Text style={[typography.caption, { color: theme.textMuted }]}>Joined</Text>
                  <Text style={[typography.caption, { color: theme.textPrimary }]}>{detail.joiningDate}</Text>
                </View>
                {detail.reportingManagerName ? (
                  <View style={styles.metaRow}>
                    <Text style={[typography.caption, { color: theme.textMuted }]}>Reports To</Text>
                    <Text style={[typography.caption, { color: theme.textPrimary }]}>
                      {detail.reportingManagerName}
                    </Text>
                  </View>
                ) : null}
              </View>

              {canManage || canManageRoles ? (
                <View style={styles.adminActionRow}>
                  {canManageRoles ? (
                    <Pressable
                      onPress={() => router.push(`/employees/${detail.id}/permissions`)}
                      style={[
                        styles.actionChip,
                        { backgroundColor: theme.brand.primarySoft, borderColor: theme.brand.primary },
                      ]}
                    >
                      <ShieldCheck size={16} color={theme.brand.primary} weight="bold" />
                      <Text style={[typography.caption, { color: theme.brand.primary }]}>
                        Permissions
                      </Text>
                    </Pressable>
                  ) : null}

                  {canManage ? (
                    <Pressable
                      onPress={() => setResetModalOpen(true)}
                      style={[
                        styles.actionChip,
                        { backgroundColor: theme.surfaceMuted, borderColor: theme.border },
                      ]}
                    >
                      <Key size={16} color={theme.textPrimary} />
                      <Text style={[typography.caption, { color: theme.textPrimary }]}>
                        Reset Access
                      </Text>
                    </Pressable>
                  ) : null}

                  {canManage ? (
                    isSuspendedOrDeactivated ? (
                      <Pressable
                        onPress={() => handleStatusChange('Active', 'Active', 'Activate')}
                        disabled={actionLoading}
                        style={[
                          styles.actionChip,
                          { backgroundColor: theme.successSoft, borderColor: theme.success },
                        ]}
                      >
                        <Power size={16} color={theme.success} />
                        <Text style={[typography.caption, { color: theme.success }]}>Activate</Text>
                      </Pressable>
                    ) : (
                      <Pressable
                        onPress={() => handleStatusChange('Deactivated', 'Deactivated', 'Deactivate')}
                        disabled={actionLoading}
                        style={[
                          styles.actionChip,
                          { backgroundColor: theme.dangerSoft, borderColor: theme.danger },
                        ]}
                      >
                        <Power size={16} color={theme.danger} />
                        <Text style={[typography.caption, { color: theme.danger }]}>Deactivate</Text>
                      </Pressable>
                    )
                  ) : null}
                </View>
              ) : null}
            </GlassCard>

            {/* Activity Dashboard */}
            {canViewActivity && activity ? (
              <>
                <Text style={[typography.h2, { color: theme.textPrimary, marginBottom: spacing.sm }]}>
                  Activity Dashboard
                </Text>

                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.tabRow}
                >
                  {(
                    [
                      ['overview', 'Overview'],
                      ['leads', `Leads (${activity.assignedLeadsCount})`],
                      ['clients', `Clients (${activity.assignedClientsCount})`],
                      ['tasks', `Tasks (${activity.pendingTasksCount + activity.completedTasksCount})`],
                      ['meetings', `Meetings (${activity.meetingsCount})`],
                      ...(activity.recentActivities.length > 0 ? [['audit', 'Audit Logs']] : []),
                    ] as [ActivityTab, string][]
                  ).map(([key, label]) => {
                    const active = tab === key;
                    return (
                      <Pressable
                        key={key}
                        onPress={() => setTab(key)}
                        style={[
                          styles.tabChip,
                          {
                            backgroundColor: active ? theme.brand.primary : theme.surface,
                            borderColor: active ? theme.brand.primary : theme.border,
                          },
                        ]}
                      >
                        <Text
                          style={[
                            typography.caption,
                            { color: active ? '#FFFFFF' : theme.textSecondary },
                          ]}
                        >
                          {label}
                        </Text>
                      </Pressable>
                    );
                  })}
                </ScrollView>

                {tab === 'overview' ? (
                  <View style={styles.kpiGrid}>
                    <GlassCard style={styles.kpiCard}>
                      <Text style={[typography.caption, { color: theme.textMuted }]}>Assigned Leads</Text>
                      <AnimatedCounter
                        value={activity.assignedLeadsCount}
                        style={[typography.h1, { color: theme.textPrimary, marginTop: 4 }]}
                      />
                      <Text style={[typography.micro, { color: theme.success, marginTop: 2 }]}>
                        {activity.convertedLeadsCount} converted
                      </Text>
                    </GlassCard>

                    <GlassCard style={styles.kpiCard}>
                      <Text style={[typography.caption, { color: theme.textMuted }]}>Clients Managed</Text>
                      <AnimatedCounter
                        value={activity.assignedClientsCount}
                        style={[typography.h1, { color: theme.textPrimary, marginTop: 4 }]}
                      />
                    </GlassCard>

                    <GlassCard style={styles.kpiCard}>
                      <Text style={[typography.caption, { color: theme.textMuted }]}>Completed Tasks</Text>
                      <AnimatedCounter
                        value={activity.completedTasksCount}
                        style={[typography.h1, { color: theme.success, marginTop: 4 }]}
                      />
                      <Text style={[typography.micro, { color: theme.warning, marginTop: 2 }]}>
                        {activity.pendingTasksCount} pending
                      </Text>
                    </GlassCard>

                    <GlassCard style={styles.kpiCard}>
                      <Text style={[typography.caption, { color: theme.textMuted }]}>Meetings</Text>
                      <AnimatedCounter
                        value={activity.meetingsCount}
                        style={[typography.h1, { color: theme.brand.accent, marginTop: 4 }]}
                      />
                    </GlassCard>
                  </View>
                ) : null}

                {tab === 'leads' ? (
                  <GlassCard>
                    {activity.assignedLeads.length === 0 ? (
                      <Text style={[typography.body, { color: theme.textMuted }]}>
                        No leads assigned to this employee.
                      </Text>
                    ) : (
                      activity.assignedLeads.map((l) => (
                        <View key={l.id} style={[styles.subRow, { borderColor: theme.borderSubtle }]}>
                          <Text style={[typography.h3, { color: theme.textPrimary }]}>{l.businessName}</Text>
                          <Text style={[typography.caption, { color: theme.textSecondary }]}>
                            {l.leadCode} • {l.status} • {l.priority}
                          </Text>
                        </View>
                      ))
                    )}
                  </GlassCard>
                ) : null}

                {tab === 'clients' ? (
                  <GlassCard>
                    {activity.assignedClients.length === 0 ? (
                      <Text style={[typography.body, { color: theme.textMuted }]}>
                        No clients assigned to this employee.
                      </Text>
                    ) : (
                      activity.assignedClients.map((c) => (
                        <View key={c.id} style={[styles.subRow, { borderColor: theme.borderSubtle }]}>
                          <Text style={[typography.h3, { color: theme.textPrimary }]}>{c.businessName}</Text>
                          <Text style={[typography.caption, { color: theme.textSecondary }]}>
                            {c.clientCode} • {c.status} • Since {c.clientSince}
                          </Text>
                        </View>
                      ))
                    )}
                  </GlassCard>
                ) : null}

                {tab === 'tasks' ? (
                  <GlassCard>
                    {activity.tasks.length === 0 ? (
                      <Text style={[typography.body, { color: theme.textMuted }]}>
                        No tasks assigned to this employee.
                      </Text>
                    ) : (
                      activity.tasks.map((t) => (
                        <View key={t.id} style={[styles.subRow, { borderColor: theme.borderSubtle }]}>
                          <Text style={[typography.h3, { color: theme.textPrimary }]}>{t.title}</Text>
                          <Text style={[typography.caption, { color: theme.textSecondary }]}>
                            {t.status} • {t.priority}
                          </Text>
                        </View>
                      ))
                    )}
                  </GlassCard>
                ) : null}

                {tab === 'meetings' ? (
                  <GlassCard>
                    {activity.meetings.length === 0 ? (
                      <Text style={[typography.body, { color: theme.textMuted }]}>
                        No meetings recorded for this employee.
                      </Text>
                    ) : (
                      activity.meetings.map((m) => (
                        <View key={m.id} style={[styles.subRow, { borderColor: theme.borderSubtle }]}>
                          <Text style={[typography.h3, { color: theme.textPrimary }]}>{m.title}</Text>
                          <Text style={[typography.caption, { color: theme.textSecondary }]}>
                            {m.meetingDate} • {m.startTime}–{m.endTime} • {m.status}
                          </Text>
                        </View>
                      ))
                    )}
                  </GlassCard>
                ) : null}

                {tab === 'audit' ? (
                  <GlassCard>
                    {activity.recentActivities.map((a) => (
                      <View key={a.id} style={[styles.subRow, { borderColor: theme.borderSubtle }]}>
                        <Text style={[typography.caption, { color: theme.brand.accent }]}>{a.action}</Text>
                        <Text style={[typography.body, { color: theme.textPrimary }]}>{a.summary}</Text>
                        <Text style={[typography.micro, { color: theme.textMuted }]}>
                          {new Date(a.occurredAtUtc).toLocaleString()}
                        </Text>
                      </View>
                    ))}
                  </GlassCard>
                ) : null}
              </>
            ) : null}
          </>
        )}
      </ScrollView>

      {/* Reset Access Modal */}
      <Modal visible={resetModalOpen} transparent animationType="fade" onRequestClose={() => setResetModalOpen(false)}>
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalCard, { backgroundColor: theme.surfaceElevated, borderColor: theme.border }]}>
            <View style={styles.modalHeader}>
              <Text style={[typography.h2, { color: theme.textPrimary }]}>Reset Access</Text>
              <Pressable onPress={() => setResetModalOpen(false)}>
                <X size={20} color={theme.textMuted} />
              </Pressable>
            </View>
            <Text style={[typography.body, { color: theme.textSecondary, marginBottom: spacing.md }]}>
              Set a new temporary password for {detail?.fullName}. All existing active sessions will be revoked.
            </Text>
            <TextInput
              value={tempPassword}
              onChangeText={setTempPassword}
              placeholder="New strong temporary password"
              placeholderTextColor={theme.textMuted}
              secureTextEntry
              autoCapitalize="none"
              style={[
                styles.modalInput,
                typography.body,
                { color: theme.textPrimary, borderColor: theme.border, backgroundColor: theme.surface },
              ]}
            />
            <PrimaryButton
              title="Reset Password & Revoke Sessions"
              onPress={handleResetAccess}
              loading={actionLoading}
            />
          </View>
        </View>
      </Modal>
    </View>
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
  profileHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  avatar: {
    width: 60,
    height: 60,
    borderRadius: radii.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  metaGrid: {
    marginTop: spacing.md,
    paddingTop: spacing.md,
    borderTopWidth: 1,
    gap: 8,
  },
  metaRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  adminActionRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
    marginTop: spacing.lg,
  },
  actionChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: spacing.md,
    paddingVertical: 8,
    borderRadius: radii.full,
    borderWidth: 1,
  },
  tabRow: {
    gap: spacing.sm,
    paddingBottom: spacing.md,
  },
  tabChip: {
    paddingHorizontal: spacing.md,
    paddingVertical: 7,
    borderRadius: radii.full,
    borderWidth: 1,
  },
  kpiGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  kpiCard: {
    width: '47.5%',
  },
  subRow: {
    paddingVertical: spacing.sm + 2,
    borderBottomWidth: 1,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(6, 8, 18, 0.72)',
    justifyContent: 'center',
    paddingHorizontal: spacing.lg,
  },
  modalCard: {
    borderRadius: radii.xl,
    borderWidth: 1,
    padding: spacing.xl,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: spacing.sm,
  },
  modalInput: {
    borderWidth: 1,
    borderRadius: radii.md,
    paddingHorizontal: spacing.md,
    minHeight: 48,
    marginBottom: spacing.md,
  },
});
