import React, { useState } from 'react';
import {
  Linking,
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
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft,
  CalendarBlank,
  CheckCircle,
  Clock,
  ListChecks,
  MapPin,
  NotePencil,
  VideoCamera,
  X,
  XCircle,
} from 'phosphor-react-native';
import { useAppTheme } from '../../src/theme/ThemeProvider';
import { radii, spacing, typography } from '../../src/theme/tokens';
import { useAuthStore } from '../../src/store/authStore';
import { PERMISSIONS } from '../../src/types/api';
import { ApiClientError } from '../../src/api/client';
import { operationsApi } from '../../src/api/operationsApi';
import {
  ANDROID_CHANNELS,
  scheduleLocalAndroidNotification,
} from '../../src/utils/notifications';
import { GlassCard } from '../../src/components/ui/GlassCard';
import { PrimaryButton } from '../../src/components/ui/PrimaryButton';
import { SkeletonBox } from '../../src/components/ui/SkeletonBox';
import { StatusFeedbackBanner } from '../../src/components/ui/StatusFeedbackBanner';

type TaskPriority = 'Low' | 'Medium' | 'High' | 'Urgent';

export default function MeetingDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { theme } = useAppTheme();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const queryClient = useQueryClient();
  const hasPermission = useAuthStore((s) => s.hasPermission);

  const canManageMeeting = hasPermission(PERMISSIONS.MEETINGS_SCHEDULE);
  const canAddNotes = hasPermission(PERMISSIONS.MEETING_NOTES_CREATE);
  const canAssignTasks = hasPermission(PERMISSIONS.TASKS_ASSIGN);

  const [banner, setBanner] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const [busyAction, setBusyAction] = useState(false);

  // Reschedule modal
  const [rescheduleOpen, setRescheduleOpen] = useState(false);
  const [newDate, setNewDate] = useState('');
  const [newStart, setNewStart] = useState('');
  const [newEnd, setNewEnd] = useState('');
  const [newLocation, setNewLocation] = useState('');

  // Note modal
  const [noteOpen, setNoteOpen] = useState(false);
  const [summary, setSummary] = useState('');
  const [discussionPoints, setDiscussionPoints] = useState('');
  const [clientRequirements, setClientRequirements] = useState('');
  const [decisionsTaken, setDecisionsTaken] = useState('');
  const [promisedDeliverables, setPromisedDeliverables] = useState('');
  const [followUpActions, setFollowUpActions] = useState('');

  // Convert note to task modal
  const [taskModalNoteId, setTaskModalNoteId] = useState<string | null>(null);
  const [taskTitle, setTaskTitle] = useState('');
  const [taskDesc, setTaskDesc] = useState('');
  const [taskPriority, setTaskPriority] = useState<TaskPriority>('High');

  const { data, isLoading, isFetching, error, refetch } = useQuery({
    queryKey: ['meetings', id],
    queryFn: () => operationsApi.getMeeting(id!),
    enabled: Boolean(id),
  });

  const invalidateAll = async () => {
    await queryClient.invalidateQueries({ queryKey: ['meetings'] });
    await queryClient.invalidateQueries({ queryKey: ['dashboard'] });
  };

  const openReschedule = () => {
    if (!data) return;
    setNewDate(data.meetingDate);
    setNewStart(data.startTime.slice(0, 5));
    setNewEnd(data.endTime.slice(0, 5));
    setNewLocation(data.location ?? '');
    setRescheduleOpen(true);
  };

  const handleReschedule = async () => {
    if (!id) return;
    setBusyAction(true);
    setBanner(null);
    try {
      const startNorm = newStart.length === 5 ? `${newStart}:00` : newStart;
      const endNorm = newEnd.length === 5 ? `${newEnd}:00` : newEnd;
      const updated = await operationsApi.rescheduleMeeting(id, {
        meetingDate: newDate,
        startTime: startNorm,
        endTime: endNorm,
        location: newLocation.trim() || undefined,
      });

      const startLocal = new Date(`${newDate}T${startNorm}`);
      if (!Number.isNaN(startLocal.getTime()) && data) {
        await scheduleLocalAndroidNotification({
          title: `Rescheduled Meeting: ${updated.title}`,
          body: `${updated.meetingDate} at ${newStart}`,
          triggerDate: new Date(startLocal.getTime() - updated.reminderMinutesBefore * 60_000),
          channelId: ANDROID_CHANNELS.MEETINGS,
        }).catch(() => undefined);
      }

      setRescheduleOpen(false);
      setBanner({ type: 'success', message: 'Meeting rescheduled.' });
      await invalidateAll();
    } catch (err) {
      setBanner({
        type: 'error',
        message: err instanceof ApiClientError ? err.message : 'Unable to reschedule.',
      });
    } finally {
      setBusyAction(false);
    }
  };

  const handleStatusAction = async (kind: 'complete' | 'cancel') => {
    if (!id) return;
    setBusyAction(true);
    setBanner(null);
    try {
      if (kind === 'complete') {
        await operationsApi.completeMeeting(id);
        setBanner({ type: 'success', message: 'Meeting marked as completed.' });
      } else {
        await operationsApi.cancelMeeting(id);
        setBanner({ type: 'success', message: 'Meeting cancelled.' });
      }
      await invalidateAll();
    } catch (err) {
      setBanner({
        type: 'error',
        message: err instanceof ApiClientError ? err.message : 'Action failed.',
      });
    } finally {
      setBusyAction(false);
    }
  };

  const handleAddNote = async () => {
    if (!id || !summary.trim()) {
      setBanner({ type: 'error', message: 'Note summary is required.' });
      return;
    }
    setBusyAction(true);
    setBanner(null);
    try {
      await operationsApi.addMeetingNote(id, {
        summary: summary.trim(),
        discussionPoints: discussionPoints.trim() || undefined,
        clientRequirements: clientRequirements.trim() || undefined,
        decisionsTaken: decisionsTaken.trim() || undefined,
        promisedDeliverables: promisedDeliverables.trim() || undefined,
        followUpActions: followUpActions.trim() || undefined,
      });
      setSummary('');
      setDiscussionPoints('');
      setClientRequirements('');
      setDecisionsTaken('');
      setPromisedDeliverables('');
      setFollowUpActions('');
      setNoteOpen(false);
      setBanner({ type: 'success', message: 'New note version saved.' });
      await invalidateAll();
    } catch (err) {
      setBanner({
        type: 'error',
        message: err instanceof ApiClientError ? err.message : 'Unable to save note.',
      });
    } finally {
      setBusyAction(false);
    }
  };

  const handleConvertToTask = async () => {
    if (!id || !taskModalNoteId || !taskTitle.trim()) {
      setBanner({ type: 'error', message: 'Task title is required.' });
      return;
    }
    setBusyAction(true);
    setBanner(null);
    try {
      await operationsApi.convertNoteToTask(id, taskModalNoteId, {
        title: taskTitle.trim(),
        description: taskDesc.trim() || undefined,
        priority: taskPriority,
      });
      setTaskModalNoteId(null);
      setTaskTitle('');
      setTaskDesc('');
      setBanner({ type: 'success', message: 'Task created from meeting note.' });
      await invalidateAll();
    } catch (err) {
      setBanner({
        type: 'error',
        message: err instanceof ApiClientError ? err.message : 'Unable to convert note to task.',
      });
    } finally {
      setBusyAction(false);
    }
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
          {data?.title ?? 'Meeting'}
        </Text>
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
            <SkeletonBox height={180} />
          </View>
        ) : (
          <>
            <GlassCard style={{ marginBottom: spacing.md }}>
              <View style={styles.rowBetween}>
                <Text style={[typography.caption, { color: theme.brand.primary, fontWeight: '700' }]}>
                  {data.meetingType}
                </Text>
                <Text style={[typography.caption, { color: theme.textSecondary, fontWeight: '700' }]}>
                  {data.status}
                </Text>
              </View>
              <Text style={[typography.h2, { color: theme.textPrimary, marginTop: 4 }]}>
                {data.title}
              </Text>
              {data.clientName || data.leadName ? (
                <Text style={[typography.body, { color: theme.textSecondary, marginTop: 4 }]}>
                  {data.clientName ? `Client: ${data.clientName}` : `Lead: ${data.leadName}`}
                </Text>
              ) : null}

              <View style={styles.metaStack}>
                <View style={styles.metaLine}>
                  <CalendarBlank size={16} color={theme.textMuted} />
                  <Text style={[typography.body, { color: theme.textPrimary }]}>
                    {data.meetingDate} • {data.startTime.slice(0, 5)} – {data.endTime.slice(0, 5)}
                  </Text>
                </View>
                <View style={styles.metaLine}>
                  <Clock size={16} color={theme.textMuted} />
                  <Text style={[typography.caption, { color: theme.textSecondary }]}>
                    Reminder {data.reminderMinutesBefore} mins before • Host {data.assignedEmployeeName}
                  </Text>
                </View>
                {data.location ? (
                  <View style={styles.metaLine}>
                    <MapPin size={16} color={theme.textMuted} />
                    <Text style={[typography.body, { color: theme.textPrimary }]}>{data.location}</Text>
                  </View>
                ) : null}
                {data.googleMeetLink ? (
                  <Pressable
                    onPress={() => Linking.openURL(data.googleMeetLink!)}
                    style={styles.metaLine}
                  >
                    <VideoCamera size={16} color={theme.brand.accent} />
                    <Text style={[typography.body, { color: theme.brand.accent }]}>
                      Join Google Meet
                    </Text>
                  </Pressable>
                ) : null}
              </View>

              {data.agenda ? (
                <View style={[styles.agendaBox, { backgroundColor: theme.surfaceMuted, borderColor: theme.borderSubtle }]}>
                  <Text style={[typography.caption, { color: theme.textSecondary }]}>Agenda</Text>
                  <Text style={[typography.body, { color: theme.textPrimary, marginTop: 4 }]}>
                    {data.agenda}
                  </Text>
                </View>
              ) : null}

              {canManageMeeting && data.status !== 'Cancelled' && data.status !== 'Completed' ? (
                <View style={styles.actionRow}>
                  <Pressable
                    disabled={busyAction}
                    onPress={openReschedule}
                    style={[styles.actionBtn, { backgroundColor: theme.surfaceMuted, borderColor: theme.border }]}
                  >
                    <Clock size={16} color={theme.brand.primary} />
                    <Text style={[typography.caption, { color: theme.textPrimary }]}>Reschedule</Text>
                  </Pressable>
                  <Pressable
                    disabled={busyAction}
                    onPress={() => handleStatusAction('complete')}
                    style={[styles.actionBtn, { backgroundColor: `${theme.success}18`, borderColor: theme.success }]}
                  >
                    <CheckCircle size={16} color={theme.success} />
                    <Text style={[typography.caption, { color: theme.success }]}>Complete</Text>
                  </Pressable>
                  <Pressable
                    disabled={busyAction}
                    onPress={() => handleStatusAction('cancel')}
                    style={[styles.actionBtn, { backgroundColor: `${theme.danger}18`, borderColor: theme.danger }]}
                  >
                    <XCircle size={16} color={theme.danger} />
                    <Text style={[typography.caption, { color: theme.danger }]}>Cancel</Text>
                  </Pressable>
                </View>
              ) : null}
            </GlassCard>

            <View style={[styles.rowBetween, { marginBottom: spacing.sm }]}>
              <Text style={[typography.h2, { color: theme.textPrimary }]}>
                Versioned Notes ({data.notes.length})
              </Text>
              {canAddNotes ? (
                <Pressable
                  onPress={() => setNoteOpen(true)}
                  style={[styles.smallBtn, { backgroundColor: theme.brand.primary }]}
                >
                  <NotePencil size={15} color="#FFFFFF" />
                  <Text style={[typography.caption, { color: '#FFFFFF' }]}>Add Version</Text>
                </Pressable>
              ) : null}
            </View>

            {data.notes.length === 0 ? (
              <GlassCard>
                <Text style={[typography.body, { color: theme.textMuted }]}>
                  No meeting notes recorded yet.
                </Text>
              </GlassCard>
            ) : (
              data.notes.map((note) => (
                <GlassCard key={note.id} style={{ marginBottom: spacing.sm }}>
                  <View style={styles.rowBetween}>
                    <Text style={[typography.caption, { color: theme.brand.primary, fontWeight: '700' }]}>
                      Version v{note.versionNumber} {note.isLatest ? '• Latest' : ''}
                    </Text>
                    <Text style={[typography.caption, { color: theme.textMuted }]}>
                      {new Date(note.createdAtUtc).toLocaleDateString('en-IN')}
                    </Text>
                  </View>
                  <Text style={[typography.h3, { color: theme.textPrimary, marginTop: 4 }]}>
                    {note.summary}
                  </Text>
                  {note.discussionPoints ? (
                    <Text style={[typography.caption, { color: theme.textSecondary, marginTop: 6 }]}>
                      Discussion: {note.discussionPoints}
                    </Text>
                  ) : null}
                  {note.clientRequirements ? (
                    <Text style={[typography.caption, { color: theme.textSecondary, marginTop: 4 }]}>
                      Requirements: {note.clientRequirements}
                    </Text>
                  ) : null}
                  {note.decisionsTaken ? (
                    <Text style={[typography.caption, { color: theme.textSecondary, marginTop: 4 }]}>
                      Decisions: {note.decisionsTaken}
                    </Text>
                  ) : null}
                  {note.followUpActions ? (
                    <Text style={[typography.caption, { color: theme.textPrimary, marginTop: 4 }]}>
                      Follow-up Actions: {note.followUpActions}
                    </Text>
                  ) : null}

                  {canAssignTasks ? (
                    <Pressable
                      onPress={() => {
                        setTaskModalNoteId(note.id);
                        setTaskTitle(note.followUpActions || note.summary);
                        setTaskDesc(note.promisedDeliverables || note.discussionPoints || '');
                      }}
                      style={[
                        styles.convertBtn,
                        { backgroundColor: theme.surfaceMuted, borderColor: theme.border },
                      ]}
                    >
                      <ListChecks size={16} color={theme.brand.accent} />
                      <Text style={[typography.caption, { color: theme.brand.accent }]}>
                        Convert Action to Task
                      </Text>
                    </Pressable>
                  ) : null}
                </GlassCard>
              ))
            )}
          </>
        )}
      </ScrollView>

      {/* Reschedule Modal */}
      <Modal visible={rescheduleOpen} transparent animationType="slide">
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalSheet, { backgroundColor: theme.surface, borderColor: theme.border }]}>
            <View style={styles.rowBetween}>
              <Text style={[typography.h2, { color: theme.textPrimary }]}>Reschedule Meeting</Text>
              <Pressable onPress={() => setRescheduleOpen(false)}>
                <X size={22} color={theme.textPrimary} />
              </Pressable>
            </View>
            <Text style={[typography.caption, { color: theme.textSecondary, marginTop: spacing.sm }]}>
              Date (YYYY-MM-DD)
            </Text>
            <TextInput
              value={newDate}
              onChangeText={setNewDate}
              style={[styles.input, { color: theme.textPrimary, borderColor: theme.border, backgroundColor: theme.surfaceMuted }]}
            />
            <View style={styles.actionRow}>
              <View style={{ flex: 1 }}>
                <Text style={[typography.caption, { color: theme.textSecondary }]}>Start (HH:mm)</Text>
                <TextInput
                  value={newStart}
                  onChangeText={setNewStart}
                  style={[styles.input, { color: theme.textPrimary, borderColor: theme.border, backgroundColor: theme.surfaceMuted }]}
                />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[typography.caption, { color: theme.textSecondary }]}>End (HH:mm)</Text>
                <TextInput
                  value={newEnd}
                  onChangeText={setNewEnd}
                  style={[styles.input, { color: theme.textPrimary, borderColor: theme.border, backgroundColor: theme.surfaceMuted }]}
                />
              </View>
            </View>
            <Text style={[typography.caption, { color: theme.textSecondary, marginTop: spacing.sm }]}>
              Location
            </Text>
            <TextInput
              value={newLocation}
              onChangeText={setNewLocation}
              style={[styles.input, { color: theme.textPrimary, borderColor: theme.border, backgroundColor: theme.surfaceMuted, marginBottom: spacing.md }]}
            />
            <PrimaryButton title="Save Schedule" loading={busyAction} onPress={handleReschedule} />
          </View>
        </View>
      </Modal>

      {/* Add Note Modal */}
      <Modal visible={noteOpen} transparent animationType="slide">
        <View style={styles.modalBackdrop}>
          <ScrollView
            style={[styles.modalSheet, { backgroundColor: theme.surface, borderColor: theme.border, maxHeight: '85%' }]}
          >
            <View style={styles.rowBetween}>
              <Text style={[typography.h2, { color: theme.textPrimary }]}>New Note Version</Text>
              <Pressable onPress={() => setNoteOpen(false)}>
                <X size={22} color={theme.textPrimary} />
              </Pressable>
            </View>
            <Text style={[typography.caption, { color: theme.textSecondary, marginTop: spacing.sm }]}>
              Summary *
            </Text>
            <TextInput
              value={summary}
              onChangeText={setSummary}
              placeholder="Key takeaway"
              placeholderTextColor={theme.textMuted}
              style={[styles.input, { color: theme.textPrimary, borderColor: theme.border, backgroundColor: theme.surfaceMuted }]}
            />
            <Text style={[typography.caption, { color: theme.textSecondary, marginTop: spacing.sm }]}>
              Discussion Points
            </Text>
            <TextInput
              value={discussionPoints}
              onChangeText={setDiscussionPoints}
              multiline
              style={[styles.input, styles.multiline, { color: theme.textPrimary, borderColor: theme.border, backgroundColor: theme.surfaceMuted }]}
            />
            <Text style={[typography.caption, { color: theme.textSecondary, marginTop: spacing.sm }]}>
              Client Requirements
            </Text>
            <TextInput
              value={clientRequirements}
              onChangeText={setClientRequirements}
              style={[styles.input, { color: theme.textPrimary, borderColor: theme.border, backgroundColor: theme.surfaceMuted }]}
            />
            <Text style={[typography.caption, { color: theme.textSecondary, marginTop: spacing.sm }]}>
              Decisions & Deliverables
            </Text>
            <TextInput
              value={decisionsTaken}
              onChangeText={setDecisionsTaken}
              placeholder="Decisions taken"
              placeholderTextColor={theme.textMuted}
              style={[styles.input, { color: theme.textPrimary, borderColor: theme.border, backgroundColor: theme.surfaceMuted }]}
            />
            <TextInput
              value={promisedDeliverables}
              onChangeText={setPromisedDeliverables}
              placeholder="Promised deliverables"
              placeholderTextColor={theme.textMuted}
              style={[styles.input, { color: theme.textPrimary, borderColor: theme.border, backgroundColor: theme.surfaceMuted }]}
            />
            <Text style={[typography.caption, { color: theme.textSecondary, marginTop: spacing.sm }]}>
              Follow-up Actions
            </Text>
            <TextInput
              value={followUpActions}
              onChangeText={setFollowUpActions}
              placeholder="Action items"
              placeholderTextColor={theme.textMuted}
              style={[styles.input, { color: theme.textPrimary, borderColor: theme.border, backgroundColor: theme.surfaceMuted, marginBottom: spacing.md }]}
            />
            <PrimaryButton title="Save Note Version" loading={busyAction} onPress={handleAddNote} />
            <View style={{ height: 24 }} />
          </ScrollView>
        </View>
      </Modal>

      {/* Convert Note To Task Modal */}
      <Modal visible={taskModalNoteId !== null} transparent animationType="slide">
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalSheet, { backgroundColor: theme.surface, borderColor: theme.border }]}>
            <View style={styles.rowBetween}>
              <Text style={[typography.h2, { color: theme.textPrimary }]}>Convert Note to Task</Text>
              <Pressable onPress={() => setTaskModalNoteId(null)}>
                <X size={22} color={theme.textPrimary} />
              </Pressable>
            </View>
            <Text style={[typography.caption, { color: theme.textSecondary, marginTop: spacing.sm }]}>
              Task Title *
            </Text>
            <TextInput
              value={taskTitle}
              onChangeText={setTaskTitle}
              style={[styles.input, { color: theme.textPrimary, borderColor: theme.border, backgroundColor: theme.surfaceMuted }]}
            />
            <Text style={[typography.caption, { color: theme.textSecondary, marginTop: spacing.sm }]}>
              Description
            </Text>
            <TextInput
              value={taskDesc}
              onChangeText={setTaskDesc}
              multiline
              style={[styles.input, styles.multiline, { color: theme.textPrimary, borderColor: theme.border, backgroundColor: theme.surfaceMuted }]}
            />
            <Text style={[typography.caption, { color: theme.textSecondary, marginTop: spacing.sm }]}>
              Priority
            </Text>
            <View style={[styles.actionRow, { marginBottom: spacing.md }]}>
              {(['Low', 'Medium', 'High', 'Urgent'] as TaskPriority[]).map((p) => {
                const active = taskPriority === p;
                return (
                  <Pressable
                    key={p}
                    onPress={() => setTaskPriority(p)}
                    style={[
                      styles.chip,
                      {
                        backgroundColor: active ? theme.brand.primary : theme.surfaceMuted,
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
            </View>
            <PrimaryButton title="Create Task" loading={busyAction} onPress={handleConvertToTask} />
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
  metaStack: { gap: 8, marginTop: spacing.md },
  metaLine: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  agendaBox: {
    marginTop: spacing.md,
    padding: spacing.md,
    borderRadius: radii.md,
    borderWidth: 1,
  },
  actionRow: { flexDirection: 'row', gap: spacing.xs, marginTop: spacing.md, flexWrap: 'wrap' },
  actionBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    height: 38,
    borderRadius: radii.md,
    borderWidth: 1,
  },
  smallBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: spacing.md,
    height: 34,
    borderRadius: radii.md,
  },
  convertBtn: {
    marginTop: spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    height: 36,
    borderRadius: radii.md,
    borderWidth: 1,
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
  input: {
    marginTop: 6,
    borderRadius: radii.md,
    borderWidth: 1,
    paddingHorizontal: spacing.md,
    height: 44,
    fontSize: 15,
  },
  multiline: { height: 76, paddingTop: spacing.sm, textAlignVertical: 'top' },
  chip: {
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
    borderRadius: radii.full,
    borderWidth: 1,
  },
});
