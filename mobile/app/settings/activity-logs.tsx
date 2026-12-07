import React, { useState } from 'react';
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
import { ArrowLeft, ShieldCheck } from 'phosphor-react-native';
import { useAppTheme } from '../../src/theme/ThemeProvider';
import { radii, spacing, typography } from '../../src/theme/tokens';
import { reportsApi } from '../../src/api/reportsApi';
import { GlassCard } from '../../src/components/ui/GlassCard';
import { SkeletonBox } from '../../src/components/ui/SkeletonBox';
import { StatusFeedbackBanner } from '../../src/components/ui/StatusFeedbackBanner';

const ENTITY_FILTERS = ['All', 'Auth', 'Employee', 'Lead', 'Client', 'Quotation', 'Invoice', 'Task', 'Document'];

export default function ActivityLogsScreen() {
  const { theme } = useAppTheme();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const [entityFilter, setEntityFilter] = useState('All');

  const { data, isLoading, isFetching, error, refetch } = useQuery({
    queryKey: ['activity-logs', { entityFilter }],
    queryFn: () =>
      reportsApi.listActivityLogs({
        entityType: entityFilter === 'All' ? undefined : entityFilter,
        page: 1,
        pageSize: 80,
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
            <Text style={[typography.h1, { color: theme.textPrimary }]}>Activity Logs</Text>
            <Text style={[typography.caption, { color: theme.textMuted }]}>
              Security & operational audit trail ({data?.totalCount ?? 0})
            </Text>
          </View>
          <ShieldCheck size={24} color={theme.brand.primary} weight="duotone" />
        </View>

        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
          {ENTITY_FILTERS.map((f) => {
            const selected = entityFilter === f;
            return (
              <Pressable
                key={f}
                onPress={() => setEntityFilter(f)}
                style={[
                  styles.chip,
                  {
                    backgroundColor: selected ? theme.brand.primary : theme.surface,
                    borderColor: selected ? theme.brand.primary : theme.border,
                  },
                ]}
              >
                <Text style={[typography.caption, { color: selected ? '#FFFFFF' : theme.textSecondary }]}>
                  {f}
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
          <SkeletonBox height={84} />
          <SkeletonBox height={84} />
        </View>
      ) : (
        <FlatList
          data={data?.items ?? []}
          keyExtractor={(item) => item.id}
          refreshControl={<RefreshControl refreshing={isFetching} onRefresh={() => { refetch(); }} />}
          contentContainerStyle={styles.listContent}
          renderItem={({ item }) => (
            <GlassCard style={{ marginBottom: spacing.sm }}>
              <View style={styles.rowBetween}>
                <Text style={[typography.micro, { color: theme.brand.primary }]}>
                  {item.entityType} • {item.action}
                </Text>
                <Text style={[typography.caption, { color: theme.textMuted }]}>
                  {new Date(item.occurredAt).toLocaleString('en-IN')}
                </Text>
              </View>
              <Text style={[typography.body, { color: theme.textPrimary, marginTop: 4 }]}>
                {item.summary}
              </Text>
              <Text style={[typography.caption, { color: theme.textSecondary, marginTop: 4 }]}>
                Actor: {item.actorName}
              </Text>
            </GlassCard>
          )}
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
  chips: { gap: spacing.xs, paddingBottom: 4 },
  chip: {
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
    borderRadius: radii.full,
    borderWidth: 1,
  },
  listContent: { paddingHorizontal: spacing.lg, paddingBottom: 40 },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
});
