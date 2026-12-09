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
  CheckCircle,
  CurrencyInr,
  Eye,
  FilePdf,
  PencilSimple,
  Prohibit,
  Trash,
  X,
} from 'phosphor-react-native';
import { useAppTheme } from '../../src/theme/ThemeProvider';
import { radii, spacing, typography } from '../../src/theme/tokens';
import { useAuthStore } from '../../src/store/authStore';
import { PERMISSIONS } from '../../src/types/api';
import { PaymentMethodType } from '../../src/types/commercial';
import { commercialApi } from '../../src/api/commercialApi';
import { ApiClientError } from '../../src/api/client';
import { downloadAndSharePdf } from '../../src/utils/pdfDownloader';
import { GlassCard } from '../../src/components/ui/GlassCard';
import { PrimaryButton } from '../../src/components/ui/PrimaryButton';
import { SkeletonBox } from '../../src/components/ui/SkeletonBox';
import { StatusFeedbackBanner } from '../../src/components/ui/StatusFeedbackBanner';
import { DocumentDesignPreviewModal } from '../../src/components/commercial/DocumentDesignPreviewModal';

const PAYMENT_METHODS: PaymentMethodType[] = ['Upi', 'BankTransfer', 'Card', 'Cash', 'Cheque'];

export default function InvoiceDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const invoiceId = typeof id === 'string' ? id : '';
  const { theme } = useAppTheme();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const queryClient = useQueryClient();
  const hasPermission = useAuthStore((s) => s.hasPermission);
  const isAdmin = useAuthStore((s) => s.isAdmin());

  const canIssue = hasPermission(PERMISSIONS.INVOICES_ISSUE);
  const canPay = hasPermission(PERMISSIONS.PAYMENTS_RECORD);
  const canCancel = hasPermission(PERMISSIONS.INVOICES_CANCEL);

  const [payModal, setPayModal] = useState(false);
  const [payAmount, setPayAmount] = useState('');
  const [payMethod, setPayMethod] = useState<PaymentMethodType>('Upi');
  const [payTxn, setPayTxn] = useState('');
  const [cancelModal, setCancelModal] = useState(false);
  const [cancelReason, setCancelReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [feedback, setFeedback] = useState<{ variant: 'success' | 'error'; msg: string } | null>(null);

  const { data: inv, isLoading, isFetching, error, refetch } = useQuery({
    queryKey: ['invoices', 'detail', invoiceId],
    queryFn: () => commercialApi.getInvoice(invoiceId),
    enabled: Boolean(invoiceId),
  });

  const handleIssue = async () => {
    setBusy(true);
    setFeedback(null);
    try {
      await commercialApi.issueInvoice(invoiceId);
      await queryClient.invalidateQueries({ queryKey: ['invoices'] });
      await queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      setFeedback({ variant: 'success', msg: 'Invoice issued and locked.' });
    } catch (err) {
      setFeedback({ variant: 'error', msg: err instanceof ApiClientError ? err.message : 'Issue failed.' });
    } finally {
      setBusy(false);
    }
  };

  const handleRecordPayment = async () => {
    const amt = Number(payAmount);
    if (Number.isNaN(amt) || amt <= 0) return;
    setBusy(true);
    setFeedback(null);
    try {
      await commercialApi.recordInvoicePayment(invoiceId, {
        amount: amt,
        paymentMethod: payMethod,
        transactionId: payTxn.trim() || undefined,
      });
      setPayModal(false);
      setPayAmount('');
      setPayTxn('');
      await queryClient.invalidateQueries({ queryKey: ['invoices'] });
      await queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      setFeedback({ variant: 'success', msg: 'Payment recorded successfully.' });
    } catch (err) {
      setFeedback({ variant: 'error', msg: err instanceof ApiClientError ? err.message : 'Payment failed.' });
    } finally {
      setBusy(false);
    }
  };

  const handleCancelOrSupersede = async (supersede: boolean) => {
    if (!cancelReason.trim()) return;
    setBusy(true);
    try {
      if (supersede) {
        const replacement = await commercialApi.supersedeInvoice(invoiceId, cancelReason.trim());
        setCancelModal(false);
        await queryClient.invalidateQueries({ queryKey: ['invoices'] });
        router.replace(`/invoices/${replacement.id}`);
      } else {
        await commercialApi.cancelInvoice(invoiceId, cancelReason.trim());
        setCancelModal(false);
        await queryClient.invalidateQueries({ queryKey: ['invoices'] });
        setFeedback({ variant: 'success', msg: 'Invoice cancelled with audit log.' });
      }
    } catch (err) {
      setFeedback({ variant: 'error', msg: err instanceof ApiClientError ? err.message : 'Action failed.' });
    } finally {
      setBusy(false);
    }
  };

  const handlePdf = async () => {
    if (!inv) return;
    setBusy(true);
    try {
      await downloadAndSharePdf(
        `/invoices/${inv.id}/pdf`,
        `${inv.invoiceNumber}.pdf`,
        `Share ${inv.invoiceNumber}`
      );
    } catch (err) {
      setFeedback({ variant: 'error', msg: err instanceof Error ? err.message : 'PDF download failed.' });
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
            {inv?.invoiceNumber ?? 'Invoice'}
          </Text>
          {isAdmin && inv && inv.status !== 'Cancelled' ? (
            <Pressable
              onPress={() => router.push({ pathname: '/invoices/create', params: { invoiceId: inv.id } })}
              style={[styles.iconBtn, { backgroundColor: theme.surface, borderColor: theme.border }]}
            >
              <PencilSimple size={18} color={theme.textPrimary} />
            </Pressable>
          ) : null}
          {isAdmin && inv ? (
            <Pressable
              onPress={() => {
                Alert.alert('Delete Invoice', `Delete ${inv.invoiceNumber}? This cannot be undone.`, [
                  { text: 'Cancel', style: 'cancel' },
                  {
                    text: 'Delete',
                    style: 'destructive',
                    onPress: async () => {
                      await commercialApi.deleteInvoice(inv.id);
                      await queryClient.invalidateQueries({ queryKey: ['invoices'] });
                      await queryClient.invalidateQueries({ queryKey: ['dashboard'] });
                      router.back();
                    },
                  },
                ]);
              }}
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
          <StatusFeedbackBanner variant="error" message={(error as Error).message || 'Unable to load invoice.'} />
        ) : isLoading || !inv ? (
          <SkeletonBox height={260} />
        ) : (
          <>
            <GlassCard style={{ marginBottom: spacing.md }}>
              <Text style={[typography.micro, { color: theme.brand.accent }]}>
                {inv.status.toUpperCase()} • DATE {inv.invoiceDate} • DUE {inv.dueDate}
              </Text>
              <Text style={[typography.h2, { color: theme.textPrimary, marginTop: 4 }]}>
                {inv.clientNameSnapshot}
              </Text>
              {inv.clientGstSnapshot ? (
                <Text style={[typography.caption, { color: theme.textMuted }]}>
                  GSTIN: {inv.clientGstSnapshot}
                </Text>
              ) : null}

              <View style={[styles.balanceBox, { backgroundColor: theme.surfaceMuted }]}>
                <View>
                  <Text style={[typography.micro, { color: theme.textMuted }]}>TOTAL</Text>
                  <Text style={[typography.h3, { color: theme.textPrimary }]}>
                    ₹{Math.round(inv.totalAmount).toLocaleString('en-IN')}
                  </Text>
                </View>
                <View>
                  <Text style={[typography.micro, { color: theme.textMuted }]}>PAID</Text>
                  <Text style={[typography.h3, { color: theme.success }]}>
                    ₹{Math.round(inv.amountPaid).toLocaleString('en-IN')}
                  </Text>
                </View>
                <View style={{ alignItems: 'flex-end' }}>
                  <Text style={[typography.micro, { color: theme.textMuted }]}>BALANCE DUE</Text>
                  <Text style={[typography.h3, { color: inv.balanceDue > 0 ? theme.warning : theme.success }]}>
                    ₹{Math.round(inv.balanceDue).toLocaleString('en-IN')}
                  </Text>
                </View>
              </View>

              <View style={{ gap: spacing.sm, marginTop: spacing.md }}>
                <View style={{ flexDirection: 'row', gap: spacing.sm }}>
                  <PrimaryButton
                    title="View / Design"
                    variant="outline"
                    onPress={() => setPreviewOpen(true)}
                    leftIcon={<Eye size={18} color={theme.brand.accent} weight="bold" />}
                    style={{ flex: 1 }}
                  />
                  <PrimaryButton
                    title="Download PDF"
                    onPress={handlePdf}
                    loading={busy}
                    leftIcon={<FilePdf size={18} color="#FFFFFF" weight="bold" />}
                    style={{ flex: 1 }}
                  />
                </View>
                {canIssue && inv.status === 'Draft' ? (
                  <PrimaryButton
                    title="Issue Invoice (Lock & Send)"
                    variant="outline"
                    onPress={handleIssue}
                    loading={busy}
                    leftIcon={<CheckCircle size={18} color={theme.success} />}
                  />
                ) : null}
                {canPay &&
                inv.status !== 'Draft' &&
                inv.status !== 'Cancelled' &&
                inv.balanceDue > 0 ? (
                  <PrimaryButton
                    title="Record Payment"
                    variant="outline"
                    onPress={() => {
                      setPayAmount(String(inv.balanceDue));
                      setPayModal(true);
                    }}
                    leftIcon={<CurrencyInr size={18} color={theme.brand.accent} />}
                  />
                ) : null}
                {canCancel &&
                inv.status !== 'Cancelled' &&
                inv.amountPaid === 0 ? (
                  <PrimaryButton
                    title="Cancel / Create Correction"
                    variant="ghost"
                    onPress={() => setCancelModal(true)}
                    leftIcon={<Prohibit size={17} color={theme.danger} />}
                  />
                ) : null}
              </View>
            </GlassCard>

            <GlassCard style={{ marginBottom: spacing.md }}>
              <Text style={[typography.h3, { color: theme.textPrimary, marginBottom: spacing.sm }]}>
                Line Items & GST
              </Text>
              {inv.items.map((item) => (
                <View key={item.id} style={[styles.row, { borderColor: theme.borderSubtle }]}>
                  <View style={styles.rowBetween}>
                    <Text style={[typography.bodyMedium, { color: theme.textPrimary, flex: 1 }]}>
                      {item.itemName}
                    </Text>
                    <Text style={[typography.h3, { color: theme.textPrimary }]}>
                      ₹{Math.round(item.lineTotal).toLocaleString('en-IN')}
                    </Text>
                  </View>
                  <Text style={[typography.caption, { color: theme.textMuted }]}>
                    Taxable ₹{Math.round(item.taxableAmount).toLocaleString('en-IN')} •{' '}
                    {inv.isInterState
                      ? `IGST ₹${Math.round(item.igstAmount).toLocaleString('en-IN')}`
                      : `CGST ₹${Math.round(item.cgstAmount).toLocaleString('en-IN')} + SGST ₹${Math.round(
                          item.sgstAmount
                        ).toLocaleString('en-IN')}`}
                  </Text>
                </View>
              ))}
            </GlassCard>

            <GlassCard>
              <Text style={[typography.h3, { color: theme.textPrimary, marginBottom: spacing.sm }]}>
                Payment History ({inv.payments.length})
              </Text>
              {inv.payments.length === 0 ? (
                <Text style={[typography.body, { color: theme.textMuted }]}>
                  No payments recorded yet.
                </Text>
              ) : (
                inv.payments.map((p) => (
                  <View key={p.id} style={[styles.row, { borderColor: theme.borderSubtle }]}>
                    <View style={styles.rowBetween}>
                      <Text style={[typography.bodyMedium, { color: theme.textPrimary }]}>
                        {p.paymentReference} • {p.paymentMethod}
                      </Text>
                      <Text style={[typography.h3, { color: theme.success }]}>
                        ₹{Math.round(p.amount).toLocaleString('en-IN')}
                      </Text>
                    </View>
                    <Text style={[typography.caption, { color: theme.textMuted }]}>
                      {new Date(p.paymentDateUtc).toLocaleDateString()} • By {p.recordedByEmployeeName}
                      {p.transactionId ? ` • Ref: ${p.transactionId}` : ''}
                    </Text>
                  </View>
                ))
              )}
            </GlassCard>
          </>
        )}
      </ScrollView>

      {/* Record Payment Modal */}
      <Modal visible={payModal} transparent animationType="fade" onRequestClose={() => setPayModal(false)}>
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalCard, { backgroundColor: theme.surfaceElevated, borderColor: theme.border }]}>
            <View style={styles.rowBetween}>
              <Text style={[typography.h2, { color: theme.textPrimary }]}>Record Payment</Text>
              <Pressable onPress={() => setPayModal(false)}>
                <X size={20} color={theme.textMuted} />
              </Pressable>
            </View>
            <TextInput
              value={payAmount}
              onChangeText={setPayAmount}
              placeholder="Amount (₹)"
              placeholderTextColor={theme.textMuted}
              keyboardType="numeric"
              style={[styles.input, typography.body, { color: theme.textPrimary, borderColor: theme.border, marginTop: spacing.md }]}
            />
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: spacing.xs, marginBottom: spacing.md }}>
              {PAYMENT_METHODS.map((pm) => {
                const active = payMethod === pm;
                return (
                  <Pressable
                    key={pm}
                    onPress={() => setPayMethod(pm)}
                    style={[
                      styles.chip,
                      {
                        backgroundColor: active ? theme.brand.primary : theme.surface,
                        borderColor: active ? theme.brand.primary : theme.border,
                      },
                    ]}
                  >
                    <Text style={[typography.caption, { color: active ? '#FFFFFF' : theme.textSecondary }]}>{pm}</Text>
                  </Pressable>
                );
              })}
            </ScrollView>
            <TextInput
              value={payTxn}
              onChangeText={setPayTxn}
              placeholder="Transaction ID / UTR (optional)"
              placeholderTextColor={theme.textMuted}
              style={[styles.input, typography.body, { color: theme.textPrimary, borderColor: theme.border }]}
            />
            <PrimaryButton title="Save Payment" onPress={handleRecordPayment} loading={busy} />
          </View>
        </View>
      </Modal>

      {/* Cancel / Supersede Modal */}
      <Modal visible={cancelModal} transparent animationType="fade" onRequestClose={() => setCancelModal(false)}>
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalCard, { backgroundColor: theme.surfaceElevated, borderColor: theme.border }]}>
            <View style={styles.rowBetween}>
              <Text style={[typography.h2, { color: theme.textPrimary }]}>Cancel or Supersede</Text>
              <Pressable onPress={() => setCancelModal(false)}>
                <X size={20} color={theme.textMuted} />
              </Pressable>
            </View>
            <Text style={[typography.caption, { color: theme.textSecondary, marginTop: 4, marginBottom: spacing.md }]}>
              Issued invoices remain in audit history. Provide a mandatory reason.
            </Text>
            <TextInput
              value={cancelReason}
              onChangeText={setCancelReason}
              placeholder="Reason for cancellation or correction *"
              placeholderTextColor={theme.textMuted}
              style={[styles.input, typography.body, { color: theme.textPrimary, borderColor: theme.border }]}
            />
            <View style={{ gap: spacing.sm }}>
              <PrimaryButton
                title="Cancel & Create Correction Draft"
                onPress={() => {
                  void handleCancelOrSupersede(true);
                }}
                loading={busy}
              />
              <PrimaryButton
                title="Cancel Invoice Only"
                variant="outline"
                onPress={() => {
                  void handleCancelOrSupersede(false);
                }}
                loading={busy}
              />
            </View>
          </View>
        </View>
      </Modal>

      {inv ? (
        <DocumentDesignPreviewModal
          visible={previewOpen}
          onClose={() => setPreviewOpen(false)}
          documentType="INVOICE"
          documentNumber={inv.invoiceNumber}
          documentDate={inv.invoiceDate}
          secondaryDateLabel="Due Date"
          secondaryDate={inv.dueDate}
          clientName={inv.clientNameSnapshot}
          clientSubtitle={inv.billingAddressSnapshot}
          clientGst={inv.clientGstSnapshot}
          items={inv.items.map((i) => ({
            title: i.itemName,
            description: i.description,
            amount: i.lineTotal,
          }))}
          totalAmount={inv.totalAmount}
          amountPaid={inv.amountPaid}
          balanceDue={inv.balanceDue}
          paymentTerms={inv.paymentInstructions}
          onExportPdf={handlePdf}
          exportBusy={busy}
        />
      ) : null}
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
  balanceBox: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    padding: spacing.md,
    borderRadius: radii.md,
    marginTop: spacing.md,
  },
  row: { paddingVertical: spacing.sm + 2, borderBottomWidth: 1 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  modalBackdrop: { flex: 1, backgroundColor: 'rgba(6, 8, 18, 0.72)', justifyContent: 'center', paddingHorizontal: spacing.lg },
  modalCard: { borderRadius: radii.xl, borderWidth: 1, padding: spacing.xl },
  input: { borderWidth: 1, borderRadius: radii.md, paddingHorizontal: spacing.md, paddingVertical: spacing.sm + 2, marginBottom: spacing.md },
  chip: { paddingHorizontal: spacing.md, paddingVertical: 6, borderRadius: radii.full, borderWidth: 1 },
});
