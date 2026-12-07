import React, { useMemo, useState } from 'react';
import {
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useQuery } from '@tanstack/react-query';
import { LinearGradient } from 'expo-linear-gradient';
import {
  Bell,
  CalendarBlank,
  CheckCircle,
  CurrencyInr,
  FileText,
  Funnel,
  Receipt,
  TrendUp,
  UsersThree,
} from 'phosphor-react-native';
import { useAppTheme } from '../../src/theme/ThemeProvider';
import { radii, spacing, typography } from '../../src/theme/tokens';
import { useAuthStore } from '../../src/store/authStore';
import { dashboardApi } from '../../src/api/dashboardApi';
import { operationsApi } from '../../src/api/operationsApi';
import { DashboardDatePreset } from '../../src/types/api';
import { useNetworkStatus } from '../../src/hooks/useNetworkStatus';
import { AnimatedCounter } from '../../src/components/ui/AnimatedCounter';
import { GlassCard } from '../../src/components/ui/GlassCard';
import { SkeletonBox } from '../../src/components/ui/SkeletonBox';
import { StatusFeedbackBanner } from '../../src/components/ui/StatusFeedbackBanner';
import { PrimaryButton } from '../../src/components/ui/PrimaryButton';
import { RevenueBarChart } from '../../src/components/charts/RevenueBarChart';
import { PipelineFunnelChart } from '../../src/components/charts/PipelineFunnelChart';
import { DonutBreakdownChart, DonutSlice } from '../../src/components/charts/DonutBreakdownChart';

const DATE_PRESETS: { key: DashboardDatePreset; label: string }[] = [
  { key: 'Today', label: 'Today' },
  { key: 'ThisWeek', label: 'This Week' },
  { key: 'ThisMonth', label: 'This Month' },
  { key: 'LastMonth', label: 'Last Month' },
  { key: 'Custom', label: 'Custom' },
];

export default function HomeDashboardScreen() {
  const { theme } = useAppTheme();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const user = useAuthStore((s) => s.user);
  const isAdmin = useAuthStore((s) => s.isAdmin());
  const { isOffline } = useNetworkStatus();

  const [preset, setPreset] = useState<DashboardDatePreset>('ThisMonth');
  const [fromInput, setFromInput] = useState('');
  const [toInput, setToInput] = useState('');
  const [appliedCustom, setAppliedCustom] = useState<{ from?: string; to?: string }>({});

  const queryParams = useMemo(
    () => ({
      preset,
      ...(preset === 'Custom'
        ? { fromDate: appliedCustom.from, toDate: appliedCustom.to }
        : {}),
    }),
    [preset, appliedCustom]
  );

  const {
    data,
    isLoading,
    isFetching,
    error,
    refetch,
  } = useQuery({
    queryKey: ['dashboard', 'summary', queryParams],
    queryFn: () => dashboardApi.getSummary(queryParams),
    enabled: Boolean(user),
  });

  const { data: unreadNotifications } = useQuery({
    queryKey: ['notifications', 'unread-count'],
    queryFn: () => operationsApi.getUnreadNotificationCount(),
    enabled: Boolean(user),
  });

  const sourceSlices = useMemo<DonutSlice[]>(() => {
    if (!data) return [];
    const palette = [
      theme.brand.primary,
      theme.brand.accent,
      theme.success,
      theme.warning,
      theme.info,
      theme.danger,
    ];
    return data.charts.leadSources.slice(0, 6).map((s, idx) => ({
      label: s.sourceName,
      value: s.count,
      color: palette[idx % palette.length],
    }));
  }, [data, theme]);

  const invoiceCollectionSlices = useMemo<DonutSlice[]>(() => {
    if (!data) return [];
    const col = data.charts.invoiceCollection;
    return [
      { label: 'Paid', value: col.paidAmount, color: theme.success },
      { label: 'Partial Due', value: col.partiallyPaidPendingAmount, color: theme.warning },
      { label: 'Unpaid', value: col.unpaidAmount, color: theme.info },
      { label: 'Overdue', value: col.overdueAmount, color: theme.danger },
    ];
  }, [data, theme]);

  const kpis = data?.kpis;

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: theme.background }}
      contentContainerStyle={[
        styles.content,
        {
          paddingTop: Math.max(insets.top, spacing.md) + 8,
          paddingBottom: 110,
        },
      ]}
      refreshControl={
        <RefreshControl
          refreshing={isFetching && !isLoading}
          onRefresh={() => {
            void refetch();
          }}
          tintColor={theme.brand.primary}
          colors={[theme.brand.primary]}
        />
      }
    >
      {/* Header */}
      <View style={styles.headerRow}>
        <View style={{ flex: 1 }}>
          <Text style={[typography.caption, { color: theme.textMuted }]}>
            {isAdmin ? 'EXECUTIVE WORKSPACE' : 'MY WORKSPACE'}
          </Text>
          <Text style={[typography.h1, { color: theme.textPrimary, marginTop: 2 }]} numberOfLines={1}>
            {user?.fullName ?? 'AstroX Team'}
          </Text>
          <Text style={[typography.caption, { color: theme.textSecondary }]}>
            {user?.designation ?? user?.roles.join(', ')} • {user?.employeeCode ?? 'Active'}
          </Text>
        </View>

        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.xs }}>
          <Pressable
            onPress={() => router.push('/notifications')}
            style={[
              styles.notifBtn,
              { backgroundColor: theme.surface, borderColor: theme.border },
            ]}
          >
            <Bell size={19} color={theme.textPrimary} weight="duotone" />
            {(unreadNotifications?.unreadCount ?? 0) > 0 ? (
              <View style={[styles.badge, { backgroundColor: theme.danger }]}>
                <Text style={styles.badgeText}>
                  {unreadNotifications!.unreadCount > 99 ? '99+' : unreadNotifications!.unreadCount}
                </Text>
              </View>
            ) : null}
          </Pressable>
          <View
            style={[
              styles.rolePill,
              {
                backgroundColor: isAdmin ? theme.brand.primarySoft : theme.brand.accentSoft,
                borderColor: isAdmin ? theme.brand.primary : theme.brand.accent,
              },
            ]}
          >
            <Text
              style={[
                typography.micro,
                { color: isAdmin ? theme.brand.primary : theme.brand.accent },
              ]}
            >
              {isAdmin ? 'ADMIN' : 'EMPLOYEE'}
            </Text>
          </View>
        </View>
      </View>

      {isOffline ? (
        <View style={{ marginBottom: spacing.md }}>
          <StatusFeedbackBanner
            variant="offline"
            message="Offline mode: displaying last synchronized dashboard snapshot."
          />
        </View>
      ) : null}

      {/* Date Range Filters */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.filterRow}
      >
        {DATE_PRESETS.map((item) => {
          const active = preset === item.key;
          return (
            <Pressable
              key={item.key}
              onPress={() => setPreset(item.key)}
              style={[
                styles.filterChip,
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
                {item.label}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>

      {preset === 'Custom' ? (
        <GlassCard style={{ marginBottom: spacing.md }}>
          <Text style={[typography.caption, { color: theme.textSecondary, marginBottom: spacing.sm }]}>
            Custom Date Range (YYYY-MM-DD)
          </Text>
          <View style={styles.customDateRow}>
            <TextInput
              value={fromInput}
              onChangeText={setFromInput}
              placeholder="From (2026-12-01)"
              placeholderTextColor={theme.textMuted}
              style={[
                styles.dateInput,
                typography.body,
                { color: theme.textPrimary, borderColor: theme.border, backgroundColor: theme.surfaceElevated },
              ]}
            />
            <TextInput
              value={toInput}
              onChangeText={setToInput}
              placeholder="To (2026-12-07)"
              placeholderTextColor={theme.textMuted}
              style={[
                styles.dateInput,
                typography.body,
                { color: theme.textPrimary, borderColor: theme.border, backgroundColor: theme.surfaceElevated },
              ]}
            />
          </View>
          <PrimaryButton
            title="Apply Range"
            onPress={() =>
              setAppliedCustom({
                from: fromInput.trim() || undefined,
                to: toInput.trim() || undefined,
              })
            }
            style={{ marginTop: spacing.sm }}
          />
        </GlassCard>
      ) : null}

      {error ? (
        <View style={{ marginBottom: spacing.md, gap: spacing.sm }}>
          <StatusFeedbackBanner
            variant="error"
            message={(error as Error).message || 'Failed to load live dashboard data.'}
          />
          <PrimaryButton title="Retry" variant="outline" onPress={() => refetch()} />
        </View>
      ) : null}

      {isLoading ? (
        <View style={{ gap: spacing.md }}>
          <SkeletonBox height={132} />
          <View style={styles.kpiGrid}>
            <SkeletonBox width="48%" height={100} />
            <SkeletonBox width="48%" height={100} />
            <SkeletonBox width="48%" height={100} />
            <SkeletonBox width="48%" height={100} />
          </View>
          <SkeletonBox height={220} />
        </View>
      ) : data && kpis ? (
        <>
          {/* Hero Financial Banner */}
          <LinearGradient
            colors={[theme.brand.primary, theme.brand.primaryDark]}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={styles.heroCard}
          >
            <View style={styles.heroTop}>
              <View>
                <Text style={[typography.micro, { color: 'rgba(255,255,255,0.78)' }]}>
                  COLLECTED REVENUE ({data.rangeStart} → {data.rangeEnd})
                </Text>
                <AnimatedCounter
                  value={kpis.monthlyRevenue}
                  isCurrency
                  style={[typography.display, { color: '#FFFFFF', marginTop: 4 }]}
                />
              </View>
              <View style={styles.heroIconBox}>
                <CurrencyInr size={24} color="#FFFFFF" weight="bold" />
              </View>
            </View>

            <View style={styles.heroMetricsRow}>
              <View style={styles.heroMetricItem}>
                <Text style={[typography.micro, { color: 'rgba(255,255,255,0.72)' }]}>
                  OUTSTANDING
                </Text>
                <AnimatedCounter
                  value={kpis.outstandingPayments}
                  isCurrency
                  style={[typography.h3, { color: '#FFFFFF' }]}
                />
              </View>
              <View style={styles.heroDivider} />
              <View style={styles.heroMetricItem}>
                <Text style={[typography.micro, { color: 'rgba(255,255,255,0.72)' }]}>
                  PAID / UNPAID INV
                </Text>
                <Text style={[typography.h3, { color: '#FFFFFF' }]}>
                  {kpis.paidInvoices} / {kpis.unpaidInvoices}
                </Text>
              </View>
            </View>
          </LinearGradient>

          {/* Core KPI Grid */}
          <View style={styles.kpiGrid}>
            <GlassCard style={styles.kpiCard} delayIndex={1}>
              <View style={styles.kpiHeader}>
                <Text style={[typography.caption, { color: theme.textMuted }]}>Total Leads</Text>
                <Funnel size={18} color={theme.brand.primary} weight="duotone" />
              </View>
              <AnimatedCounter
                value={kpis.totalLeads}
                style={[typography.h1, { color: theme.textPrimary, marginTop: 6 }]}
              />
              <Text style={[typography.micro, { color: theme.brand.accent, marginTop: 4 }]}>
                {kpis.newLeads} new • {kpis.qualifiedLeads} qualified • {kpis.convertedLeads} won
              </Text>
            </GlassCard>

            <GlassCard style={styles.kpiCard} delayIndex={2}>
              <View style={styles.kpiHeader}>
                <Text style={[typography.caption, { color: theme.textMuted }]}>Clients</Text>
                <UsersThree size={18} color={theme.brand.accent} weight="duotone" />
              </View>
              <AnimatedCounter
                value={kpis.totalClients}
                style={[typography.h1, { color: theme.textPrimary, marginTop: 6 }]}
              />
              <Text style={[typography.micro, { color: theme.success, marginTop: 4 }]}>
                {kpis.activeClients} active accounts
              </Text>
            </GlassCard>

            <GlassCard style={styles.kpiCard} delayIndex={3}>
              <View style={styles.kpiHeader}>
                <Text style={[typography.caption, { color: theme.textMuted }]}>Quotations</Text>
                <FileText size={18} color={theme.info} weight="duotone" />
              </View>
              <AnimatedCounter
                value={kpis.totalQuotations}
                style={[typography.h1, { color: theme.textPrimary, marginTop: 6 }]}
              />
              <Text style={[typography.micro, { color: theme.textSecondary, marginTop: 4 }]}>
                {kpis.pendingQuotations} pending • {kpis.acceptedQuotations} accepted
              </Text>
            </GlassCard>

            <GlassCard style={styles.kpiCard} delayIndex={4}>
              <View style={styles.kpiHeader}>
                <Text style={[typography.caption, { color: theme.textMuted }]}>Invoices</Text>
                <Receipt size={18} color={theme.success} weight="duotone" />
              </View>
              <AnimatedCounter
                value={kpis.totalInvoices}
                style={[typography.h1, { color: theme.textPrimary, marginTop: 6 }]}
              />
              <Text style={[typography.micro, { color: theme.warning, marginTop: 4 }]}>
                {kpis.paidInvoices} paid • {kpis.unpaidInvoices} pending
              </Text>
            </GlassCard>
          </View>

          {/* Monthly Revenue & Collection Chart */}
          <GlassCard style={styles.sectionCard} delayIndex={5}>
            <View style={styles.sectionHeader}>
              <View>
                <Text style={[typography.h2, { color: theme.textPrimary }]}>Monthly Revenue</Text>
                <Text style={[typography.caption, { color: theme.textMuted }]}>
                  Tap any month to compare invoiced vs collected
                </Text>
              </View>
              <TrendUp size={20} color={theme.brand.accent} />
            </View>
            <RevenueBarChart data={data.charts.monthlyRevenue} />
          </GlassCard>

          {/* Lead Conversion Rate & Monthly Quotation Value */}
          <GlassCard style={styles.sectionCard} delayIndex={6}>
            <Text style={[typography.h2, { color: theme.textPrimary, marginBottom: 4 }]}>
              Conversion & Quotation Value
            </Text>
            <Text style={[typography.caption, { color: theme.textMuted, marginBottom: spacing.md }]}>
              Last 6 months live conversion and proposal totals
            </Text>
            <View style={{ gap: spacing.sm }}>
              {data.charts.leadConversion.map((pt, idx) => {
                const quot = data.charts.monthlyQuotations[idx];
                return (
                  <View
                    key={pt.monthLabel}
                    style={[styles.conversionRow, { borderColor: theme.borderSubtle }]}
                  >
                    <Text style={[typography.caption, { color: theme.textPrimary, width: 58 }]}>
                      {pt.monthLabel}
                    </Text>
                    <View style={{ flex: 1 }}>
                      <Text style={[typography.micro, { color: theme.textSecondary }]}>
                        Conv: {pt.conversionRatePercent}% ({pt.convertedLeads}/{pt.totalLeads})
                      </Text>
                      <Text style={[typography.micro, { color: theme.brand.accent }]}>
                        Quotes: ₹{Math.round(quot?.totalValue ?? 0).toLocaleString('en-IN')} (Acc: ₹
                        {Math.round(quot?.acceptedValue ?? 0).toLocaleString('en-IN')})
                      </Text>
                    </View>
                  </View>
                );
              })}
            </View>
          </GlassCard>

          {/* Sales Pipeline */}
          <GlassCard style={styles.sectionCard} delayIndex={7}>
            <Text style={[typography.h2, { color: theme.textPrimary, marginBottom: 4 }]}>
              Sales Pipeline
            </Text>
            <Text style={[typography.caption, { color: theme.textMuted, marginBottom: spacing.md }]}>
              Active leads across pipeline stages
            </Text>
            <PipelineFunnelChart stages={data.charts.salesPipeline} />
          </GlassCard>

          {/* Invoice Collection Ring */}
          <GlassCard style={styles.sectionCard} delayIndex={8}>
            <Text style={[typography.h2, { color: theme.textPrimary, marginBottom: spacing.md }]}>
              Invoice Collection
            </Text>
            <DonutBreakdownChart
              slices={invoiceCollectionSlices}
              centerLabel="TOTAL BILLED"
              isCurrency
            />
          </GlassCard>

          {/* Lead Acquisition Sources */}
          <GlassCard style={styles.sectionCard} delayIndex={9}>
            <Text style={[typography.h2, { color: theme.textPrimary, marginBottom: spacing.md }]}>
              Lead Acquisition Sources
            </Text>
            {sourceSlices.length > 0 ? (
              <DonutBreakdownChart slices={sourceSlices} centerLabel="TOTAL LEADS" />
            ) : (
              <Text style={[typography.body, { color: theme.textMuted }]}>
                No leads recorded in this date range yet.
              </Text>
            )}
          </GlassCard>

          {/* Upcoming Meetings */}
          <GlassCard style={styles.sectionCard} delayIndex={10}>
            <View style={styles.sectionHeader}>
              <Text style={[typography.h2, { color: theme.textPrimary }]}>Upcoming Meetings</Text>
              <CalendarBlank size={20} color={theme.brand.primary} />
            </View>
            {data.upcomingMeetings.length > 0 ? (
              <View style={{ gap: spacing.sm }}>
                {data.upcomingMeetings.map((m) => (
                  <View
                    key={m.id}
                    style={[
                      styles.listItem,
                      { backgroundColor: theme.surfaceMuted, borderColor: theme.borderSubtle },
                    ]}
                  >
                    <Text style={[typography.h3, { color: theme.textPrimary }]}>{m.title}</Text>
                    <Text style={[typography.caption, { color: theme.textSecondary, marginTop: 2 }]}>
                      {m.meetingDate} • {m.startTime}–{m.endTime} • {m.meetingType}
                    </Text>
                    <Text style={[typography.micro, { color: theme.brand.accent, marginTop: 2 }]}>
                      {m.clientOrLeadName ?? 'Internal'} • Owner: {m.assignedEmployeeName}
                    </Text>
                  </View>
                ))}
              </View>
            ) : (
              <Text style={[typography.body, { color: theme.textMuted }]}>
                No upcoming meetings scheduled.
              </Text>
            )}
          </GlassCard>

          {/* Today's Tasks */}
          <GlassCard style={styles.sectionCard} delayIndex={11}>
            <View style={styles.sectionHeader}>
              <Text style={[typography.h2, { color: theme.textPrimary }]}>Today&apos;s Tasks</Text>
              <CheckCircle size={20} color={theme.success} />
            </View>
            {data.todaysTasks.length > 0 ? (
              <View style={{ gap: spacing.sm }}>
                {data.todaysTasks.map((t) => (
                  <View
                    key={t.id}
                    style={[
                      styles.listItem,
                      { backgroundColor: theme.surfaceMuted, borderColor: theme.borderSubtle },
                    ]}
                  >
                    <View style={styles.taskRow}>
                      <Text style={[typography.h3, { color: theme.textPrimary, flex: 1 }]}>
                        {t.title}
                      </Text>
                      <Text style={[typography.micro, { color: theme.warning }]}>
                        {t.priority.toUpperCase()}
                      </Text>
                    </View>
                    <Text style={[typography.caption, { color: theme.textSecondary, marginTop: 2 }]}>
                      {t.status} • {t.assignedEmployeeName}
                      {t.relatedClientName ? ` • ${t.relatedClientName}` : ''}
                    </Text>
                  </View>
                ))}
              </View>
            ) : (
              <Text style={[typography.body, { color: theme.textMuted }]}>
                No pending tasks due today.
              </Text>
            )}
          </GlassCard>

          {/* Admin-only Employee Performance */}
          {data.scope === 'Admin' ? (
            <GlassCard style={styles.sectionCard} delayIndex={12}>
              <Text style={[typography.h2, { color: theme.textPrimary, marginBottom: 4 }]}>
                Employee Performance
              </Text>
              <Text style={[typography.caption, { color: theme.textMuted, marginBottom: spacing.md }]}>
                Live conversion, tasks, and revenue collection per team member
              </Text>
              {data.employeePerformance.length > 0 ? (
                <View style={{ gap: spacing.sm }}>
                  {data.employeePerformance.map((emp) => (
                    <View
                      key={emp.employeeId}
                      style={[
                        styles.listItem,
                        { backgroundColor: theme.surfaceMuted, borderColor: theme.borderSubtle },
                      ]}
                    >
                      <View style={styles.taskRow}>
                        <Text style={[typography.h3, { color: theme.textPrimary, flex: 1 }]}>
                          {emp.fullName}
                        </Text>
                        <Text style={[typography.h3, { color: theme.success }]}>
                          ₹{Math.round(emp.revenueCollected).toLocaleString('en-IN')}
                        </Text>
                      </View>
                      <Text style={[typography.caption, { color: theme.textSecondary, marginTop: 2 }]}>
                        {emp.designation} • Leads: {emp.assignedLeads} ({emp.convertedLeads} won) •
                        Tasks: {emp.completedTasks}
                      </Text>
                    </View>
                  ))}
                </View>
              ) : (
                <Text style={[typography.body, { color: theme.textMuted }]}>
                  No active employee activity recorded in this window.
                </Text>
              )}
            </GlassCard>
          ) : null}
        </>
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: {
    paddingHorizontal: spacing.lg,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.md,
    gap: spacing.md,
  },
  rolePill: {
    paddingHorizontal: spacing.md,
    paddingVertical: 5,
    borderRadius: radii.full,
    borderWidth: 1,
  },
  filterRow: {
    gap: spacing.sm,
    paddingBottom: spacing.md,
  },
  filterChip: {
    paddingHorizontal: spacing.md + 2,
    paddingVertical: spacing.sm,
    borderRadius: radii.full,
    borderWidth: 1,
  },
  customDateRow: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  dateInput: {
    flex: 1,
    borderWidth: 1,
    borderRadius: radii.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  heroCard: {
    borderRadius: radii.xl,
    padding: spacing.xl,
    marginBottom: spacing.md,
  },
  heroTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },
  heroIconBox: {
    width: 44,
    height: 44,
    borderRadius: radii.md,
    backgroundColor: 'rgba(255, 255, 255, 0.18)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroMetricsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: spacing.lg,
    paddingTop: spacing.md,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255, 255, 255, 0.2)',
  },
  heroMetricItem: {
    flex: 1,
  },
  heroDivider: {
    width: 1,
    height: 28,
    backgroundColor: 'rgba(255, 255, 255, 0.25)',
    marginHorizontal: spacing.md,
  },
  kpiGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    gap: spacing.md,
    marginBottom: spacing.md,
  },
  kpiCard: {
    width: '47.5%',
  },
  kpiHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  sectionCard: {
    marginBottom: spacing.md,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.md,
  },
  conversionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: spacing.xs + 2,
    borderBottomWidth: 1,
    gap: spacing.sm,
  },
  listItem: {
    padding: spacing.md,
    borderRadius: radii.md,
    borderWidth: 1,
  },
  taskRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  notifBtn: {
    width: 38,
    height: 38,
    borderRadius: radii.md,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badge: {
    position: 'absolute',
    top: -4,
    right: -4,
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    paddingHorizontal: 4,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeText: {
    color: '#FFFFFF',
    fontSize: 10,
    fontWeight: '700',
  },
});
