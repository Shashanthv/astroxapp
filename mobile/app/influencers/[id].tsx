import React, { useState } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft,
  ChatCircleText,
  PencilSimple,
  Phone,
  Plus,
  Trash,
  X,
} from 'phosphor-react-native';
import { useAppTheme } from '../../src/theme/ThemeProvider';
import { radii, spacing, typography } from '../../src/theme/tokens';
import {
  InfluencerDeliverableType,
  InfluencerTaskStatus,
  influencersApi,
} from '../../src/api/influencersApi';
import { ApiClientError } from '../../src/api/client';
import { dialPhoneNumber, openWhatsAppChat } from '../../src/utils/linkingActions';
import { GlassCard } from '../../src/components/ui/GlassCard';
import { PrimaryButton } from '../../src/components/ui/PrimaryButton';
import { SkeletonBox } from '../../src/components/ui/SkeletonBox';
import { StatusFeedbackBanner } from '../../src/components/ui/StatusFeedbackBanner';
import { DatePickerField } from '../../src/components/ui/DatePickerField';

const DELIVERABLES: InfluencerDeliverableType[] = ['Reel', 'Post', 'Story', 'YouTubeVideo', 'Short', 'Other'];
const TASK_STATUSES: InfluencerTaskStatus[] = ['Pending', 'InProgress', 'Submitted', 'Approved', 'Paid'];

export default function InfluencerDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const influencerId = typeof id === 'string' ? id : '';
  const { theme } = useAppTheme();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const queryClient = useQueryClient();

  const [taskModal, setTaskModal] = useState(false);
  const [tTitle, setTTitle] = useState('');
  const [tType, setTType] = useState<InfluencerDeliverableType>('Reel');
  const [tDue, setTDue] = useState('');
  const [tFee, setTFee] = useState('');
  const [tDesc, setTDesc] = useState('');
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ variant: 'success' | 'error'; msg: string } | null>(null);

  const { data: inf, isLoading, isFetching, error, refetch } = useQuery({
    queryKey: ['influencers', 'detail', influencerId],
    queryFn: () => influencersApi.getById(influencerId),
    enabled: Boolean(influencerId),
  });

  const handleAddTask = async () => {
    if (!tTitle.trim()) {
      setFeedback({ variant: 'error', msg: 'Deliverable title is required.' });
      return;
    }
    setBusy(true);
    setFeedback(null);
    try {
      await influencersApi.addTask(influencerId, {
        title: tTitle.trim(),
        deliverableType: tType,
        dueDate: tDue.trim() || null,
        fee: Number(tFee) || inf?.ratePerDeliverable || 0,
        description: tDesc.trim() || null,
      });
      setTaskModal(false);
      setTTitle('');
      setTDue('');
      setTFee('');
      setTDesc('');
      await queryClient.invalidateQueries({ queryKey: ['influencers'] });
      setFeedback({ variant: 'success', msg: 'Deliverable task added.' });
    } catch (err) {
      setFeedback({ variant: 'error', msg: err instanceof ApiClientError ? err.message : 'Unable to add task.' });
    } finally {
      setBusy(false);
    }
  };

  const handleStatusChange = async (taskId: string, nextStatus: InfluencerTaskStatus) => {
    try {
      await influencersApi.updateTaskStatus(influencerId, taskId, nextStatus);
      await queryClient.invalidateQueries({ queryKey: ['influencers'] });
    } catch (err) {
      setFeedback({ variant: 'error', msg: err instanceof ApiClientError ? err.message : 'Status update failed.' });
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: theme.background }}>
      <ScrollView
        contentContainerStyle={[
          styles.content,
          { paddingTop: Math.max(insets.top, spacing.md) + 8, paddingBottom: 40 },
        ]}
        refreshControl={
          <RefreshControl
            refreshing={isFetching && !isLoading}
            onRefresh={() => {
              void refetch();
            }}
            tintColor={theme.brand.primary}
          />
        }
      >
        <View style={styles.topBar}>
          <Pressable
            onPress={() => router.back()}
            style={[styles.iconBtn, { backgroundColor: theme.surface, borderColor: theme.border }]}
          >
            <ArrowLeft size={20} color={theme.textPrimary} />
          </Pressable>
          <Text style={[typography.h1, { color: theme.textPrimary, flex: 1 }]} numberOfLines={1}>
            {inf?.name ?? 'Influencer'}
          </Text>
          {inf ? (
            <Pressable
              onPress={() => router.push({ pathname: '/influencers/create', params: { influencerId: inf.id } } as never)}
              style={[styles.iconBtn, { backgroundColor: theme.surface, borderColor: theme.border }]}
            >
              <PencilSimple size={18} color={theme.textPrimary} />
            </Pressable>
          ) : null}
        </View>

        {feedback ? (
          <View style={{ marginBottom: spacing.md }}>
            <StatusFeedbackBanner variant={feedback.variant} message={feedback.msg} />
          </View>
        ) : null}

        {error ? (
          <StatusFeedbackBanner variant="error" message={(error as Error).message || 'Unable to load influencer.'} />
        ) : isLoading || !inf ? (
          <SkeletonBox height={220} />
        ) : (
          <>
            <GlassCard style={{ marginBottom: spacing.md }}>
              <Text style={[typography.micro, { color: theme.brand.accent }]}>
                {inf.platform.toUpperCase()} • {inf.status.toUpperCase()}
              </Text>
              <Text style={[typography.h2, { color: theme.textPrimary, marginTop: 4 }]}>{inf.handle}</Text>
              <Text style={[typography.body, { color: theme.textSecondary, marginTop: 2 }]}>
                {inf.followersCount.toLocaleString('en-IN')} followers • {inf.engagementRate}% ER • ₹{Math.round(inf.ratePerDeliverable).toLocaleString('en-IN')}/post
              </Text>
              {inf.niche || inf.city ? (
                <Text style={[typography.caption, { color: theme.textMuted, marginTop: 4 }]}>
                  {[inf.niche, inf.city].filter(Boolean).join(' • ')}
                </Text>
              ) : null}

              {inf.phoneNumber ? (
                <View style={styles.commRow}>
                  <Pressable
                    onPress={() => void dialPhoneNumber(inf.phoneNumber!)}
                    style={[styles.commBtn, { backgroundColor: theme.brand.primarySoft }]}
                  >
                    <Phone size={16} color={theme.brand.primary} weight="bold" />
                    <Text style={[typography.caption, { color: theme.brand.primary }]}>Call</Text>
                  </Pressable>
                  <Pressable
                    onPress={() => void openWhatsAppChat(inf.phoneNumber!)}
                    style={[styles.commBtn, { backgroundColor: theme.successSoft }]}
                  >
                    <ChatCircleText size={16} color={theme.success} weight="bold" />
                    <Text style={[typography.caption, { color: theme.success }]}>WhatsApp</Text>
                  </Pressable>
                </View>
              ) : null}
            </GlassCard>

            <View style={styles.sectionHead}>
              <Text style={[typography.h3, { color: theme.textPrimary }]}>
                Deliverables & Tasks ({inf.tasks.length})
              </Text>
              <Pressable
                onPress={() => {
                  setTFee(String(inf.ratePerDeliverable || ''));
                  setTaskModal(true);
                }}
                style={[styles.addBtn, { backgroundColor: theme.brand.primary }]}
              >
                <Plus size={15} color="#FFFFFF" weight="bold" />
                <Text style={[typography.caption, { color: '#FFFFFF' }]}>Add Task</Text>
              </Pressable>
            </View>

            {inf.tasks.length === 0 ? (
              <GlassCard>
                <Text style={[typography.body, { color: theme.textMuted }]}>
                  No deliverables assigned yet. Tap &quot;Add Task&quot; to assign a Reel, Post, Story, or Video.
                </Text>
              </GlassCard>
            ) : (
              inf.tasks.map((t) => (
                <GlassCard key={t.id} style={{ marginBottom: spacing.sm }}>
                  <View style={styles.rowBetween}>
                    <View style={{ flex: 1 }}>
                      <Text style={[typography.micro, { color: theme.brand.accent }]}>
                        {t.deliverableType.toUpperCase()} • ₹{Math.round(t.fee).toLocaleString('en-IN')}
                        {t.dueDate ? ` • DUE ${t.dueDate}` : ''}
                      </Text>
                      <Text style={[typography.h3, { color: theme.textPrimary, marginTop: 2 }]}>{t.title}</Text>
                      {t.description ? (
                        <Text style={[typography.caption, { color: theme.textSecondary, marginTop: 2 }]}>
                          {t.description}
                        </Text>
                      ) : null}
                    </View>
                    <Pressable
                      onPress={async () => {
                        await influencersApi.deleteTask(influencerId, t.id);
                        await queryClient.invalidateQueries({ queryKey: ['influencers'] });
                      }}
                    >
                      <Trash size={16} color={theme.danger} />
                    </Pressable>
                  </View>

                  <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6, marginTop: spacing.sm }}>
                    {TASK_STATUSES.map((st) => {
                      const active = t.status === st;
                      return (
                        <Pressable
                          key={st}
                          onPress={() => void handleStatusChange(t.id, st)}
                          style={[
                            styles.statusChip,
                            {
                              backgroundColor: active ? theme.brand.primary : theme.surfaceMuted,
                              borderColor: active ? theme.brand.primary : theme.border,
                            },
                          ]}
                        >
                          <Text style={[typography.micro, { color: active ? '#FFFFFF' : theme.textSecondary }]}>{st}</Text>
                        </Pressable>
                      );
                    })}
                  </ScrollView>
                </GlassCard>
              ))
            )}
          </>
        )}
      </ScrollView>

      <Modal visible={taskModal} transparent animationType="slide" onRequestClose={() => setTaskModal(false)}>
        <KeyboardAvoidingView style={styles.modalBackdrop} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
          <View style={[styles.modalCard, { backgroundColor: theme.surfaceElevated, borderColor: theme.border }]}>
            <View style={styles.rowBetween}>
              <Text style={[typography.h2, { color: theme.textPrimary }]}>New Deliverable Task</Text>
              <Pressable onPress={() => setTaskModal(false)}>
                <X size={20} color={theme.textMuted} />
              </Pressable>
            </View>
            <ScrollView keyboardShouldPersistTaps="handled" style={{ maxHeight: 420 }}>
              <TextInput
                value={tTitle}
                onChangeText={setTTitle}
                placeholder="Deliverable title (e.g. Product Launch Reel) *"
                placeholderTextColor={theme.textMuted}
                style={[styles.input, { color: theme.textPrimary, borderColor: theme.border, backgroundColor: theme.surface }]}
              />
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6, marginBottom: spacing.sm }}>
                {DELIVERABLES.map((d) => {
                  const active = tType === d;
                  return (
                    <Pressable
                      key={d}
                      onPress={() => setTType(d)}
                      style={[
                        styles.statusChip,
                        {
                          backgroundColor: active ? theme.brand.primary : theme.surface,
                          borderColor: active ? theme.brand.primary : theme.border,
                        },
                      ]}
                    >
                      <Text style={[typography.caption, { color: active ? '#FFFFFF' : theme.textSecondary }]}>{d}</Text>
                    </Pressable>
                  );
                })}
              </ScrollView>
              <View style={{ flexDirection: 'row', gap: spacing.sm, marginBottom: spacing.sm }}>
                <DatePickerField label="Due Date" value={tDue} onChange={setTDue} placeholder="Due date" allowClear />
                <View style={{ flex: 1 }}>
                  <Text style={[typography.micro, { color: theme.textMuted, marginBottom: 4 }]}>Fee (INR)</Text>
                  <TextInput
                    value={tFee}
                    onChangeText={setTFee}
                    keyboardType="numeric"
                    placeholder="5000"
                    placeholderTextColor={theme.textMuted}
                    style={[styles.input, { marginBottom: 0, color: theme.textPrimary, borderColor: theme.border, backgroundColor: theme.surface }]}
                  />
                </View>
              </View>
              <TextInput
                value={tDesc}
                onChangeText={setTDesc}
                multiline
                placeholder="Brief, script notes, hashtags..."
                placeholderTextColor={theme.textMuted}
                style={[styles.input, { minHeight: 70, textAlignVertical: 'top', color: theme.textPrimary, borderColor: theme.border, backgroundColor: theme.surface }]}
              />
              <PrimaryButton title="Save Deliverable" loading={busy} onPress={handleAddTask} />
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: spacing.lg },
  topBar: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, marginBottom: spacing.lg },
  iconBtn: {
    width: 40,
    height: 40,
    borderRadius: radii.full,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  commRow: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.md },
  commBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 10,
    borderRadius: radii.md,
  },
  sectionHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: spacing.sm },
  addBtn: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 12, paddingVertical: 7, borderRadius: radii.full },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  statusChip: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: radii.full, borderWidth: 1 },
  modalBackdrop: { flex: 1, backgroundColor: 'rgba(6, 8, 18, 0.72)', justifyContent: 'center', paddingHorizontal: spacing.lg },
  modalCard: { borderRadius: radii.xl, borderWidth: 1, padding: spacing.xl },
  input: { borderWidth: 1, borderRadius: radii.md, paddingHorizontal: spacing.md, paddingVertical: 10, marginBottom: spacing.sm },
});
