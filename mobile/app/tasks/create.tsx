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
import { ArrowLeft, Briefcase, FunnelSimple, User, X } from 'phosphor-react-native';
import { useAppTheme } from '../../src/theme/ThemeProvider';
import { radii, spacing, typography } from '../../src/theme/tokens';
import { ApiClientError } from '../../src/api/client';
import { crmApi } from '../../src/api/crmApi';
import { employeesApi } from '../../src/api/employeesApi';
import { operationsApi } from '../../src/api/operationsApi';
import { TASK_PRIORITIES, TaskPriorityEnum } from '../../src/types/operations';
import {
  ANDROID_CHANNELS,
  scheduleLocalAndroidNotification,
} from '../../src/utils/notifications';
import { GlassCard } from '../../src/components/ui/GlassCard';
import { PrimaryButton } from '../../src/components/ui/PrimaryButton';
import { StatusFeedbackBanner } from '../../src/components/ui/StatusFeedbackBanner';

export default function CreateTaskScreen() {
  const { theme } = useAppTheme();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const queryClient = useQueryClient();

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [priority, setPriority] = useState<TaskPriorityEnum>('Medium');
  const [dueDateInput, setDueDateInput] = useState('');
  const [assigneeId, setAssigneeId] = useState<string | null>(null);
  const [assigneeName, setAssigneeName] = useState<string | null>(null);
  const [clientId, setClientId] = useState<string | null>(null);
  const [clientName, setClientName] = useState<string | null>(null);
  const [leadId, setLeadId] = useState<string | null>(null);
  const [leadName, setLeadName] = useState<string | null>(null);

  const [picker, setPicker] = useState<'employee' | 'client' | 'lead' | null>(null);
  const [busy, setBusy] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const { data: employeesData } = useQuery({
    queryKey: ['employees', 'task-picker'],
    queryFn: () => employeesApi.list({ status: 'Active', pageSize: 60 }),
  });

  const { data: clientsData } = useQuery({
    queryKey: ['clients', 'task-picker'],
    queryFn: () => crmApi.listClients({ pageSize: 50 }),
  });

  const { data: leadsData } = useQuery({
    queryKey: ['leads', 'task-picker'],
    queryFn: () => crmApi.listLeads({ pageSize: 50 }),
  });

  const handleSave = async () => {
    if (!title.trim()) {
      setErrorMessage('Task title is required.');
      return;
    }

    let dueIso: string | null = null;
    let dueLocal: Date | null = null;
    if (dueDateInput.trim()) {
      const parsed = new Date(`${dueDateInput.trim()}T18:00:00`);
      if (Number.isNaN(parsed.getTime())) {
        setErrorMessage('Use YYYY-MM-DD format for due date.');
        return;
      }
      dueIso = parsed.toISOString();
      dueLocal = parsed;
    }

    setBusy(true);
    setErrorMessage(null);
    try {
      const created = await operationsApi.createTask({
        title: title.trim(),
        description: description.trim() || null,
        priority,
        assignedEmployeeId: assigneeId,
        dueDateUtc: dueIso,
        relatedClientId: clientId,
        relatedLeadId: leadId,
      });

      if (dueLocal) {
        await scheduleLocalAndroidNotification({
          title: `Task Due: ${created.title}`,
          body: `${created.priority} priority • Assigned to ${created.assignedEmployeeName}`,
          triggerDate: new Date(dueLocal.getTime() - 2 * 60 * 60_000),
          channelId: ANDROID_CHANNELS.ALERTS,
        }).catch(() => undefined);
      }

      await queryClient.invalidateQueries({ queryKey: ['tasks'] });
      await queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      router.replace(`/tasks/${created.id}`);
    } catch (err) {
      setErrorMessage(err instanceof ApiClientError ? err.message : 'Unable to create task.');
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
          <Text style={[typography.h1, { color: theme.textPrimary }]}>Assign Task</Text>
          <Text style={[typography.caption, { color: theme.textMuted }]}>
            Creates deadline reminder & assignee alert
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
            placeholder="Prepare Q1 performance marketing deck"
            placeholderTextColor={theme.textMuted}
            style={[styles.input, { color: theme.textPrimary, borderColor: theme.border, backgroundColor: theme.surfaceMuted }]}
          />

          <Text style={[typography.caption, { color: theme.textSecondary, marginTop: spacing.md }]}>
            Description
          </Text>
          <TextInput
            value={description}
            onChangeText={setDescription}
            placeholder="Deliverable expectations, links, scope..."
            multiline
            placeholderTextColor={theme.textMuted}
            style={[
              styles.input,
              styles.multiline,
              { color: theme.textPrimary, borderColor: theme.border, backgroundColor: theme.surfaceMuted },
            ]}
          />

          <Text style={[typography.caption, { color: theme.textSecondary, marginTop: spacing.md }]}>
            Priority
          </Text>
          <View style={styles.wrapChips}>
            {TASK_PRIORITIES.map((p) => {
              const active = priority === p;
              return (
                <Pressable
                  key={p}
                  onPress={() => setPriority(p)}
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
        </GlassCard>

        <GlassCard style={{ marginBottom: spacing.lg }}>
          <Text style={[typography.caption, { color: theme.textSecondary }]}>Assignee</Text>
          <Pressable
            onPress={() => setPicker('employee')}
            style={[styles.pickBtn, { borderColor: theme.border, backgroundColor: theme.surfaceMuted }]}
          >
            <User size={16} color={theme.brand.primary} />
            <Text style={[typography.body, { color: theme.textPrimary }]}>
              {assigneeName ?? 'Assign to myself (default)'}
            </Text>
          </Pressable>

          <Text style={[typography.caption, { color: theme.textSecondary, marginTop: spacing.md }]}>
            Due Date (YYYY-MM-DD, optional)
          </Text>
          <TextInput
            value={dueDateInput}
            onChangeText={setDueDateInput}
            placeholder="2026-12-15"
            placeholderTextColor={theme.textMuted}
            style={[styles.input, { color: theme.textPrimary, borderColor: theme.border, backgroundColor: theme.surfaceMuted }]}
          />

          <Text style={[typography.caption, { color: theme.textSecondary, marginTop: spacing.md }]}>
            Link Client or Lead (Optional)
          </Text>
          <View style={styles.linkRow}>
            <Pressable
              onPress={() => setPicker('client')}
              style={[styles.linkBtn, { borderColor: theme.border, backgroundColor: theme.surfaceMuted }]}
            >
              <Briefcase size={16} color={theme.brand.primary} />
              <Text style={[typography.caption, { color: theme.textPrimary }]} numberOfLines={1}>
                {clientName ?? 'Select Client'}
              </Text>
            </Pressable>
            <Pressable
              onPress={() => setPicker('lead')}
              style={[styles.linkBtn, { borderColor: theme.border, backgroundColor: theme.surfaceMuted }]}
            >
              <FunnelSimple size={16} color={theme.brand.accent} />
              <Text style={[typography.caption, { color: theme.textPrimary }]} numberOfLines={1}>
                {leadName ?? 'Select Lead'}
              </Text>
            </Pressable>
          </View>
        </GlassCard>

        <PrimaryButton title="Create & Assign Task" loading={busy} onPress={handleSave} />
      </ScrollView>

      <Modal visible={picker !== null} transparent animationType="slide">
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalSheet, { backgroundColor: theme.surface, borderColor: theme.border }]}>
            <View style={styles.modalHead}>
              <Text style={[typography.h2, { color: theme.textPrimary }]}>
                {picker === 'employee'
                  ? 'Select Assignee'
                  : picker === 'client'
                    ? 'Select Client'
                    : 'Select Lead'}
              </Text>
              <Pressable onPress={() => setPicker(null)}>
                <X size={22} color={theme.textPrimary} />
              </Pressable>
            </View>
            <ScrollView style={{ maxHeight: 380 }}>
              {picker === 'employee'
                ? (employeesData?.items ?? []).map((e) => (
                    <Pressable
                      key={e.id}
                      onPress={() => {
                        setAssigneeId(e.id);
                        setAssigneeName(e.fullName);
                        setPicker(null);
                      }}
                      style={[styles.pickRow, { borderColor: theme.borderSubtle }]}
                    >
                      <Text style={[typography.h3, { color: theme.textPrimary }]}>{e.fullName}</Text>
                      <Text style={[typography.caption, { color: theme.textMuted }]}>
                        {e.designation} • {e.employeeCode}
                      </Text>
                    </Pressable>
                  ))
                : picker === 'client'
                  ? (clientsData?.items ?? []).map((c) => (
                      <Pressable
                        key={c.id}
                        onPress={() => {
                          setClientId(c.id);
                          setClientName(c.businessName);
                          setPicker(null);
                        }}
                        style={[styles.pickRow, { borderColor: theme.borderSubtle }]}
                      >
                        <Text style={[typography.h3, { color: theme.textPrimary }]}>
                          {c.businessName}
                        </Text>
                        <Text style={[typography.caption, { color: theme.textMuted }]}>
                          {c.contactPerson}
                        </Text>
                      </Pressable>
                    ))
                  : (leadsData?.items ?? []).map((l) => (
                      <Pressable
                        key={l.id}
                        onPress={() => {
                          setLeadId(l.id);
                          setLeadName(l.businessName);
                          setPicker(null);
                        }}
                        style={[styles.pickRow, { borderColor: theme.borderSubtle }]}
                      >
                        <Text style={[typography.h3, { color: theme.textPrimary }]}>
                          {l.businessName}
                        </Text>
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
  pickBtn: {
    marginTop: 6,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: spacing.md,
    height: 44,
    borderRadius: radii.md,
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
