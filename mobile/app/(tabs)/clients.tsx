import React, { useState } from 'react';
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
import { useQuery } from '@tanstack/react-query';
import { Briefcase, MagnifyingGlass, Plus } from 'phosphor-react-native';
import { useAppTheme } from '../../src/theme/ThemeProvider';
import { radii, spacing, typography } from '../../src/theme/tokens';
import { useAuthStore } from '../../src/store/authStore';
import { PERMISSIONS } from '../../src/types/api';
import { ClientStatusType } from '../../src/types/crm';
import { crmApi } from '../../src/api/crmApi';
import { dialPhoneNumber, openWhatsAppChat } from '../../src/utils/linkingActions';
import { SwipeableCrmCard } from '../../src/components/crm/SwipeableCrmCard';
import { GlassCard } from '../../src/components/ui/GlassCard';
import { SkeletonBox } from '../../src/components/ui/SkeletonBox';
import { StatusFeedbackBanner } from '../../src/components/ui/StatusFeedbackBanner';

const CLIENT_FILTERS: { label: string; value?: ClientStatusType }[] = [
  { label: 'All' },
  { label: 'Active', value: 'Active' },
  { label: 'On Hold', value: 'OnHold' },
  { label: 'Inactive', value: 'Inactive' },
  { label: 'Churned', value: 'Churned' },
];

export default function ClientsScreen() {
  const { theme } = useAppTheme();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const hasPermission = useAuthStore((s) => s.hasPermission);

  const canViewClients =
    hasPermission(PERMISSIONS.CLIENTS_VIEW_ALL) ||
    hasPermission(PERMISSIONS.CLIENTS_VIEW_PERMITTED);
  const canCreate = hasPermission(PERMISSIONS.CLIENTS_CREATE);

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<ClientStatusType | undefined>(undefined);

  const { data, isLoading, isFetching, error, refetch } = useQuery({
    queryKey: ['clients', { search, statusFilter }],
    queryFn: () =>
      crmApi.listClients({
        search: search.trim() || undefined,
        status: statusFilter,
        page: 1,
        pageSize: 40,
      }),
    enabled: canViewClients,
  });

  if (!canViewClients) {
    return (
      <View
        style={[
          styles.container,
          { backgroundColor: theme.background, paddingTop: Math.max(insets.top, spacing.md) + 12, paddingHorizontal: spacing.lg },
        ]}
      >
        <StatusFeedbackBanner variant="warning" message="You do not have permission to view client records." />
      </View>
    );
  }

  return (
    <View style={[styles.container, { backgroundColor: theme.background }]}>
      <View style={[styles.headerArea, { paddingTop: Math.max(insets.top, spacing.md) + 8 }]}>
        <View style={styles.topRow}>
          <View style={{ flex: 1 }}>
            <Text style={[typography.h1, { color: theme.textPrimary }]}>Clients CRM</Text>
            <Text style={[typography.caption, { color: theme.textMuted }]}>
              {data ? `${data.totalCount} client accounts • Swipe for Call / WhatsApp` : 'Customer accounts'}
            </Text>
          </View>

          {canCreate ? (
            <Pressable
              onPress={() => router.push('/clients/create')}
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
            placeholder="Search client business, contact, code, or industry"
            placeholderTextColor={theme.textMuted}
            style={[typography.body, { color: theme.textPrimary, flex: 1 }]}
          />
        </View>

        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filterRow}>
          {CLIENT_FILTERS.map((f) => {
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
                <Text style={[typography.caption, { color: active ? '#FFFFFF' : theme.textSecondary }]}>
                  {f.label}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>
      </View>

      {error ? (
        <View style={{ paddingHorizontal: spacing.lg }}>
          <StatusFeedbackBanner variant="error" message={(error as Error).message || 'Failed to load clients.'} />
        </View>
      ) : isLoading ? (
        <View style={{ paddingHorizontal: spacing.lg, gap: spacing.md }}>
          <SkeletonBox height={100} />
          <SkeletonBox height={100} />
          <SkeletonBox height={100} />
        </View>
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
              <Briefcase size={34} color={theme.textMuted} />
              <Text style={[typography.h3, { color: theme.textPrimary, marginTop: spacing.sm }]}>
                No client accounts yet
              </Text>
              <Text style={[typography.caption, { color: theme.textMuted, marginTop: 4, textAlign: 'center' }]}>
                Add a client directly or convert a Won lead from the pipeline.
              </Text>
            </GlassCard>
          }
          renderItem={({ item, index }) => (
            <SwipeableCrmCard
              index={index}
              rightSwipeLabel="WhatsApp"
              leftSwipeLabel="Call"
              onSwipeRight={() => {
                void openWhatsAppChat(item.whatsAppNumber ?? item.mobileNumber);
              }}
              onSwipeLeft={() => {
                void dialPhoneNumber(item.mobileNumber);
              }}
              onPress={() => router.push(`/clients/${item.id}`)}
            >
              <View style={styles.cardTop}>
                <Text style={[typography.h3, { color: theme.textPrimary, flex: 1 }]} numberOfLines={1}>
                  {item.businessName}
                </Text>
                <View
                  style={[
                    styles.badge,
                    { backgroundColor: item.status === 'Active' ? theme.successSoft : theme.warningSoft },
                  ]}
                >
                  <Text
                    style={[
                      typography.micro,
                      { color: item.status === 'Active' ? theme.success : theme.warning },
                    ]}
                  >
                    {item.status.toUpperCase()}
                  </Text>
                </View>
              </View>

              <Text style={[typography.caption, { color: theme.textSecondary, marginTop: 3 }]}>
                {item.contactPerson} • {item.mobileNumber}
                {item.industry ? ` • ${item.industry}` : ''}
              </Text>
              <Text style={[typography.micro, { color: theme.brand.accent, marginTop: 6 }]}>
                {item.clientCode} • Since {item.clientSince}
                {item.assignedAccountManagerName ? ` • AM: ${item.assignedAccountManagerName}` : ''}
              </Text>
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
  chip: { paddingHorizontal: spacing.md, paddingVertical: 6, borderRadius: radii.full, borderWidth: 1 },
  listContent: { paddingHorizontal: spacing.lg },
  cardTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
  badge: { paddingHorizontal: 9, paddingVertical: 3, borderRadius: radii.full },
  emptyCard: { alignItems: 'center', paddingVertical: spacing.xxl },
});
