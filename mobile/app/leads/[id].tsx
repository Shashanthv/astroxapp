import React, { useState } from 'react';
import {
  Alert,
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
  ArrowsLeftRight,
  ChatCircleText,
  CheckCircle,
  EnvelopeSimple,
  NotePencil,
  Phone,
  Trash,
  X,
} from 'phosphor-react-native';
import { useAppTheme } from '../../src/theme/ThemeProvider';
import { radii, spacing, typography } from '../../src/theme/tokens';
import { useAuthStore } from '../../src/store/authStore';
import { PERMISSIONS } from '../../src/types/api';
import { LEAD_STATUSES, LeadStatusType } from '../../src/types/crm';
import { crmApi } from '../../src/api/crmApi';
import { employeesApi } from '../../src/api/employeesApi';
import { ApiClientError } from '../../src/api/client';
import { dialPhoneNumber, openEmailComposer, openWhatsAppChat } from '../../src/utils/linkingActions';
import { GlassCard } from '../../src/components/ui/GlassCard';
import { PrimaryButton } from '../../src/components/ui/PrimaryButton';
import { SkeletonBox } from '../../src/components/ui/SkeletonBox';
import { StatusFeedbackBanner } from '../../src/components/ui/StatusFeedbackBanner';

export default function LeadDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const leadId = typeof id === 'string' ? id : '';
  const { theme } = useAppTheme();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const queryClient = useQueryClient();
  const hasPermission = useAuthStore((s) => s.hasPermission);

  const canConvert = hasPermission(PERMISSIONS.LEADS_CONVERT);
  const canTransfer = hasPermission(PERMISSIONS.LEADS_ASSIGN);
  const canDelete = hasPermission(PERMISSIONS.LEADS_DELETE);

  const [feedback, setFeedback] = useState<{ variant: 'success' | 'error'; msg: string } | null>(null);
  const [followUpModal, setFollowUpModal] = useState(false);
  const [followUpTitle, setFollowUpTitle] = useState('');
  const [followUpDesc, setFollowUpDesc] = useState('');
  const [convertModal, setConvertModal] = useState(false);
  const [gstInput, setGstInput] = useState('');
  const [transferModal, setTransferModal] = useState(false);
  const [busy, setBusy] = useState(false);

  const { data: lead, isLoading, isFetching, error, refetch } = useQuery({
    queryKey: ['leads', 'detail', leadId],
    queryFn: () => crmApi.getLead(leadId),
    enabled: Boolean(leadId),
  });

  const { data: employees } = useQuery({
    queryKey: ['employees', 'transfer-targets'],
    queryFn: () => employeesApi.list({ status: 'Active', pageSize: 50 }),
    enabled: canTransfer && transferModal,
  });

  const handleStageChange = async (nextStatus: LeadStatusType) => {
    setBusy(true);
    setFeedback(null);
    try {
      await crmApi.changeLeadStatus(leadId, nextStatus);
      await queryClient.invalidateQueries({ queryKey: ['leads'] });
      await queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      setFeedback({ variant: 'success', msg: `Moved lead to ${nextStatus}.` });
    } catch (err) {
      setFeedback({ variant: 'error', msg: err instanceof ApiClientError ? err.message : 'Status update failed.' });
    } finally {
      setBusy(false);
    }
  };

  const handleAddFollowUp = async () => {
    if (!followUpTitle.trim()) return;
    setBusy(true);
    try {
      await crmApi.addLeadFollowUp(leadId, {
        title: followUpTitle.trim(),
        description: followUpDesc.trim() || undefined,
      });
      setFollowUpModal(false);
      setFollowUpTitle('');
      setFollowUpDesc('');
      await queryClient.invalidateQueries({ queryKey: ['leads', 'detail', leadId] });
      setFeedback({ variant: 'success', msg: 'Follow-up note added.' });
    } catch (err) {
      setFeedback({ variant: 'error', msg: err instanceof ApiClientError ? err.message : 'Failed to save follow-up.' });
    } finally {
      setBusy(false);
    }
  };

  const handleConvert = async () => {
    setBusy(true);
    try {
      const res = await crmApi.convertLeadToClient(leadId, {
        gstNumber: gstInput.trim() || undefined,
      });
      setConvertModal(false);
      await queryClient.invalidateQueries({ queryKey: ['leads'] });
      await queryClient.invalidateQueries({ queryKey: ['clients'] });
      await queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      router.replace(`/clients/${res.clientId}`);
    } catch (err) {
      setFeedback({ variant: 'error', msg: err instanceof ApiClientError ? err.message : 'Conversion failed.' });
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = () => {
    Alert.alert('Delete Lead', 'Remove this lead from the pipeline?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          await crmApi.deleteLead(leadId);
          await queryClient.invalidateQueries({ queryKey: ['leads'] });
          router.back();
        },
      },
    ]);
  };

  return (
    <View style={{ flex: 1, backgroundColor: theme.background }}>
      <ScrollView
        contentContainerStyle={[
          styles.content,
          { paddingTop: Math.max(insets.top, spacing.md) + 8, paddingBottom: 60 },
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
            {lead?.businessName ?? 'Lead Details'}
          </Text>
          {canDelete && lead ? (
            <Pressable
              onPress={handleDelete}
              style={[styles.iconBtn, { backgroundColor: theme.dangerSoft, borderColor: theme.danger }]}
            >
              <Trash size={18} color={theme.danger} />
            </Pressable>
          ) : null}
        </View>

        {feedback ? (
          <View style={{ marginBottom: spacing.md }}>
            <StatusFeedbackBanner variant={feedback.variant} message={feedback.msg} />
          </View>
        ) : null}

        {error ? (
          <StatusFeedbackBanner variant="error" message={(error as Error).message || 'Failed to load lead.'} />
        ) : isLoading || !lead ? (
          <SkeletonBox height={220} />
        ) : (
          <>
            <GlassCard style={{ marginBottom: spacing.md }}>
              <Text style={[typography.micro, { color: theme.brand.accent }]}>
                {lead.leadCode} • {lead.leadSourceName} • {lead.priority} Priority
              </Text>
              <Text style={[typography.h2, { color: theme.textPrimary, marginTop: 4 }]}>
                {lead.contactPerson}
              </Text>
              <Text style={[typography.body, { color: theme.textSecondary, marginTop: 2 }]}>
                {lead.phoneNumber} {lead.email ? `• ${lead.email}` : ''}
              </Text>
              {lead.estimatedBudget ? (
                <Text style={[typography.h3, { color: theme.success, marginTop: spacing.sm }]}>
                  Est. Budget: ₹{Math.round(lead.estimatedBudget).toLocaleString('en-IN')}
                </Text>
              ) : null}
              {lead.assignedEmployeeName ? (
                <Text style={[typography.caption, { color: theme.textMuted, marginTop: 4 }]}>
                  Owner: {lead.assignedEmployeeName}
                </Text>
              ) : null}

              {/* Quick Comm Actions */}
              <View style={styles.commRow}>
                <Pressable
                  onPress={() => {
                    void dialPhoneNumber(lead.phoneNumber);
                  }}
                  style={[styles.commBtn, { backgroundColor: theme.brand.primarySoft }]}
                >
                  <Phone size={16} color={theme.brand.primary} weight="bold" />
                  <Text style={[typography.caption, { color: theme.brand.primary }]}>Call</Text>
                </Pressable>
                <Pressable
                  onPress={() => {
                    void openWhatsAppChat(lead.whatsAppNumber ?? lead.phoneNumber);
                  }}
                  style={[styles.commBtn, { backgroundColor: theme.successSoft }]}
                >
                  <ChatCircleText size={16} color={theme.success} weight="bold" />
                  <Text style={[typography.caption, { color: theme.success }]}>WhatsApp</Text>
                </Pressable>
                {lead.email ? (
                  <Pressable
                    onPress={() => {
                      void openEmailComposer(lead.email, `AstroX Proposal — ${lead.businessName}`);
                    }}
                    style={[styles.commBtn, { backgroundColor: theme.infoSoft }]}
                  >
                    <EnvelopeSimple size={16} color={theme.info} weight="bold" />
                    <Text style={[typography.caption, { color: theme.info }]}>Email</Text>
                  </Pressable>
                ) : null}
              </View>
            </GlassCard>

            {/* Pipeline Stage */}
            <GlassCard style={{ marginBottom: spacing.md }}>
              <Text style={[typography.h3, { color: theme.textPrimary, marginBottom: spacing.sm }]}>
                Pipeline Stage
              </Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.stageRow}>
                {LEAD_STATUSES.map((st) => {
                  const active = lead.status === st;
                  return (
                    <Pressable
                      key={st}
                      disabled={busy}
                      onPress={() => {
                        void handleStageChange(st);
                      }}
                      style={[
                        styles.stageChip,
                        {
                          backgroundColor: active ? theme.brand.primary : theme.surfaceMuted,
                          borderColor: active ? theme.brand.primary : theme.border,
                        },
                      ]}
                    >
                      <Text style={[typography.caption, { color: active ? '#FFFFFF' : theme.textSecondary }]}>
                        {st}
                      </Text>
                    </Pressable>
                  );
                })}
              </ScrollView>

              <View style={styles.actionStack}>
                <PrimaryButton
                  title="Add Follow-Up Note"
                  variant="outline"
                  onPress={() => setFollowUpModal(true)}
                  leftIcon={<NotePencil size={18} color={theme.brand.primary} />}
                />
                {canTransfer ? (
                  <PrimaryButton
                    title="Transfer Ownership"
                    variant="outline"
                    onPress={() => setTransferModal(true)}
                    leftIcon={<ArrowsLeftRight size={18} color={theme.brand.accent} />}
                  />
                ) : null}
                {canConvert && !lead.convertedClientId ? (
                  <PrimaryButton
                    title="Convert Lead to Client"
                    onPress={() => setConvertModal(true)}
                    leftIcon={<CheckCircle size={18} color="#FFFFFF" weight="bold" />}
                  />
                ) : lead.convertedClientId ? (
                  <PrimaryButton
                    title="Open Converted Client Profile"
                    onPress={() => router.push(`/clients/${lead.convertedClientId}`)}
                  />
                ) : null}
              </View>
            </GlassCard>

            {/* History */}
            <GlassCard>
              <Text style={[typography.h3, { color: theme.textPrimary, marginBottom: spacing.sm }]}>
                Lead History ({lead.activities.length})
              </Text>
              {lead.activities.map((act) => (
                <View key={act.id} style={[styles.historyRow, { borderColor: theme.borderSubtle }]}>
                  <Text style={[typography.bodyMedium, { color: theme.textPrimary }]}>{act.title}</Text>
                  {act.description ? (
                    <Text style={[typography.caption, { color: theme.textSecondary, marginTop: 2 }]}>
                      {act.description}
                    </Text>
                  ) : null}
                  <Text style={[typography.micro, { color: theme.textMuted, marginTop: 3 }]}>
                    {act.performedByEmployeeName ?? 'System'} •{' '}
                    {new Date(act.occurredAtUtc).toLocaleString()}
                  </Text>
                </View>
              ))}
            </GlassCard>
          </>
        )}
      </ScrollView>

      {/* Follow-Up Modal */}
      <Modal visible={followUpModal} transparent animationType="fade" onRequestClose={() => setFollowUpModal(false)}>
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalCard, { backgroundColor: theme.surfaceElevated, borderColor: theme.border }]}>
            <View style={styles.modalHeader}>
              <Text style={[typography.h2, { color: theme.textPrimary }]}>Add Follow-Up</Text>
              <Pressable onPress={() => setFollowUpModal(false)}>
                <X size={20} color={theme.textMuted} />
              </Pressable>
            </View>
            <TextInput
              value={followUpTitle}
              onChangeText={setFollowUpTitle}
              placeholder="Summary (e.g. Discovery call completed)"
              placeholderTextColor={theme.textMuted}
              style={[styles.input, typography.body, { color: theme.textPrimary, borderColor: theme.border, backgroundColor: theme.surface }]}
            />
            <TextInput
              value={followUpDesc}
              onChangeText={setFollowUpDesc}
              placeholder="Detailed notes..."
              placeholderTextColor={theme.textMuted}
              multiline
              style={[styles.input, { minHeight: 84, textAlignVertical: 'top' }, typography.body, { color: theme.textPrimary, borderColor: theme.border, backgroundColor: theme.surface }]}
            />
            <PrimaryButton title="Save Note" onPress={handleAddFollowUp} loading={busy} />
          </View>
        </View>
      </Modal>

      {/* Convert Modal */}
      <Modal visible={convertModal} transparent animationType="fade" onRequestClose={() => setConvertModal(false)}>
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalCard, { backgroundColor: theme.surfaceElevated, borderColor: theme.border }]}>
            <View style={styles.modalHeader}>
              <Text style={[typography.h2, { color: theme.textPrimary }]}>Convert to Client</Text>
              <Pressable onPress={() => setConvertModal(false)}>
                <X size={20} color={theme.textMuted} />
              </Pressable>
            </View>
            <Text style={[typography.body, { color: theme.textSecondary, marginBottom: spacing.md }]}>
              This marks the lead as Won and creates an active CRM Client profile.
            </Text>
            <TextInput
              value={gstInput}
              onChangeText={setGstInput}
              placeholder="Client GST Number (Optional)"
              placeholderTextColor={theme.textMuted}
              autoCapitalize="characters"
              style={[styles.input, typography.body, { color: theme.textPrimary, borderColor: theme.border, backgroundColor: theme.surface }]}
            />
            <PrimaryButton title="Convert Now" onPress={handleConvert} loading={busy} />
          </View>
        </View>
      </Modal>

      {/* Transfer Ownership Modal */}
      <Modal visible={transferModal} transparent animationType="fade" onRequestClose={() => setTransferModal(false)}>
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalCard, { backgroundColor: theme.surfaceElevated, borderColor: theme.border }]}>
            <View style={styles.modalHeader}>
              <Text style={[typography.h2, { color: theme.textPrimary }]}>Transfer Lead</Text>
              <Pressable onPress={() => setTransferModal(false)}>
                <X size={20} color={theme.textMuted} />
              </Pressable>
            </View>
            <ScrollView style={{ maxHeight: 280 }}>
              {(employees?.items ?? []).map((emp) => (
                <Pressable
                  key={emp.id}
                  onPress={async () => {
                    setTransferModal(false);
                    await crmApi.transferLead(leadId, emp.id, 'Transferred via mobile CRM');
                    await queryClient.invalidateQueries({ queryKey: ['leads'] });
                  }}
                  style={[styles.transferRow, { borderColor: theme.borderSubtle }]}
                >
                  <Text style={[typography.h3, { color: theme.textPrimary }]}>{emp.fullName}</Text>
                  <Text style={[typography.caption, { color: theme.textMuted }]}>
                    {emp.designation} • {emp.employeeCode}
                  </Text>
                </Pressable>
              ))}
            </ScrollView>
          </View>
        </View>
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
  commRow: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.lg },
  commBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 10,
    borderRadius: radii.md,
  },
  stageRow: { gap: spacing.sm, paddingBottom: spacing.md },
  stageChip: { paddingHorizontal: spacing.md, paddingVertical: 7, borderRadius: radii.full, borderWidth: 1 },
  actionStack: { gap: spacing.sm, marginTop: spacing.sm },
  historyRow: { paddingVertical: spacing.sm + 2, borderBottomWidth: 1 },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(6, 8, 18, 0.72)',
    justifyContent: 'center',
    paddingHorizontal: spacing.lg,
  },
  modalCard: { borderRadius: radii.xl, borderWidth: 1, padding: spacing.xl },
  modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: spacing.md },
  input: { borderWidth: 1, borderRadius: radii.md, paddingHorizontal: spacing.md, paddingVertical: spacing.sm + 2, marginBottom: spacing.md },
  transferRow: { paddingVertical: spacing.md, borderBottomWidth: 1 },
});
