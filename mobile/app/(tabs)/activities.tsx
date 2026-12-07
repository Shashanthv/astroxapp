import React from 'react';
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { Bell, CalendarBlank, CalendarCheck, CheckSquare } from 'phosphor-react-native';
import { useAppTheme } from '../../src/theme/ThemeProvider';
import { radii, spacing, typography } from '../../src/theme/tokens';
import { dashboardApi } from '../../src/api/dashboardApi';
import { operationsApi } from '../../src/api/operationsApi';
import { GlassCard } from '../../src/components/ui/GlassCard';

export default function ActivitiesScreen() {
  const { theme } = useAppTheme();
  const insets = useSafeAreaInsets();
  const router = useRouter();

  const { data, isFetching, refetch } = useQuery({
    queryKey: ['dashboard', 'summary', { preset: 'ThisMonth' }],
    queryFn: () => dashboardApi.getSummary({ preset: 'ThisMonth' }),
  });

  const { data: remindersData, refetch: refetchReminders } = useQuery({
    queryKey: ['reminders', { includeCompleted: false }],
    queryFn: () => operationsApi.listReminders({ includeCompleted: false, page: 1, pageSize: 10 }),
  });

  const { data: unreadNotifData, refetch: refetchUnread } = useQuery({
    queryKey: ['notifications', 'unread-count'],
    queryFn: () => operationsApi.getUnreadNotificationCount(),
  });

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: theme.background }}
      refreshControl={
        <RefreshControl
          refreshing={isFetching}
          onRefresh={() => {
            refetch();
            refetchReminders();
            refetchUnread();
          }}
        />
      }
      contentContainerStyle={[
        styles.content,
        { paddingTop: Math.max(insets.top, spacing.md) + 8, paddingBottom: 110 },
      ]}
    >
      <View style={styles.header}>
        <CalendarCheck size={26} color={theme.brand.primary} weight="duotone" />
        <Text style={[typography.h1, { color: theme.textPrimary }]}>Activities</Text>
      </View>

      <View style={styles.quickNav}>
        <Pressable
          onPress={() => router.push('/meetings')}
          style={[styles.navTile, { backgroundColor: theme.surface, borderColor: theme.border }]}
        >
          <CalendarBlank size={22} color={theme.brand.primary} weight="duotone" />
          <Text style={[typography.h3, { color: theme.textPrimary, marginTop: 6 }]}>Meetings</Text>
          <Text style={[typography.caption, { color: theme.textMuted }]}>Calendar & notes</Text>
        </Pressable>
        <Pressable
          onPress={() => router.push('/reminders')}
          style={[styles.navTile, { backgroundColor: theme.surface, borderColor: theme.border }]}
        >
          <Bell size={22} color={theme.warning} weight="duotone" />
          <Text style={[typography.h3, { color: theme.textPrimary, marginTop: 6 }]}>Reminders</Text>
          <Text style={[typography.caption, { color: theme.textMuted }]}>
            {remindersData?.totalCount ?? 0} active
          </Text>
        </Pressable>
      </View>

      <View style={styles.quickNav}>
        <Pressable
          onPress={() => router.push('/tasks')}
          style={[styles.navTile, { backgroundColor: theme.surface, borderColor: theme.border }]}
        >
          <CheckSquare size={22} color={theme.info} weight="duotone" />
          <Text style={[typography.h3, { color: theme.textPrimary, marginTop: 6 }]}>Tasks</Text>
          <Text style={[typography.caption, { color: theme.textMuted }]}>
            {data?.todaysTasks.length ?? 0} due today
          </Text>
        </Pressable>
        <Pressable
          onPress={() => router.push('/notifications')}
          style={[styles.navTile, { backgroundColor: theme.surface, borderColor: theme.border }]}
        >
          <Bell size={22} color={theme.brand.accent} weight="duotone" />
          <Text style={[typography.h3, { color: theme.textPrimary, marginTop: 6 }]}>Alerts</Text>
          <Text style={[typography.caption, { color: theme.textMuted }]}>
            {unreadNotifData?.unreadCount ?? 0} unread
          </Text>
        </Pressable>
      </View>

      <GlassCard style={{ marginBottom: spacing.md }}>
        <View style={styles.sectionHead}>
          <Text style={[typography.h2, { color: theme.textPrimary }]}>
            Upcoming Meetings ({data?.upcomingMeetings.length ?? 0})
          </Text>
          <Pressable onPress={() => router.push('/meetings')}>
            <Text style={[typography.caption, { color: theme.brand.primary }]}>View all</Text>
          </Pressable>
        </View>
        {data?.upcomingMeetings.length ? (
          data.upcomingMeetings.map((m) => (
            <Pressable
              key={m.id}
              onPress={() => router.push(`/meetings/${m.id}`)}
              style={[styles.row, { backgroundColor: theme.surfaceMuted, borderColor: theme.borderSubtle }]}
            >
              <Text style={[typography.h3, { color: theme.textPrimary }]}>{m.title}</Text>
              <Text style={[typography.caption, { color: theme.textSecondary }]}>
                {m.meetingDate} • {m.startTime.slice(0, 5)}–{m.endTime.slice(0, 5)}
              </Text>
            </Pressable>
          ))
        ) : (
          <Text style={[typography.body, { color: theme.textMuted }]}>
            No upcoming meetings scheduled.
          </Text>
        )}
      </GlassCard>

      <GlassCard style={{ marginBottom: spacing.md }}>
        <View style={styles.sectionHead}>
          <Text style={[typography.h2, { color: theme.textPrimary }]}>
            Active Reminders ({remindersData?.items.length ?? 0})
          </Text>
          <Pressable onPress={() => router.push('/reminders')}>
            <Text style={[typography.caption, { color: theme.brand.primary }]}>Manage</Text>
          </Pressable>
        </View>
        {remindersData?.items.length ? (
          remindersData.items.slice(0, 5).map((r) => (
            <Pressable
              key={r.id}
              onPress={() => router.push('/reminders')}
              style={[styles.row, { backgroundColor: theme.surfaceMuted, borderColor: theme.borderSubtle }]}
            >
              <Text style={[typography.h3, { color: theme.textPrimary }]}>{r.title}</Text>
              <Text style={[typography.caption, { color: theme.textSecondary }]}>
                {r.category} • {new Date(r.remindAtUtc).toLocaleString('en-IN')}
              </Text>
            </Pressable>
          ))
        ) : (
          <Text style={[typography.body, { color: theme.textMuted }]}>No active reminders.</Text>
        )}
      </GlassCard>

      <GlassCard>
        <View style={styles.sectionHead}>
          <Text style={[typography.h2, { color: theme.textPrimary }]}>
            Today&apos;s Tasks ({data?.todaysTasks.length ?? 0})
          </Text>
          <Pressable onPress={() => router.push('/tasks')}>
            <Text style={[typography.caption, { color: theme.brand.primary }]}>View all</Text>
          </Pressable>
        </View>
        {data?.todaysTasks.length ? (
          data.todaysTasks.map((t) => (
            <Pressable
              key={t.id}
              onPress={() => router.push(`/tasks/${t.id}`)}
              style={[styles.row, { backgroundColor: theme.surfaceMuted, borderColor: theme.borderSubtle }]}
            >
              <Text style={[typography.h3, { color: theme.textPrimary }]}>{t.title}</Text>
              <Text style={[typography.caption, { color: theme.textSecondary }]}>
                {t.status} • {t.priority}
              </Text>
            </Pressable>
          ))
        ) : (
          <Text style={[typography.body, { color: theme.textMuted }]}>No tasks due today.</Text>
        )}
      </GlassCard>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: spacing.lg },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginBottom: spacing.md,
  },
  quickNav: {
    flexDirection: 'row',
    gap: spacing.sm,
    marginBottom: spacing.md,
  },
  navTile: {
    flex: 1,
    padding: spacing.md,
    borderRadius: radii.lg,
    borderWidth: 1,
  },
  sectionHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.sm,
  },
  row: {
    padding: spacing.md,
    borderRadius: radii.md,
    borderWidth: 1,
    marginBottom: spacing.sm,
  },
});
