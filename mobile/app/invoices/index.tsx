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
import { ArrowLeft, MagnifyingGlass, Plus, Receipt } from 'phosphor-react-native';
import { useAppTheme } from '../../src/theme/ThemeProvider';
import { radii, spacing, typography } from '../../src/theme/tokens';
import { useAuthStore } from '../../src/store/authStore';
import { PERMISSIONS } from '../../src/types/api';
import { INVOICE_STATUSES, InvoiceStatusType } from '../../src/types/commercial';
import { commercialApi } from '../../src/api/commercialApi';
import { GlassCard } from '../../src/components/ui/GlassCard';
import { SkeletonBox } from '../../src/components/ui/SkeletonBox';
import { StatusFeedbackBanner } from '../../src/components/ui/StatusFeedbackBanner';

export default function InvoicesListScreen() {
  const { theme } = useAppTheme();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const hasPermission = useAuthStore((s) => s.hasPermission);
  const canCreate = hasPermission(PERMISSIONS.INVOICES_CREATE);

  const [search, setSearch] = useState('');
  const [status, setStatus] = useState<InvoiceStatusType | undefined>(undefined);

  const { data, isLoading, isFetching, error, refetch } = useQuery({
    queryKey: ['invoices', { search, status }],
    queryFn: () =>
      commercialApi.listInvoices({
        search: search.trim() || undefined,
        status,
        page: 1,
        pageSize: 40,
      }),
  });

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
            <Text style={[typography.h1, { color: theme.textPrimary }]}>GST Invoices</Text>
            <Text style={[typography.caption, { color: theme.textMuted }]}>
              {data ? `${data.totalCount} invoices` : 'Billing & collections'}
            </Text>
          </View>
          {canCreate ? (
            <Pressable
              onPress={() => router.push('/invoices/create')}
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
            placeholder="Search invoice # or client name"
            placeholderTextColor={theme.textMuted}
            style={[typography.body, { color: theme.textPrimary, flex: 1 }]}
          />
        </View>

        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filterRow}>
          <Pressable
            onPress={() => setStatus(undefined)}
            style={[
              styles.chip,
              {
                backgroundColor: status === undefined ? theme.brand.primary : theme.surface,
                borderColor: status === undefined ? theme.brand.primary : theme.border,
              },
            ]}
          >
            <Text style={[typography.caption, { color: status === undefined ? '#FFFFFF' : theme.textSecondary }]}>
              All
            </Text>
          </Pressable>
          {INVOICE_STATUSES.map((st) => {
            const active = status === st;
            return (
              <Pressable
                key={st}
                onPress={() => setStatus(st)}
                style={[
                  styles.chip,
                  {
                    backgroundColor: active ? theme.brand.primary : theme.surface,
                    borderColor: active ? theme.brand.primary : theme.border,
                  },
                ]}
              >
                <Text style={[typography.caption, { color: active ? '#FFFFFF' : theme.textSecondary }]}>{st}</Text>
              </Pressable>
            );
          })}
        </ScrollView>
      </View>

      {error ? (
        <View style={{ paddingHorizontal: spacing.lg }}>
          <StatusFeedbackBanner variant="error" message={(error as Error).message || 'Unable to load invoices.'} />
        </View>
      ) : isLoading ? (
        <View style={{ paddingHorizontal: spacing.lg, gap: spacing.md }}>
          <SkeletonBox height={100} />
          <SkeletonBox height={100} />
        </View>
      ) : (
        <FlatList
          data={data?.items ?? []}
          keyExtractor={(item) => item.id}
          contentContainerStyle={[styles.listContent, { paddingBottom: 40 }]}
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
              <Receipt size={34} color={theme.textMuted} />
              <Text style={[typography.h3, { color: theme.textPrimary, marginTop: spacing.sm }]}>
                No invoices yet
              </Text>
              <Text style={[typography.caption, { color: theme.textMuted, marginTop: 4, textAlign: 'center' }]}>
                Create a GST invoice directly or convert an accepted quotation.
              </Text>
            </GlassCard>
          }
          renderItem={({ item, index }) => {
            const isOverdue = item.status === 'Overdue';
            const isPaid = item.status === 'Paid';
            const badgeColor = isPaid
              ? theme.success
              : isOverdue
              ? theme.danger
              : theme.brand.primary;
            const badgeBg = isPaid
              ? theme.successSoft
              : isOverdue
              ? theme.dangerSoft
              : theme.brand.primarySoft;

            return (
              <GlassCard
                delayIndex={index}
                onPress={() => router.push(`/invoices/${item.id}`)}
                style={{ marginBottom: spacing.md }}
              >
                <View style={styles.cardTop}>
                  <Text style={[typography.micro, { color: theme.brand.accent }]}>
                    {item.invoiceNumber} • {item.isInterState ? 'IGST' : 'CGST+SGST'}
                  </Text>
                  <View style={[styles.badge, { backgroundColor: badgeBg }]}>
                    <Text style={[typography.micro, { color: badgeColor }]}>
                      {item.status.toUpperCase()}
                    </Text>
                  </View>
                </View>

                <Text style={[typography.h3, { color: theme.textPrimary, marginTop: 4 }]}>
                  {item.clientNameSnapshot}
                </Text>

                <View style={styles.cardBottom}>
                  <Text style={[typography.caption, { color: theme.textMuted }]}>
                    Due: {item.dueDate} • Bal: ₹{Math.round(item.balanceDue).toLocaleString('en-IN')}
                  </Text>
                  <Text style={[typography.h3, { color: theme.textPrimary }]}>
                    ₹{Math.round(item.totalAmount).toLocaleString('en-IN')}
                  </Text>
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
  headerArea: { paddingHorizontal: spacing.lg, marginBottom: spacing.md },
  topBar: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, marginBottom: spacing.md },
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
  chip: { paddingHorizontal: spacing.md, paddingVertical: 6, borderRadius: radii.full, borderWidth: 1 },
  listContent: { paddingHorizontal: spacing.lg },
  cardTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  badge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: radii.full },
  cardBottom: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: spacing.sm },
  emptyCard: { alignItems: 'center', paddingVertical: spacing.xxl },
});
