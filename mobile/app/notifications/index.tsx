import React, { useEffect, useState } from 'react';
import {
  FlatList,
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
import { useRouter } from 'expo-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft,
  Bell,
  Checks,
  Megaphone,
  SlidersHorizontal,
  X,
} from 'phosphor-react-native';
import { useAppTheme } from '../../src/theme/ThemeProvider';
import { radii, spacing, typography } from '../../src/theme/tokens';
import { useAuthStore } from '../../src/store/authStore';
import { PERMISSIONS } from '../../src/types/api';
import { ApiClientError } from '../../src/api/client';
import { NotificationDto, NotificationPreferenceDto } from '../../src/types/operations';
import { operationsApi } from '../../src/api/operationsApi';
import { GlassCard } from '../../src/components/ui/GlassCard';
import { PrimaryButton } from '../../src/components/ui/PrimaryButton';
import { SkeletonBox } from '../../src/components/ui/SkeletonBox';
import { StatusFeedbackBanner } from '../../src/components/ui/StatusFeedbackBanner';

export default function NotificationCenterScreen() {
  const { theme } = useAppTheme();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const queryClient = useQueryClient();
  const hasPermission = useAuthStore((s) => s.hasPermission);
  const canBroadcast = hasPermission(PERMISSIONS.NOTIFICATIONS_MANAGE);

  const [unreadOnly, setUnreadOnly] = useState(false);
  const [banner, setBanner] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const [busy, setBusy] = useState(false);

  // Preferences Modal
  const [prefsOpen, setPrefsOpen] = useState(false);
  const [prefsDraft, setPrefsDraft] = useState<NotificationPreferenceDto>({
    pushEnabled: true,
    leadAlerts: true,
    meetingAlerts: true,
    taskAlerts: true,
    billingAlerts: true,
    announcementAlerts: true,
    quietHoursStart: null,
    quietHoursEnd: null,
  });

  // Announcement Modal
  const [annOpen, setAnnOpen] = useState(false);
  const [annTitle, setAnnTitle] = useState('');
  const [annMessage, setAnnMessage] = useState('');

  const { data, isLoading, isFetching, error, refetch } = useQuery({
    queryKey: ['notifications', { unreadOnly }],
    queryFn: () => operationsApi.listNotifications({ unreadOnly, page: 1, pageSize: 80 }),
  });

  const { data: unreadData } = useQuery({
    queryKey: ['notifications', 'unread-count'],
    queryFn: () => operationsApi.getUnreadNotificationCount(),
  });

  const { data: prefsData } = useQuery({
    queryKey: ['notifications', 'preferences'],
    queryFn: () => operationsApi.getNotificationPreferences(),
  });

  useEffect(() => {
    if (prefsData) {
      setPrefsDraft(prefsData);
    }
  }, [prefsData]);

  const invalidateAll = async () => {
    await queryClient.invalidateQueries({ queryKey: ['notifications'] });
  };

  const handleOpenNotification = async (item: NotificationDto) => {
    if (!item.isRead) {
      await operationsApi.markNotificationRead(item.id).catch(() => undefined);
      await invalidateAll();
    }

    if (!item.relatedEntityId) return;
    if (item.relatedEntityType === 'Task') router.push(`/tasks/${item.relatedEntityId}`);
    else if (item.relatedEntityType === 'Meeting') router.push(`/meetings/${item.relatedEntityId}`);
    else if (item.relatedEntityType === 'Invoice') router.push(`/invoices/${item.relatedEntityId}`);
    else if (item.relatedEntityType === 'Quotation') router.push(`/quotations/${item.relatedEntityId}`);
    else if (item.relatedEntityType === 'Lead') router.push(`/leads/${item.relatedEntityId}`);
    else if (item.relatedEntityType === 'Client') router.push(`/clients/${item.relatedEntityId}`);
  };

  const handleMarkAllRead = async () => {
    setBusy(true);
    setBanner(null);
    try {
      await operationsApi.markAllNotificationsRead();
      setBanner({ type: 'success', message: 'All notifications marked as read.' });
      await invalidateAll();
    } catch (err) {
      setBanner({
        type: 'error',
        message: err instanceof ApiClientError ? err.message : 'Unable to mark read.',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleSavePrefs = async () => {
    setBusy(true);
    setBanner(null);
    try {
      await operationsApi.updateNotificationPreferences(prefsDraft);
      setPrefsOpen(false);
      setBanner({ type: 'success', message: 'Notification preferences saved.' });
      await invalidateAll();
    } catch (err) {
      setBanner({
        type: 'error',
        message: err instanceof ApiClientError ? err.message : 'Unable to save preferences.',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleSendAnnouncement = async () => {
    if (!annTitle.trim() || !annMessage.trim()) {
      setBanner({ type: 'error', message: 'Title and message are required.' });
      return;
    }
    setBusy(true);
    setBanner(null);
    try {
      const res = await operationsApi.sendAnnouncement({
        title: annTitle.trim(),
        message: annMessage.trim(),
      });
      setAnnTitle('');
      setAnnMessage('');
      setAnnOpen(false);
      setBanner({
        type: 'success',
        message: `Announcement dispatched to ${res.recipientCount} active users.`,
      });
      await invalidateAll();
    } catch (err) {
      setBanner({
        type: 'error',
        message: err instanceof ApiClientError ? err.message : 'Unable to send announcement.',
      });
    } finally {
      setBusy(false);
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
            <Text style={[typography.h1, { color: theme.textPrimary }]}>Notifications</Text>
            <Text style={[typography.caption, { color: theme.textMuted }]}>
              {unreadData?.unreadCount ?? 0} unread alert{(unreadData?.unreadCount ?? 0) === 1 ? '' : 's'}
            </Text>
          </View>
          <Pressable
            onPress={() => setPrefsOpen(true)}
            style={[styles.iconBtn, { backgroundColor: theme.surface, borderColor: theme.border }]}
          >
            <SlidersHorizontal size={19} color={theme.textPrimary} />
          </Pressable>
          {canBroadcast ? (
            <Pressable
              onPress={() => setAnnOpen(true)}
              style={[styles.iconBtn, { backgroundColor: theme.brand.primary, borderColor: theme.brand.primary }]}
            >
              <Megaphone size={19} color="#FFFFFF" />
            </Pressable>
          ) : null}
        </View>

        <View style={styles.controlsRow}>
          <View style={[styles.toggleRow, { backgroundColor: theme.surface, borderColor: theme.border }]}>
            <Text style={[typography.caption, { color: theme.textSecondary }]}>Unread only</Text>
            <Switch value={unreadOnly} onValueChange={setUnreadOnly} />
          </View>
          <Pressable
            disabled={busy || (unreadData?.unreadCount ?? 0) === 0}
            onPress={handleMarkAllRead}
            style={[styles.markBtn, { backgroundColor: theme.surface, borderColor: theme.border }]}
          >
            <Checks size={16} color={theme.brand.primary} />
            <Text style={[typography.caption, { color: theme.brand.primary }]}>Mark All Read</Text>
          </Pressable>
        </View>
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
          <SkeletonBox height={86} />
          <SkeletonBox height={86} />
          <SkeletonBox height={86} />
        </View>
      ) : (
        <FlatList
          data={data?.items ?? []}
          keyExtractor={(item) => item.id}
          refreshControl={<RefreshControl refreshing={isFetching} onRefresh={() => { refetch(); }} />}
          contentContainerStyle={styles.listContent}
          ListEmptyComponent={
            <GlassCard style={{ alignItems: 'center', paddingVertical: spacing.xl }}>
              <Bell size={34} color={theme.textMuted} />
              <Text style={[typography.h3, { color: theme.textPrimary, marginTop: spacing.sm }]}>
                All caught up
              </Text>
              <Text style={[typography.caption, { color: theme.textMuted, marginTop: 4 }]}>
                No notifications match this filter.
              </Text>
            </GlassCard>
          }
          renderItem={({ item }) => (
            <Pressable onPress={() => handleOpenNotification(item)}>
              <GlassCard
                style={{
                  marginBottom: spacing.sm,
                  borderColor: item.isRead ? theme.border : theme.brand.primary,
                }}
              >
                <View style={styles.rowBetween}>
                  <View style={styles.typeWrap}>
                    {!item.isRead ? (
                      <View style={[styles.unreadDot, { backgroundColor: theme.brand.primary }]} />
                    ) : null}
                    <Text style={[typography.micro, { color: theme.brand.primary }]}>{item.type}</Text>
                  </View>
                  <Text style={[typography.caption, { color: theme.textMuted }]}>
                    {new Date(item.createdAtUtc).toLocaleString('en-IN')}
                  </Text>
                </View>
                <Text style={[typography.h3, { color: theme.textPrimary, marginTop: 4 }]}>
                  {item.title}
                </Text>
                <Text style={[typography.body, { color: theme.textSecondary, marginTop: 2 }]}>
                  {item.message}
                </Text>
              </GlassCard>
            </Pressable>
          )}
        />
      )}

      {/* Preferences Modal */}
      <Modal visible={prefsOpen} transparent animationType="slide">
        <View style={styles.modalBackdrop}>
          <ScrollView
            style={[styles.modalSheet, { backgroundColor: theme.surface, borderColor: theme.border, maxHeight: '85%' }]}
          >
            <View style={styles.rowBetween}>
              <Text style={[typography.h2, { color: theme.textPrimary }]}>Notification Preferences</Text>
              <Pressable onPress={() => setPrefsOpen(false)}>
                <X size={22} color={theme.textPrimary} />
              </Pressable>
            </View>

            {[
              { key: 'pushEnabled' as const, label: 'Enable Push & Device Alerts' },
              { key: 'leadAlerts' as const, label: 'Lead Assignments & Follow-ups' },
              { key: 'meetingAlerts' as const, label: 'Meeting Schedules & Updates' },
              { key: 'taskAlerts' as const, label: 'Task Assignments & Deadlines' },
              { key: 'billingAlerts' as const, label: 'Invoices, Quotations & Payments' },
              { key: 'announcementAlerts' as const, label: 'Company Announcements' },
            ].map((row) => (
              <View key={row.key} style={[styles.prefRow, { borderColor: theme.borderSubtle }]}>
                <Text style={[typography.body, { color: theme.textPrimary, flex: 1 }]}>
                  {row.label}
                </Text>
                <Switch
                  value={prefsDraft[row.key]}
                  onValueChange={(val) => setPrefsDraft((prev) => ({ ...prev, [row.key]: val }))}
                />
              </View>
            ))}

            <View style={{ marginTop: spacing.md }}>
              <PrimaryButton title="Save Preferences" loading={busy} onPress={handleSavePrefs} />
            </View>
            <View style={{ height: 24 }} />
          </ScrollView>
        </View>
      </Modal>

      {/* Admin Announcement Modal */}
      <Modal visible={annOpen} transparent animationType="slide">
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalSheet, { backgroundColor: theme.surface, borderColor: theme.border }]}>
            <View style={styles.rowBetween}>
              <Text style={[typography.h2, { color: theme.textPrimary }]}>Send Company Announcement</Text>
              <Pressable onPress={() => setAnnOpen(false)}>
                <X size={22} color={theme.textPrimary} />
              </Pressable>
            </View>
            <Text style={[typography.caption, { color: theme.textSecondary, marginTop: spacing.sm }]}>
              Title *
            </Text>
            <TextInput
              value={annTitle}
              onChangeText={setAnnTitle}
              placeholder="Monthly Target Update"
              placeholderTextColor={theme.textMuted}
              style={[styles.input, { color: theme.textPrimary, borderColor: theme.border, backgroundColor: theme.surfaceMuted }]}
            />
            <Text style={[typography.caption, { color: theme.textSecondary, marginTop: spacing.sm }]}>
              Message *
            </Text>
            <TextInput
              value={annMessage}
              onChangeText={setAnnMessage}
              multiline
              placeholder="Share announcement details with all active employees..."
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
            <PrimaryButton title="Broadcast Announcement" loading={busy} onPress={handleSendAnnouncement} />
          </View>
        </View>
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
  controlsRow: { flexDirection: 'row', gap: spacing.sm },
  toggleRow: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.md,
    height: 40,
    borderRadius: radii.md,
    borderWidth: 1,
  },
  markBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: spacing.md,
    height: 40,
    borderRadius: radii.md,
    borderWidth: 1,
  },
  listContent: { paddingHorizontal: spacing.lg, paddingBottom: 40 },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  typeWrap: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  unreadDot: { width: 8, height: 8, borderRadius: 4 },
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
  prefRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: spacing.md,
    borderBottomWidth: 1,
  },
  input: {
    marginTop: 6,
    borderRadius: radii.md,
    borderWidth: 1,
    paddingHorizontal: spacing.md,
    height: 44,
    fontSize: 15,
  },
  multiline: { height: 96, paddingTop: spacing.sm, textAlignVertical: 'top' },
});
