import React, { useState } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, Briefcase, FunnelSimple, X } from 'phosphor-react-native';
import { useAppTheme } from '../../src/theme/ThemeProvider';
import { radii, spacing, typography } from '../../src/theme/tokens';
import { ApiClientError } from '../../src/api/client';
import { crmApi } from '../../src/api/crmApi';
import { operationsApi } from '../../src/api/operationsApi';
import { MEETING_TYPES, MeetingTypeEnum } from '../../src/types/operations';
import {
  ANDROID_CHANNELS,
  scheduleLocalAndroidNotification,
} from '../../src/utils/notifications';
import { GlassCard } from '../../src/components/ui/GlassCard';
import { PrimaryButton } from '../../src/components/ui/PrimaryButton';
import { StatusFeedbackBanner } from '../../src/components/ui/StatusFeedbackBanner';

const REMINDER_OFFSETS = [15, 30, 60, 1440];

export default function ScheduleMeetingScreen() {
  const { theme } = useAppTheme();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const queryClient = useQueryClient();

  const today = new Date().toISOString().slice(0, 10);

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [meetingType, setMeetingType] = useState<MeetingTypeEnum>('ClientMeeting');
  const [meetingDate, setMeetingDate] = useState(today);
  const [startTime, setStartTime] = useState('11:00');
  const [endTime, setEndTime] = useState('12:00');
  const [location, setLocation] = useState('');
  const [googleMeetLink, setGoogleMeetLink] = useState('');
  const [agenda, setAgenda] = useState('');
  const [reminderMinutesBefore, setReminderMinutesBefore] = useState(30);
  const [clientId, setClientId] = useState<string | null>(null);
  const [clientLabel, setClientLabel] = useState<string | null>(null);
  const [leadId, setLeadId] = useState<string | null>(null);
  const [leadLabel, setLeadLabel] = useState<string | null>(null);

  const [linkPicker, setLinkPicker] = useState<'client' | 'lead' | null>(null);
  const [busy, setBusy] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const { data: clientsData } = useQuery({
    queryKey: ['clients', 'meeting-picker'],
    queryFn: () => crmApi.listClients({ pageSize: 50 }),
  });

  const { data: leadsData } = useQuery({
    queryKey: ['leads', 'meeting-picker'],
    queryFn: () => crmApi.listLeads({ pageSize: 50 }),
  });

  const normalizeTime = (raw: string) => (raw.length === 5 ? `${raw}:00` : raw);

  const handleSave = async () => {
    if (!title.trim()) {
      setErrorMessage('Meeting title is required.');
      return;
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(meetingDate)) {
      setErrorMessage('Use YYYY-MM-DD format for meeting date.');
      return;
    }
    if (!/^\d{2}:\d{2}(:\d{2})?$/.test(startTime) || !/^\d{2}:\d{2}(:\d{2})?$/.test(endTime)) {
      setErrorMessage('Use HH:mm format for start and end times.');
      return;
    }

    setBusy(true);
    setErrorMessage(null);
    try {
      const created = await operationsApi.createMeeting({
        title: title.trim(),
        description: description.trim() || null,
        clientId,
        leadId,
        meetingDate,
        startTime: normalizeTime(startTime),
        endTime: normalizeTime(endTime),
        location: location.trim() || null,
        meetingType,
        agenda: agenda.trim() || null,
        googleMeetLink: googleMeetLink.trim() || null,
        reminderMinutesBefore,
      });

      const startLocal = new Date(`${meetingDate}T${normalizeTime(startTime)}`);
      if (!Number.isNaN(startLocal.getTime())) {
        const triggerDate = new Date(startLocal.getTime() - reminderMinutesBefore * 60_000);
        await scheduleLocalAndroidNotification({
          title: `Upcoming Meeting: ${created.title}`,
          body: `${created.meetingDate} at ${startTime}${created.location ? ` • ${created.location}` : ''}`,
          triggerDate,
          channelId: ANDROID_CHANNELS.MEETINGS,
        }).catch(() => undefined);
      }

      await queryClient.invalidateQueries({ queryKey: ['meetings'] });
      await queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      router.replace(`/meetings/${created.id}`);
    } catch (err) {
      setErrorMessage(err instanceof ApiClientError ? err.message : 'Unable to schedule meeting.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: theme.background }}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <View style={[styles.header, { paddingTop: Math.max(insets.top, spacing.md) + 8 }]}>
        <Pressable
          onPress={() => router.back()}
          style={[styles.iconBtn, { backgroundColor: theme.surface, borderColor: theme.border }]}
        >
          <ArrowLeft size={20} color={theme.textPrimary} />
        </Pressable>
        <View style={{ flex: 1 }}>
          <Text style={[typography.h1, { color: theme.textPrimary }]}>Schedule Meeting</Text>
          <Text style={[typography.caption, { color: theme.textMuted }]}>
            Auto-syncs reminders & alerts
          </Text>
        </View>
      </View>

      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        {errorMessage ? (
          <View style={{ marginBottom: spacing.md }}>
            <StatusFeedbackBanner variant="error" message={errorMessage} />
          </View>
        ) : null}

        <GlassCard style={{ marginBottom: spacing.md }}>
          <Text style={[typography.caption, { color: theme.textSecondary }]}>Title *</Text>
          <TextInput
            value={title}
            onChangeText={setTitle}
            placeholder="Discovery call with client"
            placeholderTextColor={theme.textMuted}
            style={[styles.input, { color: theme.textPrimary, borderColor: theme.border, backgroundColor: theme.surfaceMuted }]}
          />

          <Text style={[typography.caption, { color: theme.textSecondary, marginTop: spacing.md }]}>
            Meeting Type
          </Text>
          <View style={styles.wrapChips}>
            {MEETING_TYPES.map((type) => {
              const active = meetingType === type;
              return (
                <Pressable
                  key={type}
                  onPress={() => setMeetingType(type)}
                  style={[
                    styles.chip,
                    {
                      backgroundColor: active ? theme.brand.primary : theme.surfaceMuted,
                      borderColor: active ? theme.brand.primary : theme.border,
                    },
                  ]}
                >
                  <Text style={[typography.caption, { color: active ? '#FFFFFF' : theme.textSecondary }]}>
                    {type}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <Text style={[typography.caption, { color: theme.textSecondary, marginTop: spacing.md }]}>
            Link Client or Lead (Optional)
          </Text>
          <View style={styles.linkRow}>
            <Pressable
              onPress={() => setLinkPicker('client')}
              style={[styles.linkBtn, { borderColor: theme.border, backgroundColor: theme.surfaceMuted }]}
            >
              <Briefcase size={16} color={theme.brand.primary} />
              <Text style={[typography.caption, { color: theme.textPrimary }]} numberOfLines={1}>
                {clientLabel ?? 'Select Client'}
              </Text>
            </Pressable>
            <Pressable
              onPress={() => setLinkPicker('lead')}
              style={[styles.linkBtn, { borderColor: theme.border, backgroundColor: theme.surfaceMuted }]}
            >
              <FunnelSimple size={16} color={theme.brand.accent} />
              <Text style={[typography.caption, { color: theme.textPrimary }]} numberOfLines={1}>
                {leadLabel ?? 'Select Lead'}
              </Text>
            </Pressable>
          </View>
          {clientId || leadId ? (
            <Pressable
              onPress={() => {
                setClientId(null);
                setClientLabel(null);
                setLeadId(null);
                setLeadLabel(null);
              }}
              style={{ marginTop: 6 }}
            >
              <Text style={[typography.caption, { color: theme.danger }]}>Clear linked record</Text>
            </Pressable>
          ) : null}
        </GlassCard>

        <GlassCard style={{ marginBottom: spacing.md }}>
          <Text style={[typography.caption, { color: theme.textSecondary }]}>Date (YYYY-MM-DD) *</Text>
          <TextInput
            value={meetingDate}
            onChangeText={setMeetingDate}
            placeholder="2026-12-08"
            placeholderTextColor={theme.textMuted}
            style={[styles.input, { color: theme.textPrimary, borderColor: theme.border, backgroundColor: theme.surfaceMuted }]}
          />

          <View style={styles.timeRow}>
            <View style={{ flex: 1 }}>
              <Text style={[typography.caption, { color: theme.textSecondary }]}>Start (HH:mm)</Text>
              <TextInput
                value={startTime}
                onChangeText={setStartTime}
                placeholder="11:00"
                placeholderTextColor={theme.textMuted}
                style={[styles.input, { color: theme.textPrimary, borderColor: theme.border, backgroundColor: theme.surfaceMuted }]}
              />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[typography.caption, { color: theme.textSecondary }]}>End (HH:mm)</Text>
              <TextInput
                value={endTime}
                onChangeText={setEndTime}
                placeholder="12:00"
                placeholderTextColor={theme.textMuted}
                style={[styles.input, { color: theme.textPrimary, borderColor: theme.border, backgroundColor: theme.surfaceMuted }]}
              />
            </View>
          </View>

          <Text style={[typography.caption, { color: theme.textSecondary, marginTop: spacing.md }]}>
            Reminder Lead Time
          </Text>
          <View style={styles.wrapChips}>
            {REMINDER_OFFSETS.map((mins) => {
              const active = reminderMinutesBefore === mins;
              return (
                <Pressable
                  key={mins}
                  onPress={() => setReminderMinutesBefore(mins)}
                  style={[
                    styles.chip,
                    {
                      backgroundColor: active ? theme.brand.primary : theme.surfaceMuted,
                      borderColor: active ? theme.brand.primary : theme.border,
                    },
                  ]}
                >
                  <Text style={[typography.caption, { color: active ? '#FFFFFF' : theme.textSecondary }]}>
                    {mins >= 60 ? `${mins / 60}h before` : `${mins}m before`}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </GlassCard>

        <GlassCard style={{ marginBottom: spacing.lg }}>
          <Text style={[typography.caption, { color: theme.textSecondary }]}>Location</Text>
          <TextInput
            value={location}
            onChangeText={setLocation}
            placeholder="AstroX HQ / Client Office"
            placeholderTextColor={theme.textMuted}
            style={[styles.input, { color: theme.textPrimary, borderColor: theme.border, backgroundColor: theme.surfaceMuted }]}
          />

          <Text style={[typography.caption, { color: theme.textSecondary, marginTop: spacing.md }]}>
            Google Meet Link
          </Text>
          <TextInput
            value={googleMeetLink}
            onChangeText={setGoogleMeetLink}
            placeholder="https://meet.google.com/..."
            autoCapitalize="none"
            placeholderTextColor={theme.textMuted}
            style={[styles.input, { color: theme.textPrimary, borderColor: theme.border, backgroundColor: theme.surfaceMuted }]}
          />

          <Text style={[typography.caption, { color: theme.textSecondary, marginTop: spacing.md }]}>
            Agenda
          </Text>
          <TextInput
            value={agenda}
            onChangeText={setAgenda}
            placeholder="Campaign KPIs, ad spend budget, timeline..."
            multiline
            numberOfLines={3}
            placeholderTextColor={theme.textMuted}
            style={[
              styles.input,
              styles.multiline,
              { color: theme.textPrimary, borderColor: theme.border, backgroundColor: theme.surfaceMuted },
            ]}
          />

          <Text style={[typography.caption, { color: theme.textSecondary, marginTop: spacing.md }]}>
            Description / Internal Notes
          </Text>
          <TextInput
            value={description}
            onChangeText={setDescription}
            placeholder="Background context for participants"
            multiline
            numberOfLines={2}
            placeholderTextColor={theme.textMuted}
            style={[
              styles.input,
              styles.multiline,
              { color: theme.textPrimary, borderColor: theme.border, backgroundColor: theme.surfaceMuted },
            ]}
          />
        </GlassCard>

        <PrimaryButton title="Schedule Meeting" loading={busy} onPress={handleSave} />
      </ScrollView>

      <Modal visible={linkPicker !== null} transparent animationType="slide">
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalSheet, { backgroundColor: theme.surface, borderColor: theme.border }]}>
            <View style={styles.modalHead}>
              <Text style={[typography.h2, { color: theme.textPrimary }]}>
                {linkPicker === 'client' ? 'Select Client' : 'Select Lead'}
              </Text>
              <Pressable onPress={() => setLinkPicker(null)}>
                <X size={22} color={theme.textPrimary} />
              </Pressable>
            </View>
            <ScrollView style={{ maxHeight: 380 }}>
              {linkPicker === 'client'
                ? (clientsData?.items ?? []).map((c) => (
                    <Pressable
                      key={c.id}
                      onPress={() => {
                        setClientId(c.id);
                        setClientLabel(c.businessName);
                        setLeadId(null);
                        setLeadLabel(null);
                        setLinkPicker(null);
                      }}
                      style={[styles.pickRow, { borderColor: theme.borderSubtle }]}
                    >
                      <Text style={[typography.h3, { color: theme.textPrimary }]}>{c.businessName}</Text>
                      <Text style={[typography.caption, { color: theme.textMuted }]}>
                        {c.contactPerson} • {c.clientCode}
                      </Text>
                    </Pressable>
                  ))
                : (leadsData?.items ?? []).map((l) => (
                    <Pressable
                      key={l.id}
                      onPress={() => {
                        setLeadId(l.id);
                        setLeadLabel(l.businessName);
                        setClientId(null);
                        setClientLabel(null);
                        setLinkPicker(null);
                      }}
                      style={[styles.pickRow, { borderColor: theme.borderSubtle }]}
                    >
                      <Text style={[typography.h3, { color: theme.textPrimary }]}>{l.businessName}</Text>
                      <Text style={[typography.caption, { color: theme.textMuted }]}>
                        {l.contactPerson} • {l.status}
                      </Text>
                    </Pressable>
                  ))}
            </ScrollView>
          </View>
        </View>
      </Modal>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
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
  input: {
    marginTop: 6,
    borderRadius: radii.md,
    borderWidth: 1,
    paddingHorizontal: spacing.md,
    height: 44,
    fontSize: 15,
  },
  multiline: { height: 84, paddingTop: spacing.sm, textAlignVertical: 'top' },
  wrapChips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs, marginTop: 8 },
  chip: {
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
    borderRadius: radii.full,
    borderWidth: 1,
  },
  linkRow: { flexDirection: 'row', gap: spacing.sm, marginTop: 8 },
  linkBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: spacing.md,
    height: 42,
    borderRadius: radii.md,
    borderWidth: 1,
  },
  timeRow: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.md },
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
  modalHead: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: spacing.md,
  },
  pickRow: {
    paddingVertical: spacing.md,
    borderBottomWidth: 1,
  },
});
