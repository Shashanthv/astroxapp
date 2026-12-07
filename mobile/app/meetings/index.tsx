import React, { useMemo, useState } from 'react';
import {
  FlatList,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowLeft,
  CalendarBlank,
  CaretLeft,
  CaretRight,
  Clock,
  MapPin,
  Plus,
  VideoCamera,
} from 'phosphor-react-native';
import { useAppTheme } from '../../src/theme/ThemeProvider';
import { radii, spacing, typography } from '../../src/theme/tokens';
import { useAuthStore } from '../../src/store/authStore';
import { PERMISSIONS } from '../../src/types/api';
import { MeetingSummaryDto } from '../../src/types/operations';
import { operationsApi } from '../../src/api/operationsApi';
import { GlassCard } from '../../src/components/ui/GlassCard';
import { SkeletonBox } from '../../src/components/ui/SkeletonBox';
import { StatusFeedbackBanner } from '../../src/components/ui/StatusFeedbackBanner';

type CalendarViewMode = 'Agenda' | 'Weekly' | 'Monthly';
type StatusFilter = 'All' | MeetingSummaryDto['status'];

const STATUS_FILTERS: StatusFilter[] = ['All', 'Scheduled', 'Rescheduled', 'Completed', 'Cancelled'];

function toIsoDate(d: Date): string {
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function addDays(d: Date, days: number): Date {
  const copy = new Date(d);
  copy.setDate(copy.getDate() + days);
  return copy;
}

function getDateRange(anchor: Date, mode: CalendarViewMode): { fromDate: string; toDate: string; label: string } {
  if (mode === 'Agenda') {
    const iso = toIsoDate(anchor);
    return { fromDate: iso, toDate: iso, label: anchor.toDateString() };
  }
  if (mode === 'Weekly') {
    const day = anchor.getDay();
    const diffToMon = day === 0 ? -6 : 1 - day;
    const start = addDays(anchor, diffToMon);
    const end = addDays(start, 6);
    return {
      fromDate: toIsoDate(start),
      toDate: toIsoDate(end),
      label: `${toIsoDate(start)} → ${toIsoDate(end)}`,
    };
  }
  const start = new Date(anchor.getFullYear(), anchor.getMonth(), 1);
  const end = new Date(anchor.getFullYear(), anchor.getMonth() + 1, 0);
  return {
    fromDate: toIsoDate(start),
    toDate: toIsoDate(end),
    label: anchor.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' }),
  };
}

export default function MeetingsCalendarScreen() {
  const { theme } = useAppTheme();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const hasPermission = useAuthStore((s) => s.hasPermission);
  const canSchedule = hasPermission(PERMISSIONS.MEETINGS_SCHEDULE);

  const [viewMode, setViewMode] = useState<CalendarViewMode>('Weekly');
  const [anchorDate, setAnchorDate] = useState<Date>(() => new Date());
  const [selectedDayIso, setSelectedDayIso] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('All');

  const range = useMemo(() => getDateRange(anchorDate, viewMode), [anchorDate, viewMode]);

  const { data, isLoading, isFetching, error, refetch } = useQuery({
    queryKey: ['meetings', { fromDate: range.fromDate, toDate: range.toDate }],
    queryFn: () =>
      operationsApi.listMeetings({
        fromDate: range.fromDate,
        toDate: range.toDate,
        page: 1,
        pageSize: 100,
      }),
  });

  const shiftAnchor = (dir: -1 | 1) => {
    setSelectedDayIso(null);
    if (viewMode === 'Agenda') {
      setAnchorDate((d) => addDays(d, dir));
    } else if (viewMode === 'Weekly') {
      setAnchorDate((d) => addDays(d, dir * 7));
    } else {
      setAnchorDate((d) => new Date(d.getFullYear(), d.getMonth() + dir, 1));
    }
  };

  const meetingsByDay = useMemo(() => {
    const counts = new Map<string, number>();
    for (const m of data?.items ?? []) {
      counts.set(m.meetingDate, (counts.get(m.meetingDate) ?? 0) + 1);
    }
    return counts;
  }, [data?.items]);

  const monthCells = useMemo(() => {
    if (viewMode !== 'Monthly') return [];
    const first = new Date(anchorDate.getFullYear(), anchorDate.getMonth(), 1);
    const daysInMonth = new Date(anchorDate.getFullYear(), anchorDate.getMonth() + 1, 0).getDate();
    const startPad = first.getDay();
    const cells: { key: string; day: number | null; iso: string | null }[] = [];
    for (let i = 0; i < startPad; i++) {
      cells.push({ key: `pad-${i}`, day: null, iso: null });
    }
    for (let day = 1; day <= daysInMonth; day++) {
      const iso = toIsoDate(new Date(anchorDate.getFullYear(), anchorDate.getMonth(), day));
      cells.push({ key: iso, day, iso });
    }
    return cells;
  }, [anchorDate, viewMode]);

  const filteredItems = useMemo(() => {
    return (data?.items ?? []).filter((item) => {
      if (statusFilter !== 'All' && item.status !== statusFilter) return false;
      if (viewMode === 'Monthly' && selectedDayIso && item.meetingDate !== selectedDayIso) {
        return false;
      }
      return true;
    });
  }, [data?.items, statusFilter, viewMode, selectedDayIso]);

  const getStatusColor = (status: MeetingSummaryDto['status']) => {
    if (status === 'Completed') return theme.success;
    if (status === 'Cancelled') return theme.danger;
    if (status === 'Rescheduled') return theme.warning;
    return theme.brand.primary;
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
            <Text style={[typography.h1, { color: theme.textPrimary }]}>Meetings</Text>
            <Text style={[typography.caption, { color: theme.textMuted }]}>
              {data ? `${data.totalCount} scheduled in range` : 'Calendar & agenda'}
            </Text>
          </View>
          {canSchedule ? (
            <Pressable
              onPress={() => router.push('/meetings/create')}
              style={[styles.addBtn, { backgroundColor: theme.brand.primary }]}
            >
              <Plus size={18} color="#FFFFFF" weight="bold" />
              <Text style={[typography.caption, { color: '#FFFFFF' }]}>Schedule</Text>
            </Pressable>
          ) : null}
        </View>

        <View style={[styles.modeSwitch, { backgroundColor: theme.surface, borderColor: theme.border }]}>
          {(['Agenda', 'Weekly', 'Monthly'] as CalendarViewMode[]).map((mode) => {
            const active = viewMode === mode;
            return (
              <Pressable
                key={mode}
                onPress={() => {
                  setViewMode(mode);
                  setSelectedDayIso(null);
                }}
                style={[
                  styles.modeBtn,
                  { backgroundColor: active ? theme.brand.primary : 'transparent' },
                ]}
              >
                <Text
                  style={[
                    typography.caption,
                    { color: active ? '#FFFFFF' : theme.textSecondary, fontWeight: '600' },
                  ]}
                >
                  {mode}
                </Text>
              </Pressable>
            );
          })}
        </View>

        <View style={[styles.rangeRow, { backgroundColor: theme.surface, borderColor: theme.border }]}>
          <Pressable onPress={() => shiftAnchor(-1)} style={styles.navArrow}>
            <CaretLeft size={18} color={theme.textPrimary} />
          </Pressable>
          <Pressable
            onPress={() => {
              setAnchorDate(new Date());
              setSelectedDayIso(null);
            }}
            style={styles.rangeLabelBtn}
          >
            <CalendarBlank size={15} color={theme.brand.primary} />
            <Text style={[typography.caption, { color: theme.textPrimary, fontWeight: '600' }]}>
              {range.label}
            </Text>
          </Pressable>
          <Pressable onPress={() => shiftAnchor(1)} style={styles.navArrow}>
            <CaretRight size={18} color={theme.textPrimary} />
          </Pressable>
        </View>

        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
          {STATUS_FILTERS.map((s) => {
            const selected = statusFilter === s;
            return (
              <Pressable
                key={s}
                onPress={() => setStatusFilter(s)}
                style={[
                  styles.chip,
                  {
                    backgroundColor: selected ? theme.brand.primary : theme.surface,
                    borderColor: selected ? theme.brand.primary : theme.border,
                  },
                ]}
              >
                <Text style={[typography.caption, { color: selected ? '#FFFFFF' : theme.textSecondary }]}>
                  {s}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>
      </View>

      {error ? (
        <View style={{ paddingHorizontal: spacing.lg }}>
          <StatusFeedbackBanner variant="error" message={(error as Error).message} />
        </View>
      ) : null}

      {isLoading ? (
        <View style={{ padding: spacing.lg, gap: spacing.md }}>
          <SkeletonBox height={96} />
          <SkeletonBox height={96} />
          <SkeletonBox height={96} />
        </View>
      ) : (
        <FlatList
          data={filteredItems}
          keyExtractor={(item) => item.id}
          refreshControl={<RefreshControl refreshing={isFetching} onRefresh={() => { refetch(); }} />}
          contentContainerStyle={styles.listContent}
          ListHeaderComponent={
            viewMode === 'Monthly' ? (
              <GlassCard style={{ marginBottom: spacing.md }}>
                <View style={styles.weekHead}>
                  {['S', 'M', 'T', 'W', 'T', 'F', 'S'].map((d, idx) => (
                    <Text key={idx} style={[styles.weekHeadText, { color: theme.textMuted }]}>
                      {d}
                    </Text>
                  ))}
                </View>
                <View style={styles.monthGrid}>
                  {monthCells.map((cell) => {
                    if (!cell.day || !cell.iso) {
                      return <View key={cell.key} style={styles.dayCell} />;
                    }
                    const count = meetingsByDay.get(cell.iso) ?? 0;
                    const selected = selectedDayIso === cell.iso;
                    return (
                      <Pressable
                        key={cell.key}
                        onPress={() =>
                          setSelectedDayIso((prev) => (prev === cell.iso ? null : cell.iso))
                        }
                        style={[
                          styles.dayCell,
                          selected && { backgroundColor: theme.brand.primary, borderRadius: radii.sm },
                        ]}
                      >
                        <Text
                          style={[
                            typography.caption,
                            { color: selected ? '#FFFFFF' : theme.textPrimary, fontWeight: '600' },
                          ]}
                        >
                          {cell.day}
                        </Text>
                        {count > 0 ? (
                          <View
                            style={[
                              styles.dot,
                              { backgroundColor: selected ? '#FFFFFF' : theme.brand.accent },
                            ]}
                          />
                        ) : null}
                      </Pressable>
                    );
                  })}
                </View>
                {selectedDayIso ? (
                  <Pressable onPress={() => setSelectedDayIso(null)} style={{ marginTop: spacing.xs }}>
                    <Text style={[typography.caption, { color: theme.brand.primary }]}>
                      Showing {selectedDayIso} • Tap to show full month
                    </Text>
                  </Pressable>
                ) : null}
              </GlassCard>
            ) : undefined
          }
          ListEmptyComponent={
            <GlassCard style={{ alignItems: 'center', paddingVertical: spacing.xl }}>
              <CalendarBlank size={34} color={theme.textMuted} />
              <Text style={[typography.h3, { color: theme.textPrimary, marginTop: spacing.sm }]}>
                No meetings found
              </Text>
              <Text style={[typography.caption, { color: theme.textMuted, marginTop: 4 }]}>
                Schedule a meeting or adjust the date range.
              </Text>
            </GlassCard>
          }
          renderItem={({ item }) => {
            const statusColor = getStatusColor(item.status);
            return (
              <Pressable onPress={() => router.push(`/meetings/${item.id}`)}>
                <GlassCard style={{ marginBottom: spacing.sm }}>
                  <View style={styles.cardHeader}>
                    <View style={{ flex: 1 }}>
                      <Text style={[typography.h3, { color: theme.textPrimary }]}>{item.title}</Text>
                      <Text style={[typography.caption, { color: theme.textSecondary, marginTop: 2 }]}>
                        {item.clientName ?? item.leadName ?? item.meetingType}
                      </Text>
                    </View>
                    <View
                      style={[
                        styles.statusPill,
                        { backgroundColor: `${statusColor}20`, borderColor: statusColor },
                      ]}
                    >
                      <Text style={[typography.caption, { color: statusColor, fontWeight: '600' }]}>
                        {item.status}
                      </Text>
                    </View>
                  </View>

                  <View style={styles.metaRow}>
                    <View style={styles.metaItem}>
                      <Clock size={14} color={theme.textMuted} />
                      <Text style={[typography.caption, { color: theme.textMuted }]}>
                        {item.meetingDate} • {item.startTime.slice(0, 5)}–{item.endTime.slice(0, 5)}
                      </Text>
                    </View>
                    {item.location ? (
                      <View style={styles.metaItem}>
                        <MapPin size={14} color={theme.textMuted} />
                        <Text style={[typography.caption, { color: theme.textMuted }]}>
                          {item.location}
                        </Text>
                      </View>
                    ) : null}
                    {item.googleMeetLink ? (
                      <View style={styles.metaItem}>
                        <VideoCamera size={14} color={theme.brand.accent} />
                        <Text style={[typography.caption, { color: theme.brand.accent }]}>Online</Text>
                      </View>
                    ) : null}
                  </View>

                  <View style={styles.cardFooter}>
                    <Text style={[typography.caption, { color: theme.textSecondary }]}>
                      Host: {item.assignedEmployeeName}
                    </Text>
                    <Text style={[typography.caption, { color: theme.brand.primary }]}>
                      {item.notesCount} note{item.notesCount === 1 ? '' : 's'}
                    </Text>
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
  modeSwitch: {
    flexDirection: 'row',
    borderRadius: radii.md,
    borderWidth: 1,
    padding: 3,
    marginBottom: spacing.sm,
  },
  modeBtn: {
    flex: 1,
    height: 32,
    borderRadius: radii.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rangeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderRadius: radii.md,
    borderWidth: 1,
    height: 40,
    marginBottom: spacing.sm,
  },
  navArrow: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  rangeLabelBtn: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  chips: { gap: spacing.xs, paddingBottom: 4 },
  chip: {
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
    borderRadius: radii.full,
    borderWidth: 1,
  },
  listContent: { paddingHorizontal: spacing.lg, paddingBottom: 40 },
  weekHead: { flexDirection: 'row', marginBottom: 6 },
  weekHeadText: { flex: 1, textAlign: 'center', fontSize: 11, fontWeight: '700' },
  monthGrid: { flexDirection: 'row', flexWrap: 'wrap' },
  dayCell: {
    width: '14.285%',
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dot: { width: 5, height: 5, borderRadius: 3, marginTop: 2 },
  cardHeader: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm },
  statusPill: {
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: radii.full,
    borderWidth: 1,
  },
  metaRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md, marginTop: spacing.sm },
  metaItem: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  cardFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: spacing.sm,
    paddingTop: spacing.xs,
  },
});
