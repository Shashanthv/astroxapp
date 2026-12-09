import React, { useState } from 'react';
import {
  Alert,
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
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, MagnifyingGlass, Package, PencilSimple, Plus, Power, Trash } from 'phosphor-react-native';
import { useAppTheme } from '../../src/theme/ThemeProvider';
import { radii, spacing, typography } from '../../src/theme/tokens';
import { useAuthStore } from '../../src/store/authStore';
import { PERMISSIONS } from '../../src/types/api';
import { commercialApi } from '../../src/api/commercialApi';
import { GlassCard } from '../../src/components/ui/GlassCard';
import { SkeletonBox } from '../../src/components/ui/SkeletonBox';
import { StatusFeedbackBanner } from '../../src/components/ui/StatusFeedbackBanner';

export default function ServicesCatalogueScreen() {
  const { theme } = useAppTheme();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const queryClient = useQueryClient();
  const hasPermission = useAuthStore((s) => s.hasPermission);

  const canManage = hasPermission(PERMISSIONS.SERVICES_MANAGE);
  const isAdmin = useAuthStore((s) => s.isAdmin());
  const [search, setSearch] = useState('');
  const [activeOnly, setActiveOnly] = useState(false);

  const { data, isLoading, isFetching, error, refetch } = useQuery({
    queryKey: ['services', { search, activeOnly }],
    queryFn: () =>
      commercialApi.listServices({
        search: search.trim() || undefined,
        activeOnly,
      }),
  });

  const toggleMutation = useMutation({
    mutationFn: ({ id, nextActive }: { id: string; nextActive: boolean }) =>
      commercialApi.setServiceActive(id, nextActive),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['services'] });
    },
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
            <Text style={[typography.h1, { color: theme.textPrimary }]}>Service Catalogue</Text>
            <Text style={[typography.caption, { color: theme.textMuted }]}>
              {data ? `${data.length} dynamic services` : 'Pricing & packages'}
            </Text>
          </View>
          {canManage ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              {isAdmin && (data?.length ?? 0) > 0 ? (
                <Pressable
                  onPress={() => {
                    Alert.alert(
                      'Remove All Services',
                      'Delete all services and packages from the database?',
                      [
                        { text: 'Cancel', style: 'cancel' },
                        {
                          text: 'Remove All',
                          style: 'destructive',
                          onPress: async () => {
                            await commercialApi.deleteAllServices();
                            await queryClient.invalidateQueries({ queryKey: ['services'] });
                          },
                        },
                      ]
                    );
                  }}
                  style={[styles.iconBtn, { backgroundColor: theme.dangerSoft, borderColor: theme.danger }]}
                >
                  <Trash size={17} color={theme.danger} />
                </Pressable>
              ) : null}
              <Pressable
                onPress={() => router.push('/services/create')}
                style={[styles.addBtn, { backgroundColor: theme.brand.primary }]}
              >
                <Plus size={18} color="#FFFFFF" weight="bold" />
                <Text style={[typography.caption, { color: '#FFFFFF' }]}>Add</Text>
              </Pressable>
            </View>
          ) : null}
        </View>

        <View style={[styles.searchBox, { backgroundColor: theme.surface, borderColor: theme.border }]}>
          <MagnifyingGlass size={18} color={theme.textMuted} />
          <TextInput
            value={search}
            onChangeText={setSearch}
            placeholder="Search service name or category"
            placeholderTextColor={theme.textMuted}
            style={[typography.body, { color: theme.textPrimary, flex: 1 }]}
          />
        </View>

        <View style={styles.filterRow}>
          {[
            { label: 'All Services', value: false },
            { label: 'Active Only', value: true },
          ].map((opt) => {
            const active = activeOnly === opt.value;
            return (
              <Pressable
                key={opt.label}
                onPress={() => setActiveOnly(opt.value)}
                style={[
                  styles.chip,
                  {
                    backgroundColor: active ? theme.brand.primary : theme.surface,
                    borderColor: active ? theme.brand.primary : theme.border,
                  },
                ]}
              >
                <Text style={[typography.caption, { color: active ? '#FFFFFF' : theme.textSecondary }]}>
                  {opt.label}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      {error ? (
        <View style={{ paddingHorizontal: spacing.lg }}>
          <StatusFeedbackBanner variant="error" message={(error as Error).message || 'Unable to load services.'} />
        </View>
      ) : isLoading ? (
        <View style={{ paddingHorizontal: spacing.lg, gap: spacing.md }}>
          <SkeletonBox height={110} />
          <SkeletonBox height={110} />
        </View>
      ) : (
        <FlatList
          data={data ?? []}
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
              <Package size={34} color={theme.textMuted} />
              <Text style={[typography.h3, { color: theme.textPrimary, marginTop: spacing.sm }]}>
                No services configured yet
              </Text>
              <Text style={[typography.caption, { color: theme.textMuted, marginTop: 4, textAlign: 'center' }]}>
                Administrators can add services and multiple pricing packages from here.
              </Text>
            </GlassCard>
          }
          renderItem={({ item, index }) => (
            <GlassCard delayIndex={index} style={{ marginBottom: spacing.md }}>
              <View style={styles.cardHeader}>
                <View style={{ flex: 1 }}>
                  <Text style={[typography.micro, { color: theme.brand.accent }]}>
                    {item.category.toUpperCase()} • {item.pricingModel}
                  </Text>
                  <Text style={[typography.h3, { color: theme.textPrimary, marginTop: 2 }]}>
                    {item.name}
                  </Text>
                </View>

                {canManage ? (
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                    <Pressable
                      onPress={() => router.push({ pathname: '/services/create', params: { serviceId: item.id } })}
                      style={[styles.statusBtn, { backgroundColor: theme.surfaceMuted }]}
                    >
                      <PencilSimple size={14} color={theme.textPrimary} />
                    </Pressable>
                    {isAdmin ? (
                      <Pressable
                        onPress={() => {
                          Alert.alert('Delete Service', `Delete "${item.name}"?`, [
                            { text: 'Cancel', style: 'cancel' },
                            {
                              text: 'Delete',
                              style: 'destructive',
                              onPress: async () => {
                                await commercialApi.deleteService(item.id);
                                await queryClient.invalidateQueries({ queryKey: ['services'] });
                              },
                            },
                          ]);
                        }}
                        style={[styles.statusBtn, { backgroundColor: theme.dangerSoft }]}
                      >
                        <Trash size={14} color={theme.danger} />
                      </Pressable>
                    ) : null}
                    <Pressable
                      onPress={() => toggleMutation.mutate({ id: item.id, nextActive: !item.isActive })}
                      style={[
                        styles.statusBtn,
                        {
                          backgroundColor: item.isActive ? theme.successSoft : theme.dangerSoft,
                        },
                      ]}
                    >
                      <Power size={14} color={item.isActive ? theme.success : theme.danger} />
                      <Text
                        style={[
                          typography.micro,
                          { color: item.isActive ? theme.success : theme.danger },
                        ]}
                      >
                        {item.isActive ? 'ACTIVE' : 'INACTIVE'}
                      </Text>
                    </Pressable>
                  </View>
                ) : null}
              </View>

              <Text style={[typography.body, { color: theme.textSecondary, marginTop: 4 }]}>
                {item.shortDescription}
              </Text>

              <View style={styles.priceRow}>
                <Text style={[typography.h3, { color: theme.textPrimary }]}>
                  ₹{Math.round(item.basePrice).toLocaleString('en-IN')}
                </Text>
                <Text style={[typography.caption, { color: theme.textMuted }]}>
                  GST {item.gstPercentage}% • {item.billingFrequency}
                </Text>
              </View>

              {item.packages.length > 0 ? (
                <View style={[styles.pkgBox, { borderTopColor: theme.borderSubtle }]}>
                  <Text style={[typography.micro, { color: theme.textMuted, marginBottom: 4 }]}>
                    PACKAGES ({item.packages.length})
                  </Text>
                  {item.packages.map((pkg) => (
                    <View key={pkg.id} style={styles.pkgRow}>
                      <Text style={[typography.caption, { color: theme.textPrimary }]}>
                        • {pkg.packageName}
                      </Text>
                      <Text style={[typography.caption, { color: theme.brand.primary }]}>
                        ₹{Math.round(pkg.price).toLocaleString('en-IN')} ({pkg.billingFrequency})
                      </Text>
                    </View>
                  ))}
                </View>
              ) : null}
            </GlassCard>
          )}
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
  filterRow: { flexDirection: 'row', gap: spacing.sm },
  chip: { paddingHorizontal: spacing.md, paddingVertical: 6, borderRadius: radii.full, borderWidth: 1 },
  listContent: { paddingHorizontal: spacing.lg },
  cardHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: spacing.sm },
  statusBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: radii.full,
  },
  priceRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: spacing.sm },
  pkgBox: { marginTop: spacing.md, paddingTop: spacing.sm, borderTopWidth: 1, gap: 4 },
  pkgRow: { flexDirection: 'row', justifyContent: 'space-between' },
  emptyCard: { alignItems: 'center', paddingVertical: spacing.xxl },
});
