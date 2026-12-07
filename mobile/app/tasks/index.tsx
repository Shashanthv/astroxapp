import React, { useState } from 'react';
import {
  FlatList,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowLeft,
  ChatCircleText,
  CheckSquare,
  MagnifyingGlass,
  Plus,
  WarningCircle,
} from 'phosphor-react-native';
import { useAppTheme } from '../../src/theme/ThemeProvider';
import { radii, spacing, typography } from '../../src/theme/tokens';
import { useAuthStore } from '../../src/store/authStore';
import { PERMISSIONS } from '../../src/types/api';
import { TASK_STATUSES, TaskPriorityEnum, TaskStatusEnum } from '../../src/types/operations';
import { operationsApi } from '../../src/api/operationsApi';
import { GlassCard } from '../../src/components/ui/GlassCard';
import { SkeletonBox } from '../../src/components/ui/SkeletonBox';
import { StatusFeedbackBanner } from '../../src/components/ui/StatusFeedbackBanner';

export default function TasksListScreen() {
  const { theme } = useAppTheme();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const hasPermission = useAuthStore((s) => s.hasPermission);
  const canAssign = hasPermission(PERMISSIONS.TASKS_ASSIGN);

  const [search, setSearch] = useState('');
  const [status, setStatus] = useState<TaskStatusEnum | undefined>(undefined);
  const [overdueOnly, setOverdueOnly] = useState(false);

  const { data, isLoading, isFetching, error, refetch } = useQuery({
    queryKey: ['tasks', { search, status, overdueOnly }],
    queryFn: () =>
      operationsApi.listTasks({
        search: search.trim() || undefined,
        status,
        overdueOnly,
        page: 1,
        pageSize: 60,
      }),
  });

  const priorityColor = (priority: TaskPriorityEnum) => {
    if (priority === 'Urgent') return theme.danger;
    if (priority === 'High') return theme.warning;
    if (priority === 'Medium') return theme.brand.primary;
    return theme.textSecondary;
  };

  const statusColor = (st: TaskStatusEnum) => {
    if (st === 'Completed') return theme.success;
    if (st === 'UnderReview') return theme.brand.accent;
    if (st === 'InProgress') return theme.brand.primary;
    if (st === 'Cancelled') return theme.danger;
    return theme.warning;
  };

  return (
    <View style={[styles.container, { backgroundColor: theme.background }]}>
      <View style={[styles.headerArea, { paddingTop: Math.max(insets.top, spacing.md) + 8 }]}>
        <View style={styles.topBar}>
          <Pressable
            onPress={() => router.back()}
            style={[styles.iconBtn, { backgroundColor: theme.surface, borderColor: theme.border }]}
          >
            <ArrowLeft size={20} color={theme.textPrimary} />
          </Pressable>
          <View style={{ flex: 1 }}>
            <Text style={[typography.h1, { color: theme.textPrimary }]}>Tasks</Text>
            <Text style={[typography.caption, { color: theme.textMuted }]}>
              {data ? `${data.totalCount} tasks` : 'Internal assignments & deliverables'}
            </Text>
          </View>
          {canAssign ? (
            <Pressable
              onPress={() => router.push('/tasks/create')}
              style={[styles.addBtn, { backgroundColor: theme.brand.primary }]}
            >
              <Plus size={18} color="#FFFFFF" weight="bold" />
              <Text style={[typography.caption, { color: '#FFFFFF' }]}>New</Text>
            </Pressable>
          ) : null}
        </View>

        <View style={[styles.searchBox, { backgroundColor: theme.surface, borderColor: theme.border }]}>
          <MagnifyingGlass size={18} color={theme.textMuted} />
          <TextInput
            value={search}
            onChangeText={setSearch}
            placeholder="Search tasks..."
            placeholderTextColor={theme.textMuted}
            style={[styles.searchInput, { color: theme.textPrimary }]}
          />
        </View>

        <View style={[styles.toggleRow, { backgroundColor: theme.surface, borderColor: theme.border }]}>
          <Text style={[typography.caption, { color: theme.textSecondary }]}>Overdue tasks only</Text>
          <Switch value={overdueOnly} onValueChange={setOverdueOnly} />
        </View>

        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
          {([undefined, ...TASK_STATUSES] as const).map((s) => {
            const selected = status === s;
            return (
              <Pressable
                key={s ?? 'All'}
                onPress={() => setStatus(s)}
                style={[
                  styles.chip,
                  {
                    backgroundColor: selected ? theme.brand.primary : theme.surface,
                    borderColor: selected ? theme.brand.primary : theme.border,
                  },
                ]}
              >
                <Text style={[typography.caption, { color: selected ? '#FFFFFF' : theme.textSecondary }]}>
                  {s ?? 'All'}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>
      </View>

      {error ? (
        <View style={{ paddingHorizontal: spacing.lg, marginBottom: spacing.sm }}>
          <StatusFeedbackBanner variant="error" message={(error as Error).message} />
        </View>
      ) : null}

      {isLoading ? (
        <View style={{ padding: spacing.lg, gap: spacing.md }}>
          <SkeletonBox height={100} />
          <SkeletonBox height={100} />
          <SkeletonBox height={100} />
        </View>
      ) : (
        <FlatList
          data={data?.items ?? []}
          keyExtractor={(item) => item.id}
          refreshControl={<RefreshControl refreshing={isFetching} onRefresh={() => { refetch(); }} />}
          contentContainerStyle={styles.listContent}
          ListEmptyComponent={
            <GlassCard style={{ alignItems: 'center', paddingVertical: spacing.xl }}>
              <CheckSquare size={34} color={theme.textMuted} />
              <Text style={[typography.h3, { color: theme.textPrimary, marginTop: spacing.sm }]}>
                No tasks found
              </Text>
              <Text style={[typography.caption, { color: theme.textMuted, marginTop: 4 }]}>
                Adjust filters or assign a new task.
              </Text>
            </GlassCard>
          }
          renderItem={({ item }) => {
            const pCol = priorityColor(item.priority);
            const sCol = statusColor(item.status);
            return (
              <Pressable onPress={() => router.push(`/tasks/${item.id}`)}>
                <GlassCard style={{ marginBottom: spacing.sm }}>
                  <View style={styles.rowBetween}>
                    <View
                      style={[
                        styles.pill,
                        { backgroundColor: `${pCol}18`, borderColor: pCol },
                      ]}
                    >
                      <Text style={[typography.micro, { color: pCol }]}>{item.priority}</Text>
                    </View>
                    <View
                      style={[
                        styles.pill,
                        { backgroundColor: `${sCol}18`, borderColor: sCol },
                      ]}
                    >
                      <Text style={[typography.micro, { color: sCol }]}>{item.status}</Text>
                    </View>
                  </View>

                  <Text style={[typography.h3, { color: theme.textPrimary, marginTop: spacing.xs }]}>
                    {item.title}
                  </Text>

                  <Text style={[typography.caption, { color: theme.textSecondary, marginTop: 4 }]}>
                    Assignee: {item.assignedEmployeeName}
                    {item.relatedClientName ? ` • ${item.relatedClientName}` : ''}
                    {item.relatedLeadName ? ` • ${item.relatedLeadName}` : ''}
                  </Text>

                  <View style={styles.footer}>
                    <View style={styles.metaInline}>
                      {item.isOverdue ? <WarningCircle size={14} color={theme.danger} weight="fill" /> : null}
                      <Text
                        style={[
                          typography.caption,
                          { color: item.isOverdue ? theme.danger : theme.textMuted },
                        ]}
                      >
                        {item.dueDateUtc
                          ? `Due ${new Date(item.dueDateUtc).toLocaleDateString('en-IN')}`
                          : 'No deadline'}
                      </Text>
                    </View>
                    <View style={styles.metaInline}>
                      <ChatCircleText size={14} color={theme.textMuted} />
                      <Text style={[typography.caption, { color: theme.textMuted }]}>
                        {item.commentCount}
                      </Text>
                    </View>
                  </View>
                </GlassCard>
              </Pressable>
            );
          }}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  headerArea: { paddingHorizontal: spacing.lg, paddingBottom: spacing.sm },
  topBar: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginBottom: spacing.sm },
  iconBtn: {
    width: 40,
    height: 40,
    borderRadius: radii.md,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  addBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: spacing.md,
    height: 40,
    borderRadius: radii.md,
  },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: spacing.md,
    height: 42,
    borderRadius: radii.md,
    borderWidth: 1,
    marginBottom: spacing.xs,
  },
  searchInput: { flex: 1, fontSize: 14 },
  toggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.md,
    height: 40,
    borderRadius: radii.md,
    borderWidth: 1,
    marginBottom: spacing.xs,
  },
  chips: { gap: spacing.xs, paddingBottom: 4 },
  chip: {
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
    borderRadius: radii.full,
    borderWidth: 1,
  },
  listContent: { paddingHorizontal: spacing.lg, paddingBottom: 40 },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  pill: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: radii.full,
    borderWidth: 1,
  },
  footer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: spacing.sm,
  },
  metaInline: { flexDirection: 'row', alignItems: 'center', gap: 4 },
});
