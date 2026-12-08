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
import { ArrowLeft, MagnifyingGlass, Megaphone, Plus } from 'phosphor-react-native';
import { useAppTheme } from '../../src/theme/ThemeProvider';
import { radii, spacing, typography } from '../../src/theme/tokens';
import { influencersApi } from '../../src/api/influencersApi';
import { GlassCard } from '../../src/components/ui/GlassCard';
import { SkeletonBox } from '../../src/components/ui/SkeletonBox';
import { StatusFeedbackBanner } from '../../src/components/ui/StatusFeedbackBanner';

const PLATFORMS = ['All', 'Instagram', 'YouTube', 'LinkedIn', 'X'] as const;

export default function InfluencersListScreen() {
  const { theme } = useAppTheme();
  const insets = useSafeAreaInsets();
  const router = useRouter();

  const [search, setSearch] = useState('');
  const [platform, setPlatform] = useState<string>('All');

  const { data, isLoading, isFetching, error, refetch } = useQuery({
    queryKey: ['influencers', { search, platform }],
    queryFn: () =>
      influencersApi.list({
        search: search.trim() || undefined,
        platform: platform === 'All' ? undefined : platform,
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
            <Text style={[typography.h1, { color: theme.textPrimary }]}>Influencer Hub</Text>
            <Text style={[typography.caption, { color: theme.textMuted }]}>
              {data ? `${data.length} creators & deliverables` : 'Creator campaigns & tasks'}
            </Text>
          </View>
          <Pressable
            onPress={() => router.push('/influencers/create' as never)}
            style={[styles.addBtn, { backgroundColor: theme.brand.primary }]}
          >
            <Plus size={18} color="#FFFFFF" weight="bold" />
            <Text style={[typography.caption, { color: '#FFFFFF' }]}>Add</Text>
          </Pressable>
        </View>

        <View style={[styles.searchBox, { backgroundColor: theme.surface, borderColor: theme.border }]}>
          <MagnifyingGlass size={18} color={theme.textMuted} />
          <TextInput
            value={search}
            onChangeText={setSearch}
            placeholder="Search creator name, @handle, niche..."
            placeholderTextColor={theme.textMuted}
            style={[typography.body, { color: theme.textPrimary, flex: 1 }]}
          />
        </View>

        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filterRow}>
          {PLATFORMS.map((p) => {
            const active = platform === p;
            return (
              <Pressable
                key={p}
                onPress={() => setPlatform(p)}
                style={[
                  styles.chip,
                  {
                    backgroundColor: active ? theme.brand.primary : theme.surface,
                    borderColor: active ? theme.brand.primary : theme.border,
                  },
                ]}
              >
                <Text style={[typography.caption, { color: active ? '#FFFFFF' : theme.textSecondary }]}>
                  {p}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>
      </View>

      {error ? (
        <View style={{ paddingHorizontal: spacing.lg }}>
          <StatusFeedbackBanner variant="error" message={(error as Error).message || 'Unable to load influencers.'} />
        </View>
      ) : isLoading ? (
        <View style={{ paddingHorizontal: spacing.lg, gap: spacing.md }}>
          <SkeletonBox height={100} />
          <SkeletonBox height={100} />
        </View>
      ) : (
        <FlatList
          data={data ?? []}
          keyExtractor={(item) => item.id}
          contentContainerStyle={{ paddingHorizontal: spacing.lg, paddingBottom: 40 }}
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
              <Megaphone size={32} color={theme.textMuted} />
              <Text style={[typography.h3, { color: theme.textPrimary, marginTop: spacing.sm }]}>
                No influencers added yet
              </Text>
              <Text style={[typography.caption, { color: theme.textMuted, marginTop: 4, textAlign: 'center' }]}>
                Add creators to track deliverables (Reels, Posts, Videos), deadlines, and payouts.
              </Text>
            </GlassCard>
          }
          renderItem={({ item, index }) => (
            <Pressable onPress={() => router.push(`/influencers/${item.id}` as never)}>
              <GlassCard delayIndex={index} style={{ marginBottom: spacing.md }}>
                <View style={styles.cardRow}>
                  <View style={{ flex: 1 }}>
                    <Text style={[typography.micro, { color: theme.brand.accent }]}>
                      {item.platform.toUpperCase()} • {item.status.toUpperCase()}
                    </Text>
                    <Text style={[typography.h3, { color: theme.textPrimary, marginTop: 2 }]}>
                      {item.name}
                    </Text>
                    <Text style={[typography.caption, { color: theme.textSecondary }]}>
                      {item.handle} {item.niche ? `• ${item.niche}` : ''}
                    </Text>
                  </View>
                  <View style={{ alignItems: 'flex-end' }}>
                    <Text style={[typography.h3, { color: theme.textPrimary }]}>
                      ₹{Math.round(item.ratePerDeliverable).toLocaleString('en-IN')}
                    </Text>
                    <Text style={[typography.caption, { color: theme.textMuted }]}>
                      {item.followersCount.toLocaleString('en-IN')} followers
                    </Text>
                  </View>
                </View>

                <View style={[styles.footerRow, { borderTopColor: theme.borderSubtle }]}>
                  <Text style={[typography.caption, { color: theme.textMuted }]}>
                    {item.totalTasks} deliverables • {item.pendingTasks} pending
                  </Text>
                  <Text style={[typography.caption, { color: theme.brand.primary }]}>Manage Tasks →</Text>
                </View>
              </GlassCard>
            </Pressable>
          )}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  headerArea: { paddingHorizontal: spacing.lg, paddingBottom: spacing.sm },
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
    gap: 5,
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: radii.full,
  },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    borderWidth: 1,
    borderRadius: radii.md,
    paddingHorizontal: spacing.md,
    paddingVertical: 10,
    marginBottom: spacing.sm,
  },
  filterRow: { gap: spacing.sm, paddingBottom: spacing.sm },
  chip: { paddingHorizontal: spacing.md, paddingVertical: 7, borderRadius: radii.full, borderWidth: 1 },
  emptyCard: { alignItems: 'center', paddingVertical: spacing.xxl },
  cardRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: spacing.sm },
  footerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: spacing.md,
    paddingTop: spacing.sm,
    borderTopWidth: 1,
  },
});
