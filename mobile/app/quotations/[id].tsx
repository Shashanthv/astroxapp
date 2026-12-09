import React, { useState } from 'react';
import {
  Alert,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft,
  ChatCircleText,
  Copy,
  Eye,
  FilePdf,
  Trash,
} from 'phosphor-react-native';
import { useAppTheme } from '../../src/theme/ThemeProvider';
import { radii, spacing, typography } from '../../src/theme/tokens';
import { useAuthStore } from '../../src/store/authStore';
import { PERMISSIONS } from '../../src/types/api';
import { QUOTATION_STATUSES, QuotationStatusType } from '../../src/types/commercial';
import { commercialApi } from '../../src/api/commercialApi';
import { ApiClientError } from '../../src/api/client';
import { downloadAndSharePdf } from '../../src/utils/pdfDownloader';
import { openWhatsAppChat } from '../../src/utils/linkingActions';
import { GlassCard } from '../../src/components/ui/GlassCard';
import { PrimaryButton } from '../../src/components/ui/PrimaryButton';
import { SkeletonBox } from '../../src/components/ui/SkeletonBox';
import { StatusFeedbackBanner } from '../../src/components/ui/StatusFeedbackBanner';
import { DocumentDesignPreviewModal } from '../../src/components/commercial/DocumentDesignPreviewModal';

export default function QuotationDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const quotationId = typeof id === 'string' ? id : '';
  const { theme } = useAppTheme();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const queryClient = useQueryClient();
  const hasPermission = useAuthStore((s) => s.hasPermission);
  const isAdmin = useAuthStore((s) => s.isAdmin());

  const canUpdate = hasPermission(PERMISSIONS.QUOTATIONS_UPDATE);
  const canCreate = hasPermission(PERMISSIONS.QUOTATIONS_CREATE);
  const canCreateInvoice = hasPermission(PERMISSIONS.INVOICES_CREATE);

  const [busy, setBusy] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [feedback, setFeedback] = useState<{ variant: 'success' | 'error'; msg: string } | null>(null);

  const { data: q, isLoading, isFetching, error, refetch } = useQuery({
    queryKey: ['quotations', 'detail', quotationId],
    queryFn: () => commercialApi.getQuotation(quotationId),
    enabled: Boolean(quotationId),
  });

  const handleStatus = async (status: QuotationStatusType) => {
    setBusy(true);
    setFeedback(null);
    try {
      await commercialApi.changeQuotationStatus(quotationId, status);
      await queryClient.invalidateQueries({ queryKey: ['quotations'] });
      await queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      setFeedback({ variant: 'success', msg: `Quotation marked ${status}.` });
    } catch (err) {
      setFeedback({ variant: 'error', msg: err instanceof ApiClientError ? err.message : 'Status update failed.' });
    } finally {
      setBusy(false);
    }
  };

  const handleDuplicate = async () => {
    setBusy(true);
    try {
      const copy = await commercialApi.duplicateQuotation(quotationId);
      await queryClient.invalidateQueries({ queryKey: ['quotations'] });
      router.replace(`/quotations/${copy.id}`);
    } catch (err) {
      setFeedback({ variant: 'error', msg: err instanceof ApiClientError ? err.message : 'Duplicate failed.' });
    } finally {
      setBusy(false);
    }
  };

  const handlePdf = async () => {
    if (!q) return;
    setBusy(true);
    setFeedback(null);
    try {
      await downloadAndSharePdf(
        `/quotations/${q.id}/pdf`,
        `${q.quotationNumber}.pdf`,
        `Share ${q.quotationNumber}`
      );
    } catch (err) {
      setFeedback({
        variant: 'error',
        msg: err instanceof Error ? err.message : 'Failed to generate/download PDF.',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = () => {
    Alert.alert('Delete Draft Quotation', 'Delete this draft quotation?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          await commercialApi.deleteQuotation(quotationId);
          await queryClient.invalidateQueries({ queryKey: ['quotations'] });
          router.back();
        },
      },
    ]);
  };

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: theme.background }}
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
          {q?.quotationNumber ?? 'Quotation'}
        </Text>
        {(isAdmin || (canUpdate && q?.status === 'Draft')) && q ? (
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
        <StatusFeedbackBanner variant="error" message={(error as Error).message || 'Unable to load quotation.'} />
      ) : isLoading || !q ? (
        <SkeletonBox height={260} />
      ) : (
        <>
          <GlassCard style={{ marginBottom: spacing.md }}>
            <Text style={[typography.micro, { color: theme.brand.accent }]}>
              {q.status.toUpperCase()} • DATE {q.quotationDate} • VALID UNTIL {q.expiryDate}
            </Text>
            <Text style={[typography.h2, { color: theme.textPrimary, marginTop: 4 }]}>
              {q.clientNameSnapshot}
            </Text>
            {q.clientAddressSnapshot ? (
              <Text style={[typography.caption, { color: theme.textSecondary, marginTop: 2 }]}>
                {q.clientAddressSnapshot}
              </Text>
            ) : null}
            {q.clientGstSnapshot ? (
              <Text style={[typography.caption, { color: theme.textMuted }]}>
                GSTIN: {q.clientGstSnapshot}
              </Text>
            ) : null}

            <View style={styles.actionRow}>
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

            {canCreateInvoice && q.clientId ? (
              <PrimaryButton
                title="Generate Draft GST Invoice"
                variant="outline"
                onPress={async () => {
                  setBusy(true);
                  try {
                    const inv = await commercialApi.createInvoiceFromQuotation(q.id);
                    await queryClient.invalidateQueries({ queryKey: ['invoices'] });
                    router.push(`/invoices/${inv.id}`);
                  } catch (err) {
                    setFeedback({
                      variant: 'error',
                      msg: err instanceof ApiClientError ? err.message : 'Unable to generate invoice.',
                    });
                  } finally {
                    setBusy(false);
                  }
                }}
                loading={busy}
                style={{ marginTop: spacing.sm }}
              />
            ) : null}

            <View style={{ flexDirection: 'row', gap: spacing.sm, marginTop: spacing.sm }}>
              {canCreate ? (
                <PrimaryButton
                  title="Duplicate"
                  variant="outline"
                  onPress={handleDuplicate}
                  loading={busy}
                  leftIcon={<Copy size={16} color={theme.brand.primary} />}
                  style={{ flex: 1 }}
                />
              ) : null}
              <PrimaryButton
                title="WhatsApp"
                variant="outline"
                onPress={() => {
                  void openWhatsAppChat(
                    '',
                    `Quotation ${q.quotationNumber} for ${q.clientNameSnapshot}: Total ₹${Math.round(q.grandTotal).toLocaleString('en-IN')} (Valid until ${q.expiryDate}).`
                  );
                }}
                leftIcon={<ChatCircleText size={16} color={theme.success} />}
                style={{ flex: 1 }}
              />
            </View>
          </GlassCard>

          {canUpdate ? (
            <GlassCard style={{ marginBottom: spacing.md }}>
              <Text style={[typography.h3, { color: theme.textPrimary, marginBottom: spacing.sm }]}>
                Update Status
              </Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
                {QUOTATION_STATUSES.map((st) => {
                  const active = q.status === st;
                  return (
                    <Pressable
                      key={st}
                      disabled={busy}
                      onPress={() => {
                        void handleStatus(st);
                      }}
                      style={[
                        styles.chip,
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
            </GlassCard>
          ) : null}

          <GlassCard style={{ marginBottom: spacing.md }}>
            <Text style={[typography.h3, { color: theme.textPrimary, marginBottom: spacing.sm }]}>
              Line Items ({q.items.length})
            </Text>
            {q.items.map((item) => (
              <View key={item.id} style={[styles.itemRow, { borderColor: theme.borderSubtle }]}>
                <View style={styles.rowBetween}>
                  <Text style={[typography.bodyMedium, { color: theme.textPrimary, flex: 1 }]}>
                    {item.itemName}
                  </Text>
                  <Text style={[typography.h3, { color: theme.textPrimary }]}>
                    ₹{Math.round(item.lineTotal).toLocaleString('en-IN')}
                  </Text>
                </View>
                <Text style={[typography.caption, { color: theme.textMuted }]}>
                  {item.quantity} × ₹{Math.round(item.unitPrice).toLocaleString('en-IN')} • Disc ₹
                  {Math.round(item.discountAmount).toLocaleString('en-IN')} • GST {item.gstPercentage}%
                </Text>
              </View>
            ))}

            <View style={{ gap: 4, marginTop: spacing.md }}>
              <View style={styles.rowBetween}>
                <Text style={[typography.body, { color: theme.textSecondary }]}>Subtotal</Text>
                <Text style={[typography.body, { color: theme.textPrimary }]}>
                  ₹{Math.round(q.subtotal).toLocaleString('en-IN')}
                </Text>
              </View>
              <View style={styles.rowBetween}>
                <Text style={[typography.body, { color: theme.textSecondary }]}>Discounts</Text>
                <Text style={[typography.body, { color: theme.warning }]}>
                  - ₹{Math.round(q.discountTotal).toLocaleString('en-IN')}
                </Text>
              </View>
              <View style={styles.rowBetween}>
                <Text style={[typography.body, { color: theme.textSecondary }]}>GST</Text>
                <Text style={[typography.body, { color: theme.textPrimary }]}>
                  ₹{Math.round(q.taxTotal).toLocaleString('en-IN')}
                </Text>
              </View>
              {q.customCharges > 0 ? (
                <View style={styles.rowBetween}>
                  <Text style={[typography.body, { color: theme.textSecondary }]}>Custom Charges</Text>
                  <Text style={[typography.body, { color: theme.textPrimary }]}>
                    ₹{Math.round(q.customCharges).toLocaleString('en-IN')}
                  </Text>
                </View>
              ) : null}
              <View style={[styles.rowBetween, { borderTopWidth: 1, borderTopColor: theme.border, paddingTop: 8, marginTop: 4 }]}>
                <Text style={[typography.h2, { color: theme.textPrimary }]}>Grand Total</Text>
                <Text style={[typography.h2, { color: theme.success }]}>
                  ₹{Math.round(q.grandTotal).toLocaleString('en-IN')}
                </Text>
              </View>
            </View>
          </GlassCard>
        </>
      )}

      {q ? (
        <DocumentDesignPreviewModal
          visible={previewOpen}
          onClose={() => setPreviewOpen(false)}
          documentType="QUOTATION"
          documentNumber={q.quotationNumber}
          documentDate={q.quotationDate}
          secondaryDateLabel="Valid Until"
          secondaryDate={q.expiryDate}
          clientName={q.clientNameSnapshot}
          clientSubtitle={q.clientAddressSnapshot}
          clientGst={q.clientGstSnapshot}
          items={q.items.map((i) => ({
            title: i.itemName,
            description: i.description,
            amount: i.lineTotal,
          }))}
          totalAmount={q.grandTotal}
          amountPaid={0}
          balanceDue={q.grandTotal}
          paymentTerms={q.paymentTerms}
          onExportPdf={handlePdf}
          exportBusy={busy}
        />
      ) : null}
    </ScrollView>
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
  actionRow: { flexDirection: 'row', marginTop: spacing.lg },
  chipRow: { gap: spacing.sm },
  chip: { paddingHorizontal: spacing.md, paddingVertical: 7, borderRadius: radii.full, borderWidth: 1 },
  itemRow: { paddingVertical: spacing.sm + 2, borderBottomWidth: 1 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
});
