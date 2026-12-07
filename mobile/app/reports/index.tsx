import React, { useMemo, useState } from 'react';
import {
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
import { useRouter } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowLeft,
  ChartBar,
  FilePdf,
  FileXls,
  User,
  X,
} from 'phosphor-react-native';
import { useAppTheme } from '../../src/theme/ThemeProvider';
import { radii, spacing, typography } from '../../src/theme/tokens';
import { useAuthStore } from '../../src/store/authStore';
import { PERMISSIONS } from '../../src/types/api';
import { ApiClientError } from '../../src/api/client';
import { employeesApi } from '../../src/api/employeesApi';
import { reportsApi } from '../../src/api/reportsApi';
import {
  BUSINESS_REPORT_CATALOG,
  BusinessReportType,
} from '../../src/types/reports';
import { GlassCard } from '../../src/components/ui/GlassCard';
import { SkeletonBox } from '../../src/components/ui/SkeletonBox';
import { StatusFeedbackBanner } from '../../src/components/ui/StatusFeedbackBanner';

export default function BusinessReportsScreen() {
  const { theme } = useAppTheme();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const hasPermission = useAuthStore((s) => s.hasPermission);

  const canViewSales = hasPermission(PERMISSIONS.REPORTS_VIEW_SALES);
  const canViewPerf = hasPermission(PERMISSIONS.REPORTS_VIEW_PERFORMANCE);
  const canViewAudit = hasPermission(PERMISSIONS.ACTIVITY_LOGS_VIEW);

  const availableReports = useMemo(
    () =>
      BUSINESS_REPORT_CATALOG.filter((r) =>
        r.permissionKind === 'sales' ? canViewSales : canViewPerf
      ),
    [canViewSales, canViewPerf]
  );

  const today = new Date().toISOString().slice(0, 10);
  const defaultFrom = new Date(Date.now() - 60 * 86400_000).toISOString().slice(0, 10);

  const [selectedReport, setSelectedReport] = useState<BusinessReportType>(
    availableReports[0]?.type ?? 'RevenueSummary'
  );
  const [fromDate, setFromDate] = useState(defaultFrom);
  const [toDate, setToDate] = useState(today);
  const [employeeId, setEmployeeId] = useState<string | undefined>(undefined);
  const [employeeLabel, setEmployeeLabel] = useState<string | null>(null);
  const [empPickerOpen, setEmpPickerOpen] = useState(false);
  const [exportingFormat, setExportingFormat] = useState<'pdf' | 'xlsx' | null>(null);
  const [banner, setBanner] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  const { data: employeesData } = useQuery({
    queryKey: ['employees', 'report-filter'],
    queryFn: () => employeesApi.list({ status: 'Active', pageSize: 60 }),
    enabled: availableReports.length > 0,
  });

  const { data, isLoading, isFetching, error, refetch } = useQuery({
    queryKey: ['reports', selectedReport, { fromDate, toDate, employeeId }],
    queryFn: () =>
      reportsApi.getReport({
        reportType: selectedReport,
        fromDate,
        toDate,
        employeeId,
      }),
    enabled: availableReports.length > 0,
  });

  const handleExport = async (format: 'pdf' | 'xlsx') => {
    setExportingFormat(format);
    setBanner(null);
    try {
      await reportsApi.downloadAndShareExport({
        reportType: selectedReport,
        format,
        fromDate,
        toDate,
        employeeId,
      });
      setBanner({ type: 'success', message: `${format.toUpperCase()} report ready.` });
    } catch (err) {
      setBanner({
        type: 'error',
        message: err instanceof ApiClientError ? err.message : `Unable to export ${format.toUpperCase()}.`,
      });
    } finally {
      setExportingFormat(null);
    }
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
            <Text style={[typography.h1, { color: theme.textPrimary }]}>Business Reports</Text>
            <Text style={[typography.caption, { color: theme.textMuted }]}>
              Live PostgreSQL analytics & PDF/Excel export
            </Text>
          </View>
          {canViewAudit ? (
            <Pressable
              onPress={() => router.push('/settings/activity-logs')}
              style={[styles.auditBtn, { backgroundColor: theme.surface, borderColor: theme.border }]}
            >
              <Text style={[typography.caption, { color: theme.brand.primary }]}>Audit Logs</Text>
            </Pressable>
          ) : null}
        </View>

        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
          {availableReports.map((item) => {
            const selected = selectedReport === item.type;
            return (
              <Pressable
                key={item.type}
                onPress={() => setSelectedReport(item.type)}
                style={[
                  styles.chip,
                  {
                    backgroundColor: selected ? theme.brand.primary : theme.surface,
                    borderColor: selected ? theme.brand.primary : theme.border,
                  },
                ]}
              >
                <Text style={[typography.caption, { color: selected ? '#FFFFFF' : theme.textSecondary }]}>
                  {item.label}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>
      </View>

      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={<RefreshControl refreshing={isFetching} onRefresh={() => { refetch(); }} />}
      >
        <GlassCard style={{ marginBottom: spacing.md }}>
          <View style={styles.filterRow}>
            <View style={{ flex: 1 }}>
              <Text style={[typography.caption, { color: theme.textSecondary }]}>From (YYYY-MM-DD)</Text>
              <TextInput
                value={fromDate}
                onChangeText={setFromDate}
                style={[styles.input, { color: theme.textPrimary, borderColor: theme.border, backgroundColor: theme.surfaceMuted }]}
              />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[typography.caption, { color: theme.textSecondary }]}>To (YYYY-MM-DD)</Text>
              <TextInput
                value={toDate}
                onChangeText={setToDate}
                style={[styles.input, { color: theme.textPrimary, borderColor: theme.border, backgroundColor: theme.surfaceMuted }]}
              />
            </View>
          </View>

          <Pressable
            onPress={() => setEmpPickerOpen(true)}
            style={[styles.empPickBtn, { borderColor: theme.border, backgroundColor: theme.surfaceMuted }]}
          >
            <User size={15} color={theme.brand.primary} />
            <Text style={[typography.caption, { color: theme.textPrimary, flex: 1 }]}>
              Employee Filter: {employeeLabel ?? 'All Employees'}
            </Text>
            {employeeId ? (
              <Pressable
                onPress={(e) => {
                  e.stopPropagation();
                  setEmployeeId(undefined);
                  setEmployeeLabel(null);
                }}
              >
                <Text style={[typography.caption, { color: theme.danger }]}>Clear</Text>
              </Pressable>
            ) : null}
          </Pressable>

          <View style={styles.exportRow}>
            <Pressable
              disabled={exportingFormat !== null}
              onPress={() => handleExport('pdf')}
              style={[styles.exportBtn, { backgroundColor: `${theme.danger}16`, borderColor: theme.danger }]}
            >
              <FilePdf size={17} color={theme.danger} />
              <Text style={[typography.caption, { color: theme.danger, fontWeight: '700' }]}>
                {exportingFormat === 'pdf' ? 'Exporting PDF...' : 'Export PDF'}
              </Text>
            </Pressable>
            <Pressable
              disabled={exportingFormat !== null}
              onPress={() => handleExport('xlsx')}
              style={[styles.exportBtn, { backgroundColor: `${theme.success}16`, borderColor: theme.success }]}
            >
              <FileXls size={17} color={theme.success} />
              <Text style={[typography.caption, { color: theme.success, fontWeight: '700' }]}>
                {exportingFormat === 'xlsx' ? 'Exporting Excel...' : 'Export Excel (.xlsx)'}
              </Text>
            </Pressable>
          </View>
        </GlassCard>

        {banner ? (
          <View style={{ marginBottom: spacing.md }}>
            <StatusFeedbackBanner variant={banner.type} message={banner.message} />
          </View>
        ) : null}
        {error ? (
          <View style={{ marginBottom: spacing.md }}>
            <StatusFeedbackBanner variant="error" message={(error as Error).message} />
          </View>
        ) : null}

        {isLoading || !data ? (
          <View style={{ gap: spacing.md }}>
            <SkeletonBox height={100} />
            <SkeletonBox height={220} />
          </View>
        ) : (
          <>
            <GlassCard style={{ marginBottom: spacing.md }}>
              <View style={styles.titleRow}>
                <ChartBar size={20} color={theme.brand.primary} weight="duotone" />
                <Text style={[typography.h2, { color: theme.textPrimary, flex: 1 }]}>
                  {data.title}
                </Text>
              </View>
              <Text style={[typography.caption, { color: theme.textSecondary, marginTop: 4 }]}>
                {data.description}
              </Text>

              <View style={styles.kpiGrid}>
                {data.summaryKpis.map((k) => (
                  <View
                    key={k.label}
                    style={[styles.kpiBox, { backgroundColor: theme.surfaceMuted, borderColor: theme.borderSubtle }]}
                  >
                    <Text style={[typography.caption, { color: theme.textMuted }]}>{k.label}</Text>
                    <Text style={[typography.h3, { color: theme.textPrimary, marginTop: 2 }]}>{k.value}</Text>
                  </View>
                ))}
              </View>
            </GlassCard>

            <GlassCard>
              <Text style={[typography.h3, { color: theme.textPrimary, marginBottom: spacing.sm }]}>
                Report Rows ({data.rows.length})
              </Text>
              {data.rows.length === 0 ? (
                <Text style={[typography.body, { color: theme.textMuted }]}>
                  No matching records in this period.
                </Text>
              ) : (
                <ScrollView horizontal showsHorizontalScrollIndicator>
                  <View>
                    <View style={[styles.tableRow, { backgroundColor: theme.brand.primary }]}>
                      {data.columns.map((col, idx) => (
                        <Text key={idx} style={styles.thCell}>
                          {col}
                        </Text>
                      ))}
                    </View>
                    {data.rows.map((row, rIdx) => (
                      <View
                        key={rIdx}
                        style={[
                          styles.tableRow,
                          {
                            backgroundColor: rIdx % 2 === 0 ? 'transparent' : theme.surfaceMuted,
                            borderBottomColor: theme.borderSubtle,
                            borderBottomWidth: 1,
                          },
                        ]}
                      >
                        {row.map((val, cIdx) => (
                          <Text
                            key={cIdx}
                            style={[styles.tdCell, { color: theme.textPrimary }]}
                            numberOfLines={2}
                          >
                            {val}
                          </Text>
                        ))}
                      </View>
                    ))}
                  </View>
                </ScrollView>
              )}
            </GlassCard>
          </>
        )}
      </ScrollView>

      <Modal visible={empPickerOpen} transparent animationType="slide">
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalSheet, { backgroundColor: theme.surface, borderColor: theme.border }]}>
            <View style={styles.modalHead}>
              <Text style={[typography.h2, { color: theme.textPrimary }]}>Filter by Employee</Text>
              <Pressable onPress={() => setEmpPickerOpen(false)}>
                <X size={22} color={theme.textPrimary} />
              </Pressable>
            </View>
            <ScrollView style={{ maxHeight: 360 }}>
              <Pressable
                onPress={() => {
                  setEmployeeId(undefined);
                  setEmployeeLabel(null);
                  setEmpPickerOpen(false);
                }}
                style={[styles.pickRow, { borderColor: theme.borderSubtle }]}
              >
                <Text style={[typography.h3, { color: theme.brand.primary }]}>All Employees</Text>
              </Pressable>
              {(employeesData?.items ?? []).map((e) => (
                <Pressable
                  key={e.id}
                  onPress={() => {
                    setEmployeeId(e.id);
                    setEmployeeLabel(e.fullName);
                    setEmpPickerOpen(false);
                  }}
                  style={[styles.pickRow, { borderColor: theme.borderSubtle }]}
                >
                  <Text style={[typography.h3, { color: theme.textPrimary }]}>{e.fullName}</Text>
                  <Text style={[typography.caption, { color: theme.textMuted }]}>
                    {e.designation} • {e.employeeCode}
                  </Text>
                </Pressable>
              ))}
            </ScrollView>
          </View>
        </View>
      </Modal>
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
  auditBtn: {
    paddingHorizontal: spacing.md,
    height: 36,
    borderRadius: radii.md,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chips: { gap: spacing.xs, paddingBottom: 4 },
  chip: {
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
    borderRadius: radii.full,
    borderWidth: 1,
  },
  content: { paddingHorizontal: spacing.lg, paddingBottom: 48 },
  filterRow: { flexDirection: 'row', gap: spacing.sm },
  input: {
    marginTop: 4,
    borderRadius: radii.md,
    borderWidth: 1,
    paddingHorizontal: spacing.md,
    height: 40,
    fontSize: 14,
  },
  empPickBtn: {
    marginTop: spacing.sm,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: spacing.md,
    height: 40,
    borderRadius: radii.md,
    borderWidth: 1,
  },
  exportRow: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.md },
  exportBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    height: 38,
    borderRadius: radii.md,
    borderWidth: 1,
  },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  kpiGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs, marginTop: spacing.md },
  kpiBox: {
    minWidth: '47%',
    flexGrow: 1,
    padding: spacing.sm,
    borderRadius: radii.md,
    borderWidth: 1,
  },
  tableRow: { flexDirection: 'row', alignItems: 'center' },
  thCell: {
    width: 120,
    padding: 8,
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '700',
  },
  tdCell: {
    width: 120,
    padding: 8,
    fontSize: 12,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.55)',
    justifyContent: 'flex-end',
  },
  modalSheet: {
    borderTopLeftRadius: radii.xl,
    borderTopRightRadius: radii.xl,
    borderWidth: 1,
    padding: spacing.lg,
  },
  modalHead: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: spacing.md,
  },
  pickRow: {
    paddingVertical: spacing.md,
    borderBottomWidth: 1,
  },
});
