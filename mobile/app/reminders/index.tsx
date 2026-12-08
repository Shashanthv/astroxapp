import React, { useMemo, useState } from 'react';
import {
  FlatList,
  KeyboardAvoidingView,
  Modal,
  Platform,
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
import { useRouter } from 'expo-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft,
  BellRinging,
  CheckCircle,
  ClockCountdown,
  PencilSimple,
  Plus,
  Trash,
  X,
} from 'phosphor-react-native';
import { useAppTheme } from '../../src/theme/ThemeProvider';
import { radii, spacing, typography } from '../../src/theme/tokens';
import { ApiClientError } from '../../src/api/client';
import { operationsApi } from '../../src/api/operationsApi';
import {
  REMINDER_CATEGORIES,
  ReminderCategoryEnum,
  ReminderDto,
  RepeatFrequencyEnum,
} from '../../src/types/operations';
import {
  ANDROID_CHANNELS,
  scheduleLocalAndroidNotification,
} from '../../src/utils/notifications';
import { GlassCard } from '../../src/components/ui/GlassCard';
import { PrimaryButton } from '../../src/components/ui/PrimaryButton';
import { SkeletonBox } from '../../src/components/ui/SkeletonBox';
import { StatusFeedbackBanner } from '../../src/components/ui/StatusFeedbackBanner';
import { DatePickerField, TimePickerField } from '../../src/components/ui/DatePickerField';

const REPEAT_OPTIONS: RepeatFrequencyEnum[] = ['None', 'Daily', 'Weekly', 'Monthly'];

export default function RemindersManagerScreen() {
  const { theme } = useAppTheme();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const queryClient = useQueryClient();

  const [includeCompleted, setIncludeCompleted] = useState(false);
  const [categoryFilter, setCategoryFilter] = useState<'All' | ReminderCategoryEnum>('All');
  const [banner, setBanner] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  // Create / Edit Reminder modal
  const [createOpen, setCreateOpen] = useState(false);
  const [editingReminderId, setEditingReminderId] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState<ReminderCategoryEnum>('Custom');
  const [repeatFrequency, setRepeatFrequency] = useState<RepeatFrequencyEnum>('None');
  const [dateInput, setDateInput] = useState(() => new Date().toISOString().slice(0, 10));
  const [timeInput, setTimeInput] = useState(() => {
    const plus1h = new Date(Date.now() + 60 * 60_000);
    return `${String(plus1h.getHours()).padStart(2, '0')}:${String(plus1h.getMinutes()).padStart(2, '0')}`;
  });
  const [saving, setSaving] = useState(false);

  const { data, isLoading, isFetching, error, refetch } = useQuery({
    queryKey: ['reminders', { includeCompleted }],
    queryFn: () => operationsApi.listReminders({ includeCompleted, page: 1, pageSize: 100 }),
  });

  const filteredItems = useMemo(() => {
    return (data?.items ?? []).filter((item) => {
      if (categoryFilter !== 'All' && item.category !== categoryFilter) return false;
      return true;
    });
  }, [data?.items, categoryFilter]);

  const invalidateReminders = async () => {
    await queryClient.invalidateQueries({ queryKey: ['reminders'] });
  };

  const applyPresetOffset = (minutesFromNow: number) => {
    const dt = new Date(Date.now() + minutesFromNow * 60_000);
    const yyyy = dt.getFullYear();
    const mm = String(dt.getMonth() + 1).padStart(2, '0');
    const dd = String(dt.getDate()).padStart(2, '0');
    const hh = String(dt.getHours()).padStart(2, '0');
    const min = String(dt.getMinutes()).padStart(2, '0');
    setDateInput(`${yyyy}-${mm}-${dd}`);
    setTimeInput(`${hh}:${min}`);
  };

  const openEditModal = (item: ReminderDto) => {
    const dt = new Date(item.remindAtUtc);
    const yyyy = dt.getFullYear();
    const mm = String(dt.getMonth() + 1).padStart(2, '0');
    const dd = String(dt.getDate()).padStart(2, '0');
    const hh = String(dt.getHours()).padStart(2, '0');
    const min = String(dt.getMinutes()).padStart(2, '0');
    setEditingReminderId(item.id);
    setTitle(item.title);
    setDescription(item.description ?? '');
    setCategory((item.category as ReminderCategoryEnum) || 'Custom');
    setRepeatFrequency((item.repeatFrequency as RepeatFrequencyEnum) || 'None');
    setDateInput(`${yyyy}-${mm}-${dd}`);
    setTimeInput(`${hh}:${min}`);
    setCreateOpen(true);
  };

  const handleCreate = async () => {
    if (!title.trim()) {
      setBanner({ type: 'error', message: 'Reminder title is required.' });
      return;
    }
    const localTrigger = new Date(`${dateInput}T${timeInput}:00`);
    if (Number.isNaN(localTrigger.getTime())) {
      setBanner({ type: 'error', message: 'Enter valid date (YYYY-MM-DD) and time (HH:mm).' });
      return;
    }

    setSaving(true);
    setBanner(null);
    try {
      const payload = {
        title: title.trim(),
        description: description.trim() || null,
        category,
        remindAtUtc: localTrigger.toISOString(),
        repeatFrequency,
      };
      const saved = editingReminderId
        ? await operationsApi.updateReminder(editingReminderId, payload)
        : await operationsApi.createReminder(payload);

      await scheduleLocalAndroidNotification({
        title: saved.title,
        body: saved.description ?? `${saved.category} reminder`,
        triggerDate: localTrigger,
        channelId: ANDROID_CHANNELS.REMINDERS,
      }).catch(() => undefined);

      setEditingReminderId(null);
      setTitle('');
      setDescription('');
      setCreateOpen(false);
      setBanner({
        type: 'success',
        message: editingReminderId ? 'Reminder updated.' : 'Reminder created & scheduled.',
      });
      await invalidateReminders();
    } catch (err) {
      setBanner({
        type: 'error',
        message: err instanceof ApiClientError ? err.message : 'Unable to save reminder.',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleComplete = async (item: ReminderDto) => {
    setBusyId(item.id);
    setBanner(null);
    try {
      await operationsApi.completeReminder(item.id);
      setBanner({
        type: 'success',
        message:
          item.repeatFrequency === 'None'
            ? 'Reminder marked completed.'
            : `Completed & advanced to next ${item.repeatFrequency.toLowerCase()} occurrence.`,
      });
      await invalidateReminders();
    } catch (err) {
      setBanner({
        type: 'error',
        message: err instanceof ApiClientError ? err.message : 'Unable to complete reminder.',
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleSnooze = async (item: ReminderDto, minutes: number) => {
    setBusyId(item.id);
    setBanner(null);
    try {
      const updated = await operationsApi.snoozeReminder(item.id, minutes);
      await scheduleLocalAndroidNotification({
        title: `Snoozed: ${updated.title}`,
        body: updated.description ?? updated.category,
        triggerDate: new Date(updated.remindAtUtc),
        channelId: ANDROID_CHANNELS.REMINDERS,
      }).catch(() => undefined);
      setBanner({ type: 'success', message: `Snoozed for ${minutes} minutes.` });
      await invalidateReminders();
    } catch (err) {
      setBanner({
        type: 'error',
        message: err instanceof ApiClientError ? err.message : 'Unable to snooze reminder.',
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (id: string) => {
    setBusyId(id);
    setBanner(null);
    try {
      await operationsApi.deleteReminder(id);
      await invalidateReminders();
    } catch (err) {
      setBanner({
        type: 'error',
        message: err instanceof ApiClientError ? err.message : 'Unable to delete reminder.',
      });
    } finally {
      setBusyId(null);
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
            <Text style={[typography.h1, { color: theme.textPrimary }]}>Reminders</Text>
            <Text style={[typography.caption, { color: theme.textMuted }]}>
              {filteredItems.length} reminders • Android alerts enabled
            </Text>
          </View>
          <Pressable
            onPress={() => setCreateOpen(true)}
            style={[styles.addBtn, { backgroundColor: theme.brand.primary }]}
          >
            <Plus size={18} color="#FFFFFF" weight="bold" />
            <Text style={[typography.caption, { color: '#FFFFFF' }]}>New</Text>
          </Pressable>
        </View>

        <View style={[styles.toggleRow, { backgroundColor: theme.surface, borderColor: theme.border }]}>
          <Text style={[typography.caption, { color: theme.textSecondary }]}>Include completed</Text>
          <Switch value={includeCompleted} onValueChange={setIncludeCompleted} />
        </View>

        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
          {(['All', ...REMINDER_CATEGORIES] as const).map((cat) => {
            const selected = categoryFilter === cat;
            return (
              <Pressable
                key={cat}
                onPress={() => setCategoryFilter(cat)}
                style={[
                  styles.chip,
                  {
                    backgroundColor: selected ? theme.brand.primary : theme.surface,
                    borderColor: selected ? theme.brand.primary : theme.border,
                  },
                ]}
              >
                <Text style={[typography.caption, { color: selected ? '#FFFFFF' : theme.textSecondary }]}>
                  {cat}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>
      </View>

      {banner ? (
        <View style={{ paddingHorizontal: spacing.lg, marginBottom: spacing.sm }}>
          <StatusFeedbackBanner variant={banner.type} message={banner.message} />
        </View>
      ) : null}
      {error ? (
        <View style={{ paddingHorizontal: spacing.lg, marginBottom: spacing.sm }}>
          <StatusFeedbackBanner variant="error" message={(error as Error).message} />
        </View>
      ) : null}

      {isLoading ? (
        <View style={{ padding: spacing.lg, gap: spacing.md }}>
          <SkeletonBox height={96} />
          <SkeletonBox height={96} />
        </View>
      ) : (
        <FlatList
          data={filteredItems}
          keyExtractor={(item) => item.id}
          refreshControl={<RefreshControl refreshing={isFetching} onRefresh={() => { refetch(); }} />}
          contentContainerStyle={styles.listContent}
          ListEmptyComponent={
            <GlassCard style={{ alignItems: 'center', paddingVertical: spacing.xl }}>
              <BellRinging size={34} color={theme.textMuted} />
              <Text style={[typography.h3, { color: theme.textPrimary, marginTop: spacing.sm }]}>
                No reminders
              </Text>
              <Text style={[typography.caption, { color: theme.textMuted, marginTop: 4 }]}>
                Create a reminder for follow-ups, invoices, or tasks.
              </Text>
            </GlassCard>
          }
          renderItem={({ item }) => {
            const busy = busyId === item.id;
            const isCompleted = item.status === 'Completed' || item.status === 'Cancelled';
            return (
              <GlassCard style={{ marginBottom: spacing.sm }}>
                <View style={styles.rowBetween}>
                  <Text style={[typography.caption, { color: theme.brand.primary, fontWeight: '700' }]}>
                    {item.category} {item.repeatFrequency !== 'None' ? `• ${item.repeatFrequency}` : ''}
                  </Text>
                  <Text
                    style={[
                      typography.caption,
                      {
                        color:
                          item.status === 'Completed'
                            ? theme.success
                            : item.status === 'Snoozed'
                              ? theme.warning
                              : theme.textSecondary,
                        fontWeight: '700',
                      },
                    ]}
                  >
                    {item.status}
                  </Text>
                </View>

                <Text style={[typography.h3, { color: theme.textPrimary, marginTop: 4 }]}>
                  {item.title}
                </Text>
                {item.description ? (
                  <Text style={[typography.caption, { color: theme.textSecondary, marginTop: 2 }]}>
                    {item.description}
                  </Text>
                ) : null}

                <Text style={[typography.caption, { color: theme.textMuted, marginTop: 6 }]}>
                  Due: {new Date(item.remindAtUtc).toLocaleString('en-IN')} •{' '}
                  {item.isDispatched ? 'Alert dispatched' : 'Pending dispatch'}
                </Text>

                <View style={styles.actionRow}>
                  {!isCompleted ? (
                    <>
                      <Pressable
                        disabled={busy}
                        onPress={() => handleComplete(item)}
                        style={[styles.actionBtn, { backgroundColor: `${theme.success}18`, borderColor: theme.success }]}
                      >
                        <CheckCircle size={15} color={theme.success} />
                        <Text style={[typography.caption, { color: theme.success }]}>Done</Text>
                      </Pressable>
                      <Pressable
                        disabled={busy}
                        onPress={() => handleSnooze(item, 15)}
                        style={[styles.actionBtn, { backgroundColor: theme.surfaceMuted, borderColor: theme.border }]}
                      >
                        <ClockCountdown size={15} color={theme.warning} />
                        <Text style={[typography.caption, { color: theme.textPrimary }]}>+15m</Text>
                      </Pressable>
                      <Pressable
                        disabled={busy}
                        onPress={() => handleSnooze(item, 60)}
                        style={[styles.actionBtn, { backgroundColor: theme.surfaceMuted, borderColor: theme.border }]}
                      >
                        <ClockCountdown size={15} color={theme.warning} />
                        <Text style={[typography.caption, { color: theme.textPrimary }]}>+1h</Text>
                      </Pressable>
                    </>
                  ) : null}
                  <Pressable
                    disabled={busy}
                    onPress={() => openEditModal(item)}
                    style={[styles.delBtn, { borderColor: theme.border, backgroundColor: theme.surfaceMuted }]}
                  >
                    <PencilSimple size={15} color={theme.textPrimary} />
                  </Pressable>
                  <Pressable
                    disabled={busy}
                    onPress={() => handleDelete(item.id)}
                    style={[styles.delBtn, { borderColor: theme.border, backgroundColor: theme.surfaceMuted }]}
                  >
                    <Trash size={15} color={theme.danger} />
                  </Pressable>
                </View>
              </GlassCard>
            );
          }}
        />
      )}

      <Modal visible={createOpen} transparent animationType="slide" onRequestClose={() => setCreateOpen(false)}>
        <KeyboardAvoidingView
          style={styles.modalBackdrop}
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        >
          <ScrollView
            keyboardShouldPersistTaps="handled"
            style={[styles.modalSheet, { backgroundColor: theme.surface, borderColor: theme.border, maxHeight: '88%' }]}
          >
            <View style={styles.rowBetween}>
              <Text style={[typography.h2, { color: theme.textPrimary }]}>
                {editingReminderId ? 'Edit Reminder' : 'Create Reminder'}
              </Text>
              <Pressable onPress={() => { setEditingReminderId(null); setCreateOpen(false); }}>
                <X size={22} color={theme.textPrimary} />
              </Pressable>
            </View>

            <Text style={[typography.caption, { color: theme.textSecondary, marginTop: spacing.sm }]}>
              Title *
            </Text>
            <TextInput
              value={title}
              onChangeText={setTitle}
              placeholder="Follow up with prospect"
              placeholderTextColor={theme.textMuted}
              style={[styles.input, { color: theme.textPrimary, borderColor: theme.border, backgroundColor: theme.surfaceMuted }]}
            />

            <Text style={[typography.caption, { color: theme.textSecondary, marginTop: spacing.sm }]}>
              Description
            </Text>
            <TextInput
              value={description}
              onChangeText={setDescription}
              placeholder="Optional notes"
              placeholderTextColor={theme.textMuted}
              style={[styles.input, { color: theme.textPrimary, borderColor: theme.border, backgroundColor: theme.surfaceMuted }]}
            />

            <Text style={[typography.caption, { color: theme.textSecondary, marginTop: spacing.sm }]}>
              Quick Schedule
            </Text>
            <View style={styles.wrapChips}>
              {[
                { label: '+15 min', mins: 15 },
                { label: '+1 hour', mins: 60 },
                { label: '+3 hours', mins: 180 },
                { label: '+24 hours', mins: 1440 },
              ].map((p) => (
                <Pressable
                  key={p.label}
                  onPress={() => applyPresetOffset(p.mins)}
                  style={[styles.chip, { backgroundColor: theme.surfaceMuted, borderColor: theme.border }]}
                >
                  <Text style={[typography.caption, { color: theme.brand.primary }]}>{p.label}</Text>
                </Pressable>
              ))}
            </View>

            <View style={styles.actionRow}>
              <DatePickerField label="Date" value={dateInput} onChange={setDateInput} />
              <TimePickerField label="Time" value={timeInput} onChange={setTimeInput} />
            </View>

            <Text style={[typography.caption, { color: theme.textSecondary, marginTop: spacing.sm }]}>
              Category
            </Text>
            <View style={styles.wrapChips}>
              {REMINDER_CATEGORIES.map((c) => {
                const active = category === c;
                return (
                  <Pressable
                    key={c}
                    onPress={() => setCategory(c)}
                    style={[
                      styles.chip,
                      {
                        backgroundColor: active ? theme.brand.primary : theme.surfaceMuted,
                        borderColor: active ? theme.brand.primary : theme.border,
                      },
                    ]}
                  >
                    <Text style={[typography.caption, { color: active ? '#FFFFFF' : theme.textSecondary }]}>
                      {c}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            <Text style={[typography.caption, { color: theme.textSecondary, marginTop: spacing.sm }]}>
              Repeat
            </Text>
            <View style={[styles.wrapChips, { marginBottom: spacing.md }]}>
              {REPEAT_OPTIONS.map((r) => {
                const active = repeatFrequency === r;
                return (
                  <Pressable
                    key={r}
                    onPress={() => setRepeatFrequency(r)}
                    style={[
                      styles.chip,
                      {
                        backgroundColor: active ? theme.brand.primary : theme.surfaceMuted,
                        borderColor: active ? theme.brand.primary : theme.border,
                      },
                    ]}
                  >
                    <Text style={[typography.caption, { color: active ? '#FFFFFF' : theme.textSecondary }]}>
                      {r}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            <PrimaryButton title="Save Reminder" loading={saving} onPress={handleCreate} />
            <View style={{ height: 24 }} />
          </ScrollView>
        </KeyboardAvoidingView>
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
  addBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: spacing.md,
    height: 40,
    borderRadius: radii.md,
  },
  toggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.md,
    height: 42,
    borderRadius: radii.md,
    borderWidth: 1,
    marginBottom: spacing.sm,
  },
  chips: { gap: spacing.xs, paddingBottom: 4 },
  wrapChips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs, marginTop: 6 },
  chip: {
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
    borderRadius: radii.full,
    borderWidth: 1,
  },
  listContent: { paddingHorizontal: spacing.lg, paddingBottom: 40 },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  actionRow: { flexDirection: 'row', gap: spacing.xs, marginTop: spacing.md },
  actionBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    height: 36,
    borderRadius: radii.md,
    borderWidth: 1,
  },
  delBtn: {
    width: 38,
    height: 36,
    borderRadius: radii.md,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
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
});
