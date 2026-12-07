import React, { useMemo, useState } from 'react';
import {
  FlatList,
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
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowsLeftRight,
  Funnel,
  Kanban,
  ListBullets,
  MagnifyingGlass,
  Plus,
} from 'phosphor-react-native';
import { useAppTheme } from '../../src/theme/ThemeProvider';
import { radii, spacing, typography } from '../../src/theme/tokens';
import { useAuthStore } from '../../src/store/authStore';
import { PERMISSIONS } from '../../src/types/api';
import { LEAD_STATUSES, LeadStatusType, LeadSummaryDto } from '../../src/types/crm';
import { crmApi } from '../../src/api/crmApi';
import { dialPhoneNumber, openWhatsAppChat } from '../../src/utils/linkingActions';
import { SwipeableCrmCard } from '../../src/components/crm/SwipeableCrmCard';
import { GlassCard } from '../../src/components/ui/GlassCard';
import { SkeletonBox } from '../../src/components/ui/SkeletonBox';
import { StatusFeedbackBanner } from '../../src/components/ui/StatusFeedbackBanner';

const SORTS: { key: string; label: string }[] = [
  { key: 'newest', label: 'Recent' },
  { key: 'budget_desc', label: 'High Budget' },
  { key: 'followup', label: 'Follow-Up' },
];

export default function LeadsScreen() {
  const { theme } = useAppTheme();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const queryClient = useQueryClient();
  const hasPermission = useAuthStore((s) => s.hasPermission);

  const canViewLeads =
    hasPermission(PERMISSIONS.LEADS_VIEW_ALL) ||
    hasPermission(PERMISSIONS.LEADS_VIEW_ASSIGNED);
  const canCreate = hasPermission(PERMISSIONS.LEADS_CREATE);

  const [viewMode, setViewMode] = useState<'list' | 'kanban'>('list');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<LeadStatusType | undefined>(undefined);
  const [sortBy, setSortBy] = useState('newest');

  const { data, isLoading, isFetching, error, refetch } = useQuery({
    queryKey: ['leads', { search, statusFilter: viewMode === 'kanban' ? undefined : statusFilter, sortBy }],
    queryFn: () =>
      crmApi.listLeads({
        search: search.trim() || undefined,
        status: viewMode === 'kanban' ? undefined : statusFilter,
        sortBy,
        page: 1,
        pageSize: viewMode === 'kanban' ? 100 : 40,
      }),
    enabled: canViewLeads,
  });

  const stageMutation = useMutation({
    mutationFn: ({ id, status }: { id: string; status: LeadStatusType }) =>
      crmApi.changeLeadStatus(id, status),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['leads'] });
      await queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    },
  });

  const kanbanBuckets = useMemo(() => {
    const map = new Map<LeadStatusType, LeadSummaryDto[]>();
    for (const st of LEAD_STATUSES) map.set(st, []);
    for (const lead of data?.items ?? []) {
      map.get(lead.status)?.push(lead);
    }
    return map;
  }, [data]);

  const advanceStage = (lead: LeadSummaryDto) => {
    const idx = LEAD_STATUSES.indexOf(lead.status);
    if (idx >= 0 && idx < LEAD_STATUSES.length - 2) {
      stageMutation.mutate({ id: lead.id, status: LEAD_STATUSES[idx + 1] });
    }
  };

  if (!canViewLeads) {
    return (
      <View
        style={[
          styles.container,
          { backgroundColor: theme.background, paddingTop: Math.max(insets.top, spacing.md) + 12, paddingHorizontal: spacing.lg },
        ]}
      >
        <StatusFeedbackBanner variant="warning" message="You do not have permission to view leads." />
      </View>
    );
  }

  return (
    <View style={[styles.container, { backgroundColor: theme.background }]}>
      <View style={[styles.headerArea, { paddingTop: Math.max(insets.top, spacing.md) + 8 }]}>
        <View style={styles.topRow}>
          <View style={{ flex: 1 }}>
            <Text style={[typography.h1, { color: theme.textPrimary }]}>Leads Pipeline</Text>
            <Text style={[typography.caption, { color: theme.textMuted }]}>
              {data ? `${data.totalCount} leads • Swipe cards for Call / WhatsApp` : 'CRM Pipeline'}
            </Text>
          </View>

          <View style={styles.topActions}>
            <Pressable
              onPress={() => setViewMode(viewMode === 'list' ? 'kanban' : 'list')}
              style={[styles.iconBtn, { backgroundColor: theme.surface, borderColor: theme.border }]}
            >
              {viewMode === 'list' ? (
                <Kanban size={20} color={theme.brand.accent} />
              ) : (
                <ListBullets size={20} color={theme.brand.primary} />
              )}
            </Pressable>

            {canCreate ? (
              <Pressable
                onPress={() => router.push('/leads/create')}
                style={[styles.addBtn, { backgroundColor: theme.brand.primary }]}
              >
                <Plus size={18} color="#FFFFFF" weight="bold" />
                <Text style={[typography.caption, { color: '#FFFFFF' }]}>New</Text>
              </Pressable>
            ) : null}
          </View>
        </View>

        <View style={[styles.searchBox, { backgroundColor: theme.surface, borderColor: theme.border }]}>
          <MagnifyingGlass size={18} color={theme.textMuted} />
          <TextInput
            value={search}
            onChangeText={setSearch}
            placeholder="Search business, contact, phone, or city"
            placeholderTextColor={theme.textMuted}
            style={[typography.body, { color: theme.textPrimary, flex: 1 }]}
          />
        </View>

        {viewMode === 'list' ? (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filterRow}>
            <Pressable
              onPress={() => setStatusFilter(undefined)}
              style={[
                styles.chip,
                {
                  backgroundColor: statusFilter === undefined ? theme.brand.primary : theme.surface,
                  borderColor: statusFilter === undefined ? theme.brand.primary : theme.border,
                },
              ]}
            >
              <Text style={[typography.caption, { color: statusFilter === undefined ? '#FFFFFF' : theme.textSecondary }]}>
                All
              </Text>
            </Pressable>
            {LEAD_STATUSES.map((st) => {
              const active = statusFilter === st;
              return (
                <Pressable
                  key={st}
                  onPress={() => setStatusFilter(st)}
                  style={[
                    styles.chip,
                    {
                      backgroundColor: active ? theme.brand.primary : theme.surface,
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
            {SORTS.map((s) => {
              const active = sortBy === s.key;
              return (
                <Pressable
                  key={s.key}
                  onPress={() => setSortBy(s.key)}
                  style={[
                    styles.chip,
                    {
                      backgroundColor: active ? theme.brand.accentSoft : theme.surface,
                      borderColor: active ? theme.brand.accent : theme.border,
                    },
                  ]}
                >
                  <Text style={[typography.caption, { color: active ? theme.brand.accent : theme.textMuted }]}>
                    Sort: {s.label}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>
        ) : null}
      </View>

      {error ? (
        <View style={{ paddingHorizontal: spacing.lg }}>
          <StatusFeedbackBanner variant="error" message={(error as Error).message || 'Failed to load leads.'} />
        </View>
      ) : isLoading ? (
        <View style={{ paddingHorizontal: spacing.lg, gap: spacing.md }}>
          <SkeletonBox height={104} />
          <SkeletonBox height={104} />
          <SkeletonBox height={104} />
        </View>
      ) : viewMode === 'kanban' ? (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.kanbanScroll}
        >
          {LEAD_STATUSES.map((stage) => {
            const stageLeads = kanbanBuckets.get(stage) ?? [];
            const totalBudget = stageLeads.reduce((acc, l) => acc + (l.estimatedBudget ?? 0), 0);
            return (
              <View
                key={stage}
                style={[styles.kanbanColumn, { backgroundColor: theme.surface, borderColor: theme.border }]}
              >
                <View style={[styles.kanbanHeader, { borderBottomColor: theme.borderSubtle }]}>
                  <Text style={[typography.h3, { color: theme.textPrimary }]}>
                    {stage} ({stageLeads.length})
                  </Text>
                  <Text style={[typography.micro, { color: theme.brand.accent }]}>
                    ₹{Math.round(totalBudget).toLocaleString('en-IN')}
                  </Text>
                </View>

                <ScrollView contentContainerStyle={{ padding: spacing.sm, gap: spacing.sm }}>
                  {stageLeads.length === 0 ? (
                    <Text style={[typography.caption, { color: theme.textMuted, padding: spacing.sm }]}>
                      No leads in {stage}
                    </Text>
                  ) : (
                    stageLeads.map((item) => (
                      <GlassCard
                        key={item.id}
                        onPress={() => router.push(`/leads/${item.id}`)}
                        style={{ padding: spacing.md }}
                      >
                        <Text style={[typography.h3, { color: theme.textPrimary }]} numberOfLines={1}>
                          {item.businessName}
                        </Text>
                        <Text style={[typography.caption, { color: theme.textSecondary, marginTop: 2 }]}>
                          {item.contactPerson} • {item.leadSourceName}
                        </Text>
                        <View style={styles.kanbanFooter}>
                          <Text style={[typography.micro, { color: theme.success }]}>
                            ₹{Math.round(item.estimatedBudget ?? 0).toLocaleString('en-IN')}
                          </Text>
                          {stage !== 'Won' && stage !== 'Lost' ? (
                            <Pressable
                              onPress={() => advanceStage(item)}
                              style={[styles.advanceBtn, { backgroundColor: theme.brand.primarySoft }]}
                            >
                              <ArrowsLeftRight size={13} color={theme.brand.primary} />
                              <Text style={[typography.micro, { color: theme.brand.primary }]}>Next</Text>
                            </Pressable>
                          ) : null}
                        </View>
                      </GlassCard>
                    ))
                  )}
                </ScrollView>
              </View>
            );
          })}
        </ScrollView>
      ) : (
        <FlatList
          data={data?.items ?? []}
          keyExtractor={(item) => item.id}
          contentContainerStyle={[styles.listContent, { paddingBottom: 110 }]}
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
              <Funnel size={34} color={theme.textMuted} />
              <Text style={[typography.h3, { color: theme.textPrimary, marginTop: spacing.sm }]}>
                No leads yet
              </Text>
              <Text style={[typography.caption, { color: theme.textMuted, marginTop: 4, textAlign: 'center' }]}>
                Create a lead to start tracking prospects through your sales pipeline.
              </Text>
            </GlassCard>
          }
          renderItem={({ item, index }) => (
            <SwipeableCrmCard
              index={index}
              rightSwipeLabel="WhatsApp"
              leftSwipeLabel="Call"
              onSwipeRight={() => {
                void openWhatsAppChat(
                  item.whatsAppNumber ?? item.phoneNumber,
                  `Hi ${item.contactPerson}, following up from AstroX Digital Marketing.`
                );
              }}
              onSwipeLeft={() => {
                void dialPhoneNumber(item.phoneNumber);
              }}
              onPress={() => router.push(`/leads/${item.id}`)}
            >
              <View style={styles.cardTop}>
                <Text style={[typography.h3, { color: theme.textPrimary, flex: 1 }]} numberOfLines={1}>
                  {item.businessName}
                </Text>
                <View style={[styles.badge, { backgroundColor: theme.brand.primarySoft }]}>
                  <Text style={[typography.micro, { color: theme.brand.primary }]}>
                    {item.status}
                  </Text>
                </View>
              </View>

              <Text style={[typography.caption, { color: theme.textSecondary, marginTop: 3 }]}>
                {item.contactPerson} • {item.phoneNumber} • {item.leadSourceName}
              </Text>

              <View style={styles.cardBottom}>
                <Text style={[typography.micro, { color: theme.brand.accent }]}>
                  {item.leadCode} • {item.priority}
                  {item.assignedEmployeeName ? ` • ${item.assignedEmployeeName}` : ''}
                </Text>
                {item.estimatedBudget ? (
                  <Text style={[typography.caption, { color: theme.success }]}>
                    ₹{Math.round(item.estimatedBudget).toLocaleString('en-IN')}
                  </Text>
                ) : null}
              </View>
            </SwipeableCrmCard>
          )}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  headerArea: { paddingHorizontal: spacing.lg, marginBottom: spacing.md },
  topRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginBottom: spacing.md },
  topActions: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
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
  filterRow: { gap: spacing.sm, paddingVertical: 2 },
  chip: {
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
    borderRadius: radii.full,
    borderWidth: 1,
  },
  listContent: { paddingHorizontal: spacing.lg },
  cardTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
  badge: { paddingHorizontal: 9, paddingVertical: 3, borderRadius: radii.full },
  cardBottom: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: spacing.sm,
  },
  emptyCard: { alignItems: 'center', paddingVertical: spacing.xxl },
  kanbanScroll: { paddingHorizontal: spacing.lg, gap: spacing.md, paddingBottom: 110 },
  kanbanColumn: {
    width: 265,
    borderRadius: radii.lg,
    borderWidth: 1,
    maxHeight: '95%',
  },
  kanbanHeader: {
    padding: spacing.md,
    borderBottomWidth: 1,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  kanbanFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: spacing.sm,
  },
  advanceBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: radii.full,
  },
});
