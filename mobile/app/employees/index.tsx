import React, { useState } from 'react';
import {
  FlatList,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, MagnifyingGlass, Plus, UserCircle, Users } from 'phosphor-react-native';
import { useAppTheme } from '../../src/theme/ThemeProvider';
import { radii, spacing, typography } from '../../src/theme/tokens';
import { useAuthStore } from '../../src/store/authStore';
import { PERMISSIONS } from '../../src/types/api';
import { EmployeeStatusType } from '../../src/types/employees';
import { employeesApi } from '../../src/api/employeesApi';
import { GlassCard } from '../../src/components/ui/GlassCard';
import { SkeletonBox } from '../../src/components/ui/SkeletonBox';
import { StatusFeedbackBanner } from '../../src/components/ui/StatusFeedbackBanner';

const STATUS_FILTERS: { label: string; value?: EmployeeStatusType }[] = [
  { label: 'All' },
  { label: 'Active', value: 'Active' },
  { label: 'On Leave', value: 'OnLeave' },
  { label: 'Deactivated', value: 'Deactivated' },
];

export default function EmployeesDirectoryScreen() {
  const { theme } = useAppTheme();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const hasPermission = useAuthStore((s) => s.hasPermission);

  const canView = hasPermission(PERMISSIONS.EMPLOYEES_VIEW) || hasPermission(PERMISSIONS.EMPLOYEES_MANAGE);
  const canManage = hasPermission(PERMISSIONS.EMPLOYEES_MANAGE);

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<EmployeeStatusType | undefined>(undefined);

  const { data, isLoading, isFetching, error, refetch } = useQuery({
    queryKey: ['employees', { search, statusFilter }],
    queryFn: () =>
      employeesApi.list({
        search: search.trim() || undefined,
        status: statusFilter,
        page: 1,
        pageSize: 50,
      }),
    enabled: canView,
  });

  if (!canView) {
    return (
      <View
        style={[
          styles.container,
          { backgroundColor: theme.background, paddingTop: Math.max(insets.top, spacing.md) + 8, paddingHorizontal: spacing.lg },
        ]}
      >
        <Pressable
          onPress={() => router.back()}
          style={[styles.iconBtn, { backgroundColor: theme.surface, borderColor: theme.border, marginBottom: spacing.lg }]}
        >
          <ArrowLeft size={20} color={theme.textPrimary} />
        </Pressable>
        <StatusFeedbackBanner
          variant="warning"
          message="You do not have permission to access the employee directory."
        />
      </View>
    );
  }

  return (
    <View style={[styles.container, { backgroundColor: theme.background }]}>
      <View
        style={[
          styles.headerArea,
          { paddingTop: Math.max(insets.top, spacing.md) + 8 },
        ]}
      >
        <View style={styles.topBar}>
          <Pressable
            onPress={() => router.back()}
            style={[styles.iconBtn, { backgroundColor: theme.surface, borderColor: theme.border }]}
          >
            <ArrowLeft size={20} color={theme.textPrimary} />
          </Pressable>
          <View style={{ flex: 1 }}>
            <Text style={[typography.h1, { color: theme.textPrimary }]}>Employees</Text>
            <Text style={[typography.caption, { color: theme.textMuted }]}>
              {data ? `${data.totalCount} team members` : 'Team directory'}
            </Text>
          </View>
          {canManage ? (
            <Pressable
              onPress={() => router.push('/employees/create')}
              style={[styles.addBtn, { backgroundColor: theme.brand.primary }]}
            >
              <Plus size={18} color="#FFFFFF" weight="bold" />
              <Text style={[typography.caption, { color: '#FFFFFF' }]}>Add</Text>
            </Pressable>
          ) : null}
        </View>

        <View
          style={[
            styles.searchBox,
            { backgroundColor: theme.surface, borderColor: theme.border },
          ]}
        >
          <MagnifyingGlass size={18} color={theme.textMuted} />
          <TextInput
            value={search}
            onChangeText={setSearch}
            placeholder="Search by name, email, code, or department"
            placeholderTextColor={theme.textMuted}
            style={[typography.body, { color: theme.textPrimary, flex: 1 }]}
          />
        </View>

        <View style={styles.filterRow}>
          {STATUS_FILTERS.map((f) => {
            const active = statusFilter === f.value;
            return (
              <Pressable
                key={f.label}
                onPress={() => setStatusFilter(f.value)}
                style={[
                  styles.chip,
                  {
                    backgroundColor: active ? theme.brand.primary : theme.surface,
                    borderColor: active ? theme.brand.primary : theme.border,
                  },
                ]}
              >
                <Text
                  style={[
                    typography.caption,
                    { color: active ? theme.textOnBrand : theme.textSecondary },
                  ]}
                >
                  {f.label}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      {error ? (
        <View style={{ paddingHorizontal: spacing.lg }}>
          <StatusFeedbackBanner
            variant="error"
            message={(error as Error).message || 'Failed to load employees.'}
          />
        </View>
      ) : isLoading ? (
        <View style={{ paddingHorizontal: spacing.lg, gap: spacing.md }}>
          <SkeletonBox height={86} />
          <SkeletonBox height={86} />
          <SkeletonBox height={86} />
        </View>
      ) : (
        <FlatList
          data={data?.items ?? []}
          keyExtractor={(item) => item.id}
          contentContainerStyle={[
            styles.listContent,
            { paddingBottom: Math.max(insets.bottom, spacing.xl) + 20 },
          ]}
          refreshControl={
            <RefreshControl
              refreshing={isFetching && !isLoading}
              onRefresh={() => {
                void refetch();
              }}
              tintColor={theme.brand.primary}
            />
          }
          ListEmptyComponent={
            <GlassCard style={styles.emptyCard}>
              <Users size={34} color={theme.textMuted} />
              <Text style={[typography.h3, { color: theme.textPrimary, marginTop: spacing.sm }]}>
                No employees found
              </Text>
              <Text style={[typography.caption, { color: theme.textMuted, marginTop: 4, textAlign: 'center' }]}>
                Adjust your search filter or add a new team member.
              </Text>
            </GlassCard>
          }
          renderItem={({ item, index }) => {
            const isActive = item.employeeStatus === 'Active' && item.accountStatus !== 'Suspended';
            return (
              <GlassCard
                delayIndex={index}
                onPress={() => router.push(`/employees/${item.id}`)}
                style={{ marginBottom: spacing.md }}
              >
                <View style={styles.cardRow}>
                  <View style={[styles.avatar, { backgroundColor: theme.brand.primarySoft }]}>
                    <UserCircle size={28} color={theme.brand.primary} weight="duotone" />
                  </View>
                  <View style={{ flex: 1 }}>
                    <View style={styles.nameRow}>
                      <Text style={[typography.h3, { color: theme.textPrimary, flex: 1 }]} numberOfLines={1}>
                        {item.fullName}
                      </Text>
                      <View
                        style={[
                          styles.statusBadge,
                          {
                            backgroundColor: isActive ? theme.successSoft : theme.dangerSoft,
                          },
                        ]}
                      >
                        <Text
                          style={[
                            typography.micro,
                            { color: isActive ? theme.success : theme.danger },
                          ]}
                        >
                          {item.accountStatus === 'Suspended' ? 'SUSPENDED' : item.employeeStatus.toUpperCase()}
                        </Text>
                      </View>
                    </View>
                    <Text style={[typography.caption, { color: theme.textSecondary, marginTop: 2 }]}>
                      {item.designation} • {item.department}
                    </Text>
                    <Text style={[typography.micro, { color: theme.brand.accent, marginTop: 4 }]}>
                      {item.employeeCode} • {item.roles.join(', ')} • {item.email}
                    </Text>
                  </View>
                </View>
              </GlassCard>
            );
          }}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  headerArea: {
    paddingHorizontal: spacing.lg,
    marginBottom: spacing.md,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    marginBottom: spacing.md,
  },
  iconBtn: {
    width: 40,
    height: 40,
    borderRadius: radii.full,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  addBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radii.full,
  },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    borderWidth: 1,
    borderRadius: radii.md,
    paddingHorizontal: spacing.md,
    minHeight: 44,
    marginBottom: spacing.sm,
  },
  filterRow: {
    flexDirection: 'row',
    gap: spacing.sm,
    flexWrap: 'wrap',
  },
  chip: {
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
    borderRadius: radii.full,
    borderWidth: 1,
  },
  listContent: {
    paddingHorizontal: spacing.lg,
  },
  cardRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  avatar: {
    width: 48,
    height: 48,
    borderRadius: radii.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  statusBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: radii.full,
  },
  emptyCard: {
    alignItems: 'center',
    paddingVertical: spacing.xxl,
  },
});
