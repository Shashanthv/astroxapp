import React, { useState } from 'react';
import {
  Alert,
  Modal,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft,
  CheckCircle,
  PaperPlaneRight,
  Trash,
  WarningCircle,
  X,
  XCircle,
} from 'phosphor-react-native';
import { useAppTheme } from '../../src/theme/ThemeProvider';
import { radii, spacing, typography } from '../../src/theme/tokens';
import { useAuthStore } from '../../src/store/authStore';
import { PERMISSIONS } from '../../src/types/api';
import { ApiClientError } from '../../src/api/client';
import { TaskStatusEnum } from '../../src/types/operations';
import { operationsApi } from '../../src/api/operationsApi';
import { GlassCard } from '../../src/components/ui/GlassCard';
import { PrimaryButton } from '../../src/components/ui/PrimaryButton';
import { SkeletonBox } from '../../src/components/ui/SkeletonBox';
import { StatusFeedbackBanner } from '../../src/components/ui/StatusFeedbackBanner';

export default function TaskDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { theme } = useAppTheme();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const queryClient = useQueryClient();
  const hasPermission = useAuthStore((s) => s.hasPermission);

  const canAssign = hasPermission(PERMISSIONS.TASKS_ASSIGN);
  const canUpdateStatus = hasPermission(PERMISSIONS.TASKS_UPDATE_STATUS) || canAssign;

  const [commentText, setCommentText] = useState('');
  const [isReviewRequest, setIsReviewRequest] = useState(false);
  const [reviewModal, setReviewModal] = useState<boolean | null>(null); // true=approve, false=reject
  const [reviewNote, setReviewNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [banner, setBanner] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  const { data, isLoading, isFetching, error, refetch } = useQuery({
    queryKey: ['tasks', id],
    queryFn: () => operationsApi.getTask(id!),
    enabled: Boolean(id),
  });

  const invalidateTasks = async () => {
    await queryClient.invalidateQueries({ queryKey: ['tasks'] });
    await queryClient.invalidateQueries({ queryKey: ['dashboard'] });
  };

  const handleStatusChange = async (nextStatus: TaskStatusEnum) => {
    if (!id) return;
    setBusy(true);
    setBanner(null);
    try {
      await operationsApi.updateTaskStatus(id, { status: nextStatus });
      setBanner({ type: 'success', message: `Task moved to ${nextStatus}.` });
      await invalidateTasks();
    } catch (err) {
      setBanner({
        type: 'error',
        message: err instanceof ApiClientError ? err.message : 'Unable to update task status.',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleAddComment = async () => {
    if (!id || !commentText.trim()) {
      setBanner({ type: 'error', message: 'Enter a comment or deliverable note first.' });
      return;
    }
    setBusy(true);
    setBanner(null);
    try {
      await operationsApi.addTaskComment(id, {
        content: commentText.trim(),
        isReviewRequest,
      });
      setCommentText('');
      setIsReviewRequest(false);
      setBanner({
        type: 'success',
        message: isReviewRequest
          ? 'Deliverable submitted for review.'
          : 'Comment posted.',
      });
      await invalidateTasks();
    } catch (err) {
      setBanner({
        type: 'error',
        message: err instanceof ApiClientError ? err.message : 'Unable to post comment.',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleReviewSubmit = async () => {
    if (!id || reviewModal === null) return;
    setBusy(true);
    setBanner(null);
    try {
      await operationsApi.reviewTask(id, {
        approved: reviewModal,
        comment: reviewNote.trim() || undefined,
      });
      setReviewModal(null);
      setReviewNote('');
      setBanner({
        type: 'success',
        message: reviewModal ? 'Task approved and completed.' : 'Changes requested.',
      });
      await invalidateTasks();
    } catch (err) {
      setBanner({
        type: 'error',
        message: err instanceof ApiClientError ? err.message : 'Unable to submit review.',
      });
    } finally {
      setBusy(false);
    }
  };

  const confirmDelete = () => {
    if (!id) return;
    Alert.alert('Delete Task', 'Soft-delete this task from active operations?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          setBusy(true);
          try {
            await operationsApi.deleteTask(id);
            await invalidateTasks();
            router.back();
          } catch (err) {
            setBanner({
              type: 'error',
              message: err instanceof ApiClientError ? err.message : 'Delete failed.',
            });
          } finally {
            setBusy(false);
          }
        },
      },
    ]);
  };

  return (
    <View style={[styles.container, { backgroundColor: theme.background }]}>
      <View style={[styles.header, { paddingTop: Math.max(insets.top, spacing.md) + 8 }]}>
        <Pressable
          onPress={() => router.back()}
          style={[styles.iconBtn, { backgroundColor: theme.surface, borderColor: theme.border }]}
        >
          <ArrowLeft size={20} color={theme.textPrimary} />
        </Pressable>
        <Text style={[typography.h1, { color: theme.textPrimary, flex: 1 }]} numberOfLines={1}>
          {data?.title ?? 'Task Detail'}
        </Text>
        {canAssign ? (
          <Pressable
            onPress={confirmDelete}
            style={[styles.iconBtn, { backgroundColor: theme.surface, borderColor: theme.border }]}
          >
            <Trash size={18} color={theme.danger} />
          </Pressable>
        ) : null}
      </View>

      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={<RefreshControl refreshing={isFetching} onRefresh={() => { refetch(); }} />}
      >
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
            <SkeletonBox height={140} />
            <SkeletonBox height={160} />
          </View>
        ) : (
          <>
            <GlassCard style={{ marginBottom: spacing.md }}>
              <View style={styles.rowBetween}>
                <Text style={[typography.caption, { color: theme.brand.primary, fontWeight: '700' }]}>
                  {data.priority} Priority
                </Text>
                <Text style={[typography.caption, { color: theme.textSecondary, fontWeight: '700' }]}>
                  {data.status}
                </Text>
              </View>

              <Text style={[typography.h2, { color: theme.textPrimary, marginTop: 6 }]}>
                {data.title}
              </Text>
              {data.description ? (
                <Text style={[typography.body, { color: theme.textSecondary, marginTop: 6 }]}>
                  {data.description}
                </Text>
              ) : null}

              <View style={styles.metaList}>
                <Text style={[typography.caption, { color: theme.textSecondary }]}>
                  Assigned to: {data.assignedEmployeeName}
                </Text>
                <Text style={[typography.caption, { color: theme.textSecondary }]}>
                  Assigned by: {data.createdByEmployeeName}
                </Text>
                {data.relatedClientName ? (
                  <Text style={[typography.caption, { color: theme.textSecondary }]}>
                    Client: {data.relatedClientName}
                  </Text>
                ) : null}
                {data.relatedLeadName ? (
                  <Text style={[typography.caption, { color: theme.textSecondary }]}>
                    Lead: {data.relatedLeadName}
                  </Text>
                ) : null}
                {data.dueDateUtc ? (
                  <View style={styles.inlineWarn}>
                    {data.isOverdue ? <WarningCircle size={15} color={theme.danger} weight="fill" /> : null}
                    <Text
                      style={[
                        typography.caption,
                        { color: data.isOverdue ? theme.danger : theme.textSecondary },
                      ]}
                    >
                      Due: {new Date(data.dueDateUtc).toLocaleString('en-IN')}
                      {data.isOverdue ? ' (OVERDUE)' : ''}
                    </Text>
                  </View>
                ) : null}
              </View>

              {canUpdateStatus && data.status !== 'Completed' && data.status !== 'Cancelled' ? (
                <View style={styles.statusRow}>
                  {(['Pending', 'InProgress', 'UnderReview'] as TaskStatusEnum[]).map((st) => {
                    const current = data.status === st;
                    return (
                      <Pressable
                        key={st}
                        disabled={busy || current}
                        onPress={() => handleStatusChange(st)}
                        style={[
                          styles.statusChip,
                          {
                            backgroundColor: current ? theme.brand.primary : theme.surfaceMuted,
                            borderColor: current ? theme.brand.primary : theme.border,
                          },
                        ]}
                      >
                        <Text
                          style={[
                            typography.caption,
                            { color: current ? '#FFFFFF' : theme.textSecondary },
                          ]}
                        >
                          {st}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              ) : null}

              {canAssign &&
              (data.status === 'UnderReview' || data.status === 'InProgress' || data.status === 'Pending') ? (
                <View style={styles.reviewRow}>
                  <Pressable
                    disabled={busy}
                    onPress={() => setReviewModal(true)}
                    style={[styles.reviewBtn, { backgroundColor: `${theme.success}18`, borderColor: theme.success }]}
                  >
                    <CheckCircle size={16} color={theme.success} />
                    <Text style={[typography.caption, { color: theme.success }]}>Approve & Complete</Text>
                  </Pressable>
                  <Pressable
                    disabled={busy}
                    onPress={() => setReviewModal(false)}
                    style={[styles.reviewBtn, { backgroundColor: `${theme.warning}18`, borderColor: theme.warning }]}
                  >
                    <XCircle size={16} color={theme.warning} />
                    <Text style={[typography.caption, { color: theme.warning }]}>Request Changes</Text>
                  </Pressable>
                </View>
              ) : null}
            </GlassCard>

            {canUpdateStatus ? (
              <GlassCard style={{ marginBottom: spacing.md }}>
                <Text style={[typography.h3, { color: theme.textPrimary, marginBottom: spacing.xs }]}>
                  Add Update or Deliverable Note
                </Text>
                <TextInput
                  value={commentText}
                  onChangeText={setCommentText}
                  placeholder="Share progress note, link to deliverable, or blocker..."
                  placeholderTextColor={theme.textMuted}
                  multiline
                  style={[
                    styles.input,
                    styles.multiline,
                    { color: theme.textPrimary, borderColor: theme.border, backgroundColor: theme.surfaceMuted },
                  ]}
                />
                <View style={styles.switchRow}>
                  <Text style={[typography.caption, { color: theme.textSecondary }]}>
                    Submit deliverable for review (moves to UnderReview)
                  </Text>
                  <Switch value={isReviewRequest} onValueChange={setIsReviewRequest} />
                </View>
                <PrimaryButton
                  title={isReviewRequest ? 'Submit for Review' : 'Post Comment'}
                  loading={busy}
                  onPress={handleAddComment}
                />
              </GlassCard>
            ) : null}

            <Text style={[typography.h2, { color: theme.textPrimary, marginBottom: spacing.sm }]}>
              Activity & Comments ({data.comments.length})
            </Text>
            {data.comments.length === 0 ? (
              <GlassCard>
                <Text style={[typography.body, { color: theme.textMuted }]}>No comments yet.</Text>
              </GlassCard>
            ) : (
              data.comments.map((c) => (
                <GlassCard key={c.id} style={{ marginBottom: spacing.sm }}>
                  <View style={styles.rowBetween}>
                    <Text style={[typography.caption, { color: theme.brand.primary, fontWeight: '700' }]}>
                      {c.authorEmployeeName}
                      {c.isReviewRequest ? ' • Review Request' : ''}
                    </Text>
                    <Text style={[typography.caption, { color: theme.textMuted }]}>
                      {new Date(c.createdAtUtc).toLocaleString('en-IN')}
                    </Text>
                  </View>
                  <Text style={[typography.body, { color: theme.textPrimary, marginTop: 4 }]}>
                    {c.content}
                  </Text>
                </GlassCard>
              ))
            )}
          </>
        )}
      </ScrollView>

      <Modal visible={reviewModal !== null} transparent animationType="slide">
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalSheet, { backgroundColor: theme.surface, borderColor: theme.border }]}>
            <View style={styles.rowBetween}>
              <Text style={[typography.h2, { color: theme.textPrimary }]}>
                {reviewModal ? 'Approve Task' : 'Request Changes'}
              </Text>
              <Pressable onPress={() => setReviewModal(null)}>
                <X size={22} color={theme.textPrimary} />
              </Pressable>
            </View>
            <Text style={[typography.caption, { color: theme.textSecondary, marginTop: spacing.sm }]}>
              Review Feedback (Optional)
            </Text>
            <TextInput
              value={reviewNote}
              onChangeText={setReviewNote}
              multiline
              placeholder={reviewModal ? 'Looks great, ready for launch' : 'What needs revision?'}
              placeholderTextColor={theme.textMuted}
              style={[
                styles.input,
                styles.multiline,
                {
                  color: theme.textPrimary,
                  borderColor: theme.border,
                  backgroundColor: theme.surfaceMuted,
                  marginBottom: spacing.md,
                },
              ]}
            />
            <PrimaryButton
              title={reviewModal ? 'Approve & Mark Completed' : 'Send Back to InProgress'}
              loading={busy}
              onPress={handleReviewSubmit}
            />
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.sm,
  },
  iconBtn: {
    width: 40,
    height: 40,
    borderRadius: radii.md,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  content: { paddingHorizontal: spacing.lg, paddingBottom: 48 },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  metaList: { gap: 4, marginTop: spacing.md },
  inlineWarn: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  statusRow: { flexDirection: 'row', gap: spacing.xs, marginTop: spacing.md, flexWrap: 'wrap' },
  statusChip: {
    paddingHorizontal: spacing.md,
    paddingVertical: 7,
    borderRadius: radii.full,
    borderWidth: 1,
  },
  reviewRow: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.md },
  reviewBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    height: 38,
    borderRadius: radii.md,
    borderWidth: 1,
  },
  input: {
    marginTop: 6,
    borderRadius: radii.md,
    borderWidth: 1,
    paddingHorizontal: spacing.md,
    fontSize: 15,
  },
  multiline: { height: 84, paddingTop: spacing.sm, textAlignVertical: 'top' },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginVertical: spacing.sm,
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
});
