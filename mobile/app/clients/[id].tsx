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
  EnvelopeSimple,
  NotePencil,
  PencilSimple,
  Phone,
  Plus,
  X,
} from 'phosphor-react-native';
import { useAppTheme } from '../../src/theme/ThemeProvider';
import { radii, spacing, typography } from '../../src/theme/tokens';
import { crmApi } from '../../src/api/crmApi';
import { ClientStatusType } from '../../src/types/crm';
import { ApiClientError } from '../../src/api/client';
import { dialPhoneNumber, openEmailComposer, openWhatsAppChat } from '../../src/utils/linkingActions';
import { GlassCard } from '../../src/components/ui/GlassCard';
import { PrimaryButton } from '../../src/components/ui/PrimaryButton';
import { SkeletonBox } from '../../src/components/ui/SkeletonBox';
import { StatusFeedbackBanner } from '../../src/components/ui/StatusFeedbackBanner';

type ClientTab = 'timeline' | 'contacts' | 'services' | 'financials' | 'meetings';

export default function ClientDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const clientId = typeof id === 'string' ? id : '';
  const { theme } = useAppTheme();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const queryClient = useQueryClient();

  const [tab, setTab] = useState<ClientTab>('timeline');
  const [noteModal, setNoteModal] = useState(false);
  const [noteTitle, setNoteTitle] = useState('');
  const [noteBody, setNoteBody] = useState('');
  const [contactModal, setContactModal] = useState(false);
  const [cName, setCName] = useState('');
  const [cPhone, setCPhone] = useState('');
  const [cEmail, setCEmail] = useState('');
  const [cRole, setCRole] = useState('');
  const [editModal, setEditModal] = useState(false);
  const [eBusiness, setEBusiness] = useState('');
  const [eContact, setEContact] = useState('');
  const [eMobile, setEMobile] = useState('');
  const [eWhatsapp, setEWhatsapp] = useState('');
  const [eEmail, setEEmail] = useState('');
  const [eWebsite, setEWebsite] = useState('');
  const [eAddress, setEAddress] = useState('');
  const [eGst, setEGst] = useState('');
  const [eIndustry, setEIndustry] = useState('');
  const [eNotes, setENotes] = useState('');
  const [eStatus, setEStatus] = useState<ClientStatusType>('Active');
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ variant: 'success' | 'error'; msg: string } | null>(null);

  const { data: client, isLoading, isFetching, error, refetch } = useQuery({
    queryKey: ['clients', 'detail', clientId],
    queryFn: () => crmApi.getClient(clientId),
    enabled: Boolean(clientId),
  });

  const { data: timeline, refetch: refetchTimeline } = useQuery({
    queryKey: ['clients', 'timeline', clientId],
    queryFn: () => crmApi.getClientTimeline(clientId),
    enabled: Boolean(clientId),
  });

  const handleSaveNote = async () => {
    if (!noteTitle.trim() || !noteBody.trim()) return;
    setBusy(true);
    try {
      await crmApi.addClientNote(clientId, noteTitle.trim(), noteBody.trim());
      setNoteModal(false);
      setNoteTitle('');
      setNoteBody('');
      await queryClient.invalidateQueries({ queryKey: ['clients', 'timeline', clientId] });
      setFeedback({ variant: 'success', msg: 'Note added to client timeline.' });
    } catch (err) {
      setFeedback({ variant: 'error', msg: err instanceof ApiClientError ? err.message : 'Unable to save note.' });
    } finally {
      setBusy(false);
    }
  };

  const handleAddContact = async () => {
    if (!cName.trim() || !cPhone.trim()) return;
    setBusy(true);
    try {
      await crmApi.addClientContact(clientId, {
        fullName: cName.trim(),
        phoneNumber: cPhone.trim(),
        email: cEmail.trim() || undefined,
        designation: cRole.trim() || undefined,
        isPrimary: false,
      });
      setContactModal(false);
      setCName('');
      setCPhone('');
      setCEmail('');
      setCRole('');
      await queryClient.invalidateQueries({ queryKey: ['clients', 'detail', clientId] });
      setFeedback({ variant: 'success', msg: 'Contact saved.' });
    } catch (err) {
      setFeedback({ variant: 'error', msg: err instanceof ApiClientError ? err.message : 'Unable to save contact.' });
    } finally {
      setBusy(false);
    }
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
              void refetchTimeline();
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
            {client?.businessName ?? 'Client Profile'}
          </Text>
          {client ? (
            <Pressable
              onPress={() => {
                setEBusiness(client.businessName);
                setEContact(client.contactPerson);
                setEMobile(client.mobileNumber);
                setEWhatsapp(client.whatsAppNumber ?? '');
                setEEmail(client.email ?? '');
                setEWebsite(client.website ?? '');
                setEAddress(client.businessAddress ?? '');
                setEGst(client.gstNumber ?? '');
                setEIndustry(client.industry ?? '');
                setENotes(client.notes ?? '');
                setEStatus((client.status as ClientStatusType) || 'Active');
                setEditModal(true);
              }}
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
          <StatusFeedbackBanner variant="error" message={(error as Error).message || 'Failed to load client.'} />
        ) : isLoading || !client ? (
          <SkeletonBox height={220} />
        ) : (
          <>
            <GlassCard style={{ marginBottom: spacing.md }}>
              <Text style={[typography.micro, { color: theme.brand.accent }]}>
                {client.clientCode} • {client.status} • Since {client.clientSince}
              </Text>
              <Text style={[typography.h2, { color: theme.textPrimary, marginTop: 4 }]}>
                {client.contactPerson}
              </Text>
              <Text style={[typography.body, { color: theme.textSecondary, marginTop: 2 }]}>
                {client.mobileNumber} {client.email ? `• ${client.email}` : ''}
              </Text>
              {client.gstNumber ? (
                <Text style={[typography.caption, { color: theme.textMuted, marginTop: 4 }]}>
                  GSTIN: {client.gstNumber}
                </Text>
              ) : null}
              {client.businessAddress ? (
                <Text style={[typography.caption, { color: theme.textMuted, marginTop: 2 }]}>
                  {client.businessAddress}
                </Text>
              ) : null}

              <View style={styles.commRow}>
                <Pressable
                  onPress={() => {
                    void dialPhoneNumber(client.mobileNumber);
                  }}
                  style={[styles.commBtn, { backgroundColor: theme.brand.primarySoft }]}
                >
                  <Phone size={16} color={theme.brand.primary} weight="bold" />
                  <Text style={[typography.caption, { color: theme.brand.primary }]}>Call</Text>
                </Pressable>
                <Pressable
                  onPress={() => {
                    void openWhatsAppChat(client.whatsAppNumber ?? client.mobileNumber);
                  }}
                  style={[styles.commBtn, { backgroundColor: theme.successSoft }]}
                >
                  <ChatCircleText size={16} color={theme.success} weight="bold" />
                  <Text style={[typography.caption, { color: theme.success }]}>WhatsApp</Text>
                </Pressable>
                {client.email ? (
                  <Pressable
                    onPress={() => {
                      void openEmailComposer(client.email);
                    }}
                    style={[styles.commBtn, { backgroundColor: theme.infoSoft }]}
                  >
                    <EnvelopeSimple size={16} color={theme.info} weight="bold" />
                    <Text style={[typography.caption, { color: theme.info }]}>Email</Text>
                  </Pressable>
                ) : null}
              </View>

              <View style={{ flexDirection: 'row', gap: spacing.sm, marginTop: spacing.md }}>
                <PrimaryButton
                  title="Add Note"
                  variant="outline"
                  onPress={() => setNoteModal(true)}
                  leftIcon={<NotePencil size={16} color={theme.brand.primary} />}
                  style={{ flex: 1 }}
                />
                <PrimaryButton
                  title="Add Contact"
                  variant="outline"
                  onPress={() => setContactModal(true)}
                  leftIcon={<Plus size={16} color={theme.brand.accent} />}
                  style={{ flex: 1 }}
                />
              </View>
            </GlassCard>

            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.tabRow}>
              {(
                [
                  ['timeline', `Timeline (${timeline?.length ?? 0})`],
                  ['contacts', `Contacts (${client.contacts.length})`],
                  ['services', `Services (${client.purchasedServices.length})`],
                  ['financials', `Quotes & Inv (${client.quotations.length + client.invoices.length})`],
                  ['meetings', `Meetings (${client.meetings.length})`],
                ] as [ClientTab, string][]
              ).map(([key, label]) => {
                const active = tab === key;
                return (
                  <Pressable
                    key={key}
                    onPress={() => setTab(key)}
                    style={[
                      styles.tabChip,
                      {
                        backgroundColor: active ? theme.brand.primary : theme.surface,
                        borderColor: active ? theme.brand.primary : theme.border,
                      },
                    ]}
                  >
                    <Text style={[typography.caption, { color: active ? '#FFFFFF' : theme.textSecondary }]}>
                      {label}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>

            {tab === 'timeline' ? (
              <GlassCard>
                {(timeline ?? []).length === 0 ? (
                  <Text style={[typography.body, { color: theme.textMuted }]}>
                    No chronological activity recorded yet.
                  </Text>
                ) : (
                  (timeline ?? []).map((entry) => (
                    <View key={entry.id} style={[styles.row, { borderColor: theme.borderSubtle }]}>
                      <Text style={[typography.micro, { color: theme.brand.accent }]}>
                        {entry.category.toUpperCase()}
                      </Text>
                      <Text style={[typography.h3, { color: theme.textPrimary, marginTop: 2 }]}>
                        {entry.title}
                      </Text>
                      {entry.description ? (
                        <Text style={[typography.caption, { color: theme.textSecondary, marginTop: 2 }]}>
                          {entry.description}
                        </Text>
                      ) : null}
                      <Text style={[typography.micro, { color: theme.textMuted, marginTop: 4 }]}>
                        {entry.actorName ?? 'System'} • {new Date(entry.occurredAtUtc).toLocaleString()}
                      </Text>
                    </View>
                  ))
                )}
              </GlassCard>
            ) : null}

            {tab === 'contacts' ? (
              <GlassCard>
                {client.contacts.map((c) => (
                  <View key={c.id} style={[styles.row, { borderColor: theme.borderSubtle }]}>
                    <Text style={[typography.h3, { color: theme.textPrimary }]}>
                      {c.fullName} {c.isPrimary ? '• Primary' : ''}
                    </Text>
                    <Text style={[typography.caption, { color: theme.textSecondary }]}>
                      {c.designation ? `${c.designation} • ` : ''}
                      {c.phoneNumber}
                      {c.email ? ` • ${c.email}` : ''}
                    </Text>
                  </View>
                ))}
              </GlassCard>
            ) : null}

            {tab === 'services' ? (
              <GlassCard>
                {client.purchasedServices.length === 0 ? (
                  <Text style={[typography.body, { color: theme.textMuted }]}>
                    No active services attached yet.
                  </Text>
                ) : (
                  client.purchasedServices.map((s) => (
                    <View key={s.id} style={[styles.row, { borderColor: theme.borderSubtle }]}>
                      <Text style={[typography.h3, { color: theme.textPrimary }]}>{s.serviceName}</Text>
                      <Text style={[typography.caption, { color: theme.textSecondary }]}>
                        {s.status} • ₹{Math.round(s.agreedPrice).toLocaleString('en-IN')} ({s.billingFrequency})
                      </Text>
                    </View>
                  ))
                )}
              </GlassCard>
            ) : null}

            {tab === 'financials' ? (
              <GlassCard>
                {client.quotations.length === 0 && client.invoices.length === 0 ? (
                  <Text style={[typography.body, { color: theme.textMuted }]}>
                    No quotations or invoices generated for this client yet.
                  </Text>
                ) : (
                  <>
                    {client.quotations.map((q) => (
                      <View key={q.id} style={[styles.row, { borderColor: theme.borderSubtle }]}>
                        <Text style={[typography.h3, { color: theme.textPrimary }]}>
                          Quotation {q.quotationNumber}
                        </Text>
                        <Text style={[typography.caption, { color: theme.textSecondary }]}>
                          {q.status} • ₹{Math.round(q.grandTotal).toLocaleString('en-IN')}
                        </Text>
                      </View>
                    ))}
                    {client.invoices.map((inv) => (
                      <View key={inv.id} style={[styles.row, { borderColor: theme.borderSubtle }]}>
                        <Text style={[typography.h3, { color: theme.textPrimary }]}>
                          Invoice {inv.invoiceNumber}
                        </Text>
                        <Text style={[typography.caption, { color: theme.textSecondary }]}>
                          {inv.status} • Total ₹{Math.round(inv.totalAmount).toLocaleString('en-IN')} • Due ₹
                          {Math.round(inv.balanceDue).toLocaleString('en-IN')}
                        </Text>
                      </View>
                    ))}
                  </>
                )}
              </GlassCard>
            ) : null}

            {tab === 'meetings' ? (
              <GlassCard>
                {client.meetings.length === 0 ? (
                  <Text style={[typography.body, { color: theme.textMuted }]}>
                    No meetings recorded for this client yet.
                  </Text>
                ) : (
                  client.meetings.map((m) => (
                    <View key={m.id} style={[styles.row, { borderColor: theme.borderSubtle }]}>
                      <Text style={[typography.h3, { color: theme.textPrimary }]}>{m.title}</Text>
                      <Text style={[typography.caption, { color: theme.textSecondary }]}>
                        {m.meetingDate} • {m.startTime}–{m.endTime} • {m.status}
                      </Text>
                    </View>
                  ))
                )}
              </GlassCard>
            ) : null}
          </>
        )}
      </ScrollView>

      {/* Add Note Modal */}
      <Modal visible={noteModal} transparent animationType="fade" onRequestClose={() => setNoteModal(false)}>
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalCard, { backgroundColor: theme.surfaceElevated, borderColor: theme.border }]}>
            <View style={styles.modalHeader}>
              <Text style={[typography.h2, { color: theme.textPrimary }]}>Add Client Note</Text>
              <Pressable onPress={() => setNoteModal(false)}>
                <X size={20} color={theme.textMuted} />
              </Pressable>
            </View>
            <TextInput
              value={noteTitle}
              onChangeText={setNoteTitle}
              placeholder="Title (e.g. Monthly Strategy Sync)"
              placeholderTextColor={theme.textMuted}
              style={[styles.input, typography.body, { color: theme.textPrimary, borderColor: theme.border, backgroundColor: theme.surface }]}
            />
            <TextInput
              value={noteBody}
              onChangeText={setNoteBody}
              placeholder="Write internal note..."
              placeholderTextColor={theme.textMuted}
              multiline
              style={[styles.input, { minHeight: 84, textAlignVertical: 'top' }, typography.body, { color: theme.textPrimary, borderColor: theme.border, backgroundColor: theme.surface }]}
            />
            <PrimaryButton title="Save Note" onPress={handleSaveNote} loading={busy} />
          </View>
        </View>
      </Modal>

      {/* Add Contact Modal */}
      <Modal visible={contactModal} transparent animationType="fade" onRequestClose={() => setContactModal(false)}>
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalCard, { backgroundColor: theme.surfaceElevated, borderColor: theme.border }]}>
            <View style={styles.modalHeader}>
              <Text style={[typography.h2, { color: theme.textPrimary }]}>Add Contact</Text>
              <Pressable onPress={() => setContactModal(false)}>
                <X size={20} color={theme.textMuted} />
              </Pressable>
            </View>
            <TextInput
              value={cName}
              onChangeText={setCName}
              placeholder="Full Name *"
              placeholderTextColor={theme.textMuted}
              style={[styles.input, typography.body, { color: theme.textPrimary, borderColor: theme.border, backgroundColor: theme.surface }]}
            />
            <TextInput
              value={cRole}
              onChangeText={setCRole}
              placeholder="Designation (e.g. Marketing Head)"
              placeholderTextColor={theme.textMuted}
              style={[styles.input, typography.body, { color: theme.textPrimary, borderColor: theme.border, backgroundColor: theme.surface }]}
            />
            <TextInput
              value={cPhone}
              onChangeText={setCPhone}
              placeholder="Phone Number *"
              placeholderTextColor={theme.textMuted}
              keyboardType="phone-pad"
              style={[styles.input, typography.body, { color: theme.textPrimary, borderColor: theme.border, backgroundColor: theme.surface }]}
            />
            <TextInput
              value={cEmail}
              onChangeText={setCEmail}
              placeholder="Email"
              placeholderTextColor={theme.textMuted}
              autoCapitalize="none"
              style={[styles.input, typography.body, { color: theme.textPrimary, borderColor: theme.border, backgroundColor: theme.surface }]}
            />
            <PrimaryButton title="Save Contact" onPress={handleAddContact} loading={busy} />
          </View>
        </View>
      </Modal>

      {/* Edit Client Modal */}
      <Modal visible={editModal} transparent animationType="slide" onRequestClose={() => setEditModal(false)}>
        <KeyboardAvoidingView
          style={styles.modalBackdrop}
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        >
          <View style={[styles.modalCard, { backgroundColor: theme.surfaceElevated, borderColor: theme.border, maxHeight: '88%' }]}>
            <View style={styles.modalHeader}>
              <Text style={[typography.h2, { color: theme.textPrimary }]}>Edit Client</Text>
              <Pressable onPress={() => setEditModal(false)}>
                <X size={20} color={theme.textMuted} />
              </Pressable>
            </View>
            <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
              <TextInput
                value={eBusiness}
                onChangeText={setEBusiness}
                placeholder="Business Name *"
                placeholderTextColor={theme.textMuted}
                style={[styles.input, typography.body, { color: theme.textPrimary, borderColor: theme.border, backgroundColor: theme.surface }]}
              />
              <TextInput
                value={eContact}
                onChangeText={setEContact}
                placeholder="Primary Contact *"
                placeholderTextColor={theme.textMuted}
                style={[styles.input, typography.body, { color: theme.textPrimary, borderColor: theme.border, backgroundColor: theme.surface }]}
              />
              <TextInput
                value={eMobile}
                onChangeText={setEMobile}
                placeholder="Mobile Number *"
                placeholderTextColor={theme.textMuted}
                keyboardType="phone-pad"
                style={[styles.input, typography.body, { color: theme.textPrimary, borderColor: theme.border, backgroundColor: theme.surface }]}
              />
              <TextInput
                value={eWhatsapp}
                onChangeText={setEWhatsapp}
                placeholder="WhatsApp Number"
                placeholderTextColor={theme.textMuted}
                keyboardType="phone-pad"
                style={[styles.input, typography.body, { color: theme.textPrimary, borderColor: theme.border, backgroundColor: theme.surface }]}
              />
              <TextInput
                value={eEmail}
                onChangeText={setEEmail}
                placeholder="Email"
                placeholderTextColor={theme.textMuted}
                keyboardType="email-address"
                autoCapitalize="none"
                style={[styles.input, typography.body, { color: theme.textPrimary, borderColor: theme.border, backgroundColor: theme.surface }]}
              />
              <TextInput
                value={eGst}
                onChangeText={setEGst}
                placeholder="GST Number"
                placeholderTextColor={theme.textMuted}
                autoCapitalize="characters"
                style={[styles.input, typography.body, { color: theme.textPrimary, borderColor: theme.border, backgroundColor: theme.surface }]}
              />
              <TextInput
                value={eIndustry}
                onChangeText={setEIndustry}
                placeholder="Industry"
                placeholderTextColor={theme.textMuted}
                style={[styles.input, typography.body, { color: theme.textPrimary, borderColor: theme.border, backgroundColor: theme.surface }]}
              />
              <TextInput
                value={eWebsite}
                onChangeText={setEWebsite}
                placeholder="Website"
                placeholderTextColor={theme.textMuted}
                autoCapitalize="none"
                style={[styles.input, typography.body, { color: theme.textPrimary, borderColor: theme.border, backgroundColor: theme.surface }]}
              />
              <TextInput
                value={eAddress}
                onChangeText={setEAddress}
                placeholder="Business Address"
                placeholderTextColor={theme.textMuted}
                multiline
                style={[styles.input, typography.body, { color: theme.textPrimary, borderColor: theme.border, backgroundColor: theme.surface }]}
              />
              <TextInput
                value={eNotes}
                onChangeText={setENotes}
                placeholder="Notes"
                placeholderTextColor={theme.textMuted}
                multiline
                style={[styles.input, typography.body, { color: theme.textPrimary, borderColor: theme.border, backgroundColor: theme.surface }]}
              />
              <View style={{ flexDirection: 'row', gap: 8, marginBottom: spacing.md }}>
                {(['Active', 'OnHold', 'Inactive'] as const).map((st) => {
                  const active = eStatus === st;
                  return (
                    <Pressable
                      key={st}
                      onPress={() => setEStatus(st)}
                      style={[
                        styles.tabChip,
                        {
                          backgroundColor: active ? theme.brand.primary : theme.surface,
                          borderColor: active ? theme.brand.primary : theme.border,
                        },
                      ]}
                    >
                      <Text style={[typography.caption, { color: active ? '#FFFFFF' : theme.textSecondary }]}>{st}</Text>
                    </Pressable>
                  );
                })}
              </View>
              <PrimaryButton
                title="Save Changes"
                loading={busy}
                onPress={async () => {
                  if (!eBusiness.trim() || !eContact.trim() || eMobile.trim().length < 7) {
                    setFeedback({ variant: 'error', msg: 'Business name, contact person, and valid mobile (7+ digits) are required.' });
                    return;
                  }
                  setBusy(true);
                  try {
                    await crmApi.updateClient(clientId, {
                      businessName: eBusiness.trim(),
                      contactPerson: eContact.trim(),
                      mobileNumber: eMobile.trim(),
                      whatsAppNumber: eWhatsapp.trim() || null,
                      email: eEmail.trim() || null,
                      website: eWebsite.trim() || null,
                      businessAddress: eAddress.trim() || null,
                      gstNumber: eGst.trim() || null,
                      industry: eIndustry.trim() || null,
                      assignedAccountManagerId: client?.assignedAccountManagerId ?? null,
                      status: eStatus,
                      notes: eNotes.trim() || null,
                    });
                    setEditModal(false);
                    await queryClient.invalidateQueries({ queryKey: ['clients'] });
                    setFeedback({ variant: 'success', msg: 'Client details updated.' });
                  } catch (err) {
                    setFeedback({ variant: 'error', msg: err instanceof ApiClientError ? err.message : 'Unable to update client.' });
                  } finally {
                    setBusy(false);
                  }
                }}
              />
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
  tabRow: { gap: spacing.sm, paddingBottom: spacing.md },
  tabChip: { paddingHorizontal: spacing.md, paddingVertical: 7, borderRadius: radii.full, borderWidth: 1 },
  row: { paddingVertical: spacing.sm + 2, borderBottomWidth: 1 },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(6, 8, 18, 0.72)',
    justifyContent: 'center',
    paddingHorizontal: spacing.lg,
  },
  modalCard: { borderRadius: radii.xl, borderWidth: 1, padding: spacing.xl },
  modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: spacing.md },
  input: { borderWidth: 1, borderRadius: radii.md, paddingHorizontal: spacing.md, paddingVertical: spacing.sm + 2, marginBottom: spacing.md },
});
