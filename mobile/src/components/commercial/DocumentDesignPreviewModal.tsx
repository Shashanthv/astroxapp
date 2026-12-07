import React, { useState } from 'react';
import {
  Image,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useQuery } from '@tanstack/react-query';
import { FilePdf, Palette, X } from 'phosphor-react-native';
import { useAppTheme } from '../../theme/ThemeProvider';
import { radii, spacing, typography } from '../../theme/tokens';
import { reportsApi } from '../../api/reportsApi';
import { PrimaryButton } from '../ui/PrimaryButton';

export interface PreviewLineItem {
  title: string;
  description?: string | null;
  amount: number;
}

export interface DocumentDesignPreviewProps {
  visible: boolean;
  onClose: () => void;
  documentType: 'INVOICE' | 'QUOTATION';
  documentNumber: string;
  documentDate: string;
  secondaryDateLabel: string;
  secondaryDate: string;
  clientName: string;
  clientSubtitle?: string | null;
  clientGst?: string | null;
  items: PreviewLineItem[];
  totalAmount: number;
  amountPaid: number;
  balanceDue: number;
  paymentTerms?: string | null;
  onExportPdf: () => void;
  exportBusy?: boolean;
}

const HEADER_SWATCHES = ['#0A0A0A', '#18181B', '#1E293B', '#FFFFFF'];
const ACCENT_SWATCHES = ['#C40000', '#DC2626', '#111111', '#4F46E5'];

function formatInr(val: number): string {
  return Math.round(val).toLocaleString('en-IN');
}

export function DocumentDesignPreviewModal({
  visible,
  onClose,
  documentType,
  documentNumber,
  documentDate,
  secondaryDateLabel,
  secondaryDate,
  clientName,
  clientSubtitle,
  clientGst,
  items,
  totalAmount,
  amountPaid,
  balanceDue,
  paymentTerms,
  onExportPdf,
  exportBusy = false,
}: DocumentDesignPreviewProps) {
  const { theme } = useAppTheme();
  const insets = useSafeAreaInsets();

  const [headerBg, setHeaderBg] = useState('#0A0A0A');
  const [accentColor, setAccentColor] = useState('#C40000');
  const [showPaymentDetails, setShowPaymentDetails] = useState(true);
  const [showSignature, setShowSignature] = useState(true);
  const [projectTitle, setProjectTitle] = useState('');
  const [designDrawerOpen, setDesignDrawerOpen] = useState(true);

  const { data: company } = useQuery({
    queryKey: ['settings', 'company'],
    queryFn: () => reportsApi.getCompanySettings(),
    enabled: visible,
  });

  const isLightHeader = headerBg.toUpperCase() === '#FFFFFF';
  const companyName = String(company?.companyName ?? 'ASTROX DIGITAL MARKETING').toUpperCase();
  const bankName = String(company?.bankName || 'State Bank of India');
  const accountName = String(
    company?.legalName && String(company.legalName) !== 'AstroX Digital Marketing'
      ? String(company.legalName).toUpperCase()
      : 'SHASHANTH V'
  );
  const accountNo = String(company?.bankAccountNumber || '43675740721');
  const ifsc = String(company?.ifscCode || 'SBIN0040584');
  const website = String(company?.website || 'astroxdigitalmarketing.in');
  const email = String(company?.email || 'astroxdigitalmarketing@gmail.com');
  const phone = String(company?.phone || '+91 94821 26321');
  const address = String(company?.address || 'Bengaluru');

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <View style={[styles.container, { backgroundColor: theme.background }]}>
        {/* Top Studio Toolbar */}
        <View
          style={[
            styles.toolbar,
            {
              paddingTop: Math.max(insets.top, spacing.sm) + 6,
              backgroundColor: theme.surface,
              borderBottomColor: theme.border,
            },
          ]}
        >
          <Pressable onPress={onClose} style={styles.toolIconBtn}>
            <X size={20} color={theme.textPrimary} />
          </Pressable>
          <View style={{ flex: 1 }}>
            <Text style={[typography.h3, { color: theme.textPrimary }]}>
              {documentType === 'INVOICE' ? 'Invoice' : 'Quotation'} View & Studio
            </Text>
            <Text style={[typography.caption, { color: theme.textMuted }]}>{documentNumber}</Text>
          </View>
          <Pressable
            onPress={() => setDesignDrawerOpen((prev) => !prev)}
            style={[
              styles.studioChip,
              {
                backgroundColor: designDrawerOpen ? theme.brand.primarySoft : theme.surfaceMuted,
                borderColor: designDrawerOpen ? theme.brand.primary : theme.border,
              },
            ]}
          >
            <Palette size={15} color={theme.brand.primary} />
            <Text style={[typography.caption, { color: theme.textPrimary }]}>Design</Text>
          </Pressable>
        </View>

        {/* Live Sheet Preview */}
        <ScrollView style={{ flex: 1 }} contentContainerStyle={styles.previewScroll}>
          <View style={styles.sheet}>
            {/* Top Banner */}
            <View style={[styles.sheetHeader, { backgroundColor: headerBg }]}>
              <Image
                source={
                  isLightHeader
                    ? require('../../../assets/logo-light.png')
                    : require('../../../assets/logo-dark.png')
                }
                style={styles.headerLogo}
                resizeMode="contain"
              />
              <View style={[styles.ribbonBox, { backgroundColor: accentColor }]}>
                <Text style={styles.ribbonText}>{documentType}</Text>
              </View>
            </View>

            {/* Party & Metadata */}
            <View style={styles.sheetBody}>
              <View style={styles.partyRow}>
                <View style={{ flex: 1.15 }}>
                  <Text style={styles.boldLabel}>
                    {documentType === 'INVOICE' ? 'BILLED TO:' : 'Quotation TO:'}
                  </Text>
                  <Text style={styles.clientTitle}>{clientName}</Text>
                  {clientSubtitle ? <Text style={styles.subText}>{clientSubtitle}</Text> : null}
                  {clientGst ? <Text style={styles.subText}>GSTIN: {clientGst}</Text> : null}
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.metaText}>
                    {documentType === 'INVOICE' ? 'Invoice No:' : 'Quotation No:'}{' '}
                    <Text style={{ fontWeight: '700' }}>{documentNumber}</Text>
                  </Text>
                  <Text style={styles.metaText}>Date: {documentDate}</Text>
                  <Text style={styles.metaText}>
                    {secondaryDateLabel}: {secondaryDate}
                  </Text>
                  {projectTitle.trim() ? (
                    <Text style={styles.metaText}>Project: {projectTitle.trim()}</Text>
                  ) : null}
                </View>
              </View>

              <View style={[styles.redRule, { backgroundColor: accentColor }]} />

              {/* Bordered Table */}
              <View style={styles.tableBox}>
                <View style={[styles.tableHeader, { backgroundColor: '#0A0A0A' }]}>
                  <Text style={styles.thText}>DESCRIPTION</Text>
                  <Text style={styles.thText}>AMOUNT (INR)</Text>
                </View>

                {items.map((item, idx) => (
                  <View key={idx} style={styles.tableRow}>
                    <View style={{ flex: 1, paddingRight: 8 }}>
                      <Text style={styles.itemTitle}>• {item.title}</Text>
                      {item.description ? (
                        <Text style={styles.itemDesc}>{item.description}</Text>
                      ) : null}
                    </View>
                    <Text style={styles.itemAmount}>{formatInr(item.amount)}</Text>
                  </View>
                ))}

                <View style={styles.summaryTableRow}>
                  <Text style={styles.sumLabel}>
                    {documentType === 'INVOICE' ? 'Total Project Amount' : 'Total Quoted Amount'}
                  </Text>
                  <Text style={styles.sumLabel}>{formatInr(totalAmount)}</Text>
                </View>

                <View style={styles.summaryTableRow}>
                  <Text style={styles.sumLabel}>
                    {documentType === 'INVOICE' ? 'Amount Already Paid' : 'Advance Received'}
                  </Text>
                  <Text style={styles.sumLabel}>{formatInr(amountPaid)}</Text>
                </View>

                <View style={[styles.tableFooterBar, { backgroundColor: '#0A0A0A' }]}>
                  <Text style={styles.finalBarText}>Remaining Amount Due</Text>
                  <Text style={styles.finalBarText}>{formatInr(balanceDue)}</Text>
                </View>
              </View>

              <View style={[styles.redRule, { backgroundColor: accentColor, marginTop: 10 }]} />

              {/* Lower Two-Column Summary / Terms & Payment Details */}
              <View style={styles.lowerGrid}>
                <View style={{ flex: 1, paddingRight: 8 }}>
                  <Text style={[styles.sectionRedHeading, { color: accentColor }]}>
                    {documentType === 'INVOICE' ? 'PAYMENT SUMMARY' : 'PAYMENT TERMS'}
                  </Text>
                  {documentType === 'INVOICE' ? (
                    <>
                      <Text style={styles.lowerLine}>Total Amount: {formatInr(totalAmount)}</Text>
                      <Text style={styles.lowerLine}>Amount Paid: {formatInr(amountPaid)}</Text>
                      <Text style={[styles.lowerLine, { fontWeight: '700' }]}>
                        Remaining Due: {balanceDue <= 0 ? 'PAID' : formatInr(balanceDue)}
                      </Text>
                    </>
                  ) : (
                    <Text style={styles.lowerLine}>
                      {paymentTerms?.trim() || ' '}
                    </Text>
                  )}
                </View>

                <View style={[styles.vertDivider, { backgroundColor: accentColor }]} />

                <View style={{ flex: 1.1, paddingLeft: 10 }}>
                  <Text style={[styles.sectionRedHeading, { color: accentColor }]}>
                    PAYMENT DETAILS
                  </Text>
                  {showPaymentDetails ? (
                    <>
                      <Text style={styles.lowerLine}>Bank Name: {bankName}</Text>
                      <Text style={styles.lowerLine}>Account Name: {accountName}</Text>
                      <Text style={styles.lowerLine}>Account No: {accountNo}</Text>
                      <Text style={styles.lowerLine}>IFSC: {ifsc}</Text>
                    </>
                  ) : (
                    <Text style={styles.subText}>Hidden</Text>
                  )}
                </View>
              </View>

              <View style={[styles.redRule, { backgroundColor: accentColor }]} />

              {/* Thank You & Signature */}
              <View style={styles.sigRow}>
                <View style={{ flex: 1.3, paddingRight: 10 }}>
                  <Text style={styles.boldLabel}>Thank you for your trust and business.</Text>
                  <Text style={styles.subText}>
                    We look forward to continuing our work together and delivering excellence.
                  </Text>
                </View>
                {showSignature ? (
                  <View style={{ flex: 1, alignItems: 'center', justifyContent: 'flex-end' }}>
                    <View style={styles.sigLine} />
                    <Text style={[styles.boldLabel, { fontSize: 9, textAlign: 'center' }]}>
                      {companyName}
                    </Text>
                    <Text style={[styles.subText, { fontSize: 8 }]}>Pushing Beyond The Stars</Text>
                  </View>
                ) : null}
              </View>
            </View>

            {/* Footer */}
            <View style={[styles.sheetFooter, { backgroundColor: '#0A0A0A' }]}>
              <Text style={styles.footerTxt}>{website}</Text>
              <Text style={styles.footerTxt}>{email}</Text>
              <Text style={styles.footerTxt}>{phone}</Text>
              <Text style={styles.footerTxt}>{address}</Text>
            </View>
          </View>
        </ScrollView>

        {/* Canva-Style Design Controls Drawer */}
        {designDrawerOpen ? (
          <View
            style={[
              styles.drawer,
              {
                backgroundColor: theme.surface,
                borderTopColor: theme.border,
                paddingBottom: Math.max(insets.bottom, spacing.md),
              },
            ]}
          >
            <View style={styles.drawerRow}>
              <View style={{ flex: 1 }}>
                <Text style={[typography.micro, { color: theme.textMuted }]}>HEADER</Text>
                <View style={styles.swatchRow}>
                  {HEADER_SWATCHES.map((hex) => (
                    <Pressable
                      key={hex}
                      onPress={() => setHeaderBg(hex)}
                      style={[
                        styles.swatchDot,
                        {
                          backgroundColor: hex,
                          borderColor: headerBg === hex ? theme.brand.accent : '#9CA3AF',
                          borderWidth: headerBg === hex ? 2.5 : 1,
                        },
                      ]}
                    />
                  ))}
                </View>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[typography.micro, { color: theme.textMuted }]}>RIBBON / ACCENT</Text>
                <View style={styles.swatchRow}>
                  {ACCENT_SWATCHES.map((hex) => (
                    <Pressable
                      key={hex}
                      onPress={() => setAccentColor(hex)}
                      style={[
                        styles.swatchDot,
                        {
                          backgroundColor: hex,
                          borderColor: accentColor === hex ? theme.textPrimary : '#9CA3AF',
                          borderWidth: accentColor === hex ? 2.5 : 1,
                        },
                      ]}
                    />
                  ))}
                </View>
              </View>
            </View>

            <TextInput
              value={projectTitle}
              onChangeText={setProjectTitle}
              placeholder="Optional Project label (e.g. Website Project)"
              placeholderTextColor={theme.textMuted}
              style={[
                styles.projInput,
                { color: theme.textPrimary, borderColor: theme.border, backgroundColor: theme.surfaceMuted },
              ]}
            />

            <View style={styles.toggleRow}>
              <View style={styles.toggleItem}>
                <Text style={[typography.caption, { color: theme.textSecondary }]}>Bank Details</Text>
                <Switch value={showPaymentDetails} onValueChange={setShowPaymentDetails} />
              </View>
              <View style={styles.toggleItem}>
                <Text style={[typography.caption, { color: theme.textSecondary }]}>Signature</Text>
                <Switch value={showSignature} onValueChange={setShowSignature} />
              </View>
            </View>

            <PrimaryButton
              title="Download / Share PDF"
              loading={exportBusy}
              onPress={onExportPdf}
              leftIcon={<FilePdf size={18} color="#FFFFFF" weight="bold" />}
            />
          </View>
        ) : (
          <View
            style={[
              styles.drawer,
              {
                backgroundColor: theme.surface,
                borderTopColor: theme.border,
                paddingBottom: Math.max(insets.bottom, spacing.md),
              },
            ]}
          >
            <PrimaryButton
              title="Download / Share PDF"
              loading={exportBusy}
              onPress={onExportPdf}
              leftIcon={<FilePdf size={18} color="#FFFFFF" weight="bold" />}
            />
          </View>
        )}
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  toolbar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingBottom: spacing.sm,
    borderBottomWidth: 1,
  },
  toolIconBtn: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center' },
  studioChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    height: 34,
    borderRadius: radii.full,
    borderWidth: 1,
  },
  previewScroll: { padding: spacing.md },
  sheet: {
    backgroundColor: '#FFFFFF',
    borderRadius: radii.md,
    overflow: 'hidden',
    elevation: 4,
    shadowColor: '#000',
    shadowOpacity: 0.15,
    shadowRadius: 8,
  },
  sheetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    height: 62,
    paddingLeft: 12,
  },
  headerLogo: { width: 145, height: 46 },
  ribbonBox: {
    height: '100%',
    paddingHorizontal: 18,
    justifyContent: 'center',
    alignItems: 'center',
  },
  ribbonText: { color: '#FFFFFF', fontSize: 16, fontWeight: '800', letterSpacing: 1 },
  sheetBody: { padding: 14 },
  partyRow: { flexDirection: 'row', gap: 10, marginBottom: 10 },
  boldLabel: { fontSize: 10, fontWeight: '700', color: '#111827' },
  clientTitle: { fontSize: 12, fontWeight: '700', color: '#0A0A0A', marginTop: 2 },
  subText: { fontSize: 9, color: '#4B5563', marginTop: 1 },
  metaText: { fontSize: 9, color: '#111827', marginBottom: 2 },
  redRule: { height: 1.5, marginVertical: 8 },
  tableBox: { borderWidth: 1, borderColor: '#9CA3AF' },
  tableHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  thText: { color: '#FFFFFF', fontSize: 9.5, fontWeight: '700' },
  tableRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderBottomWidth: 0.75,
    borderBottomColor: '#9CA3AF',
  },
  itemTitle: { fontSize: 10, fontWeight: '700', color: '#0A0A0A' },
  itemDesc: { fontSize: 8.5, color: '#1F2937', marginTop: 2, lineHeight: 13 },
  itemAmount: { fontSize: 10, fontWeight: '700', color: '#0A0A0A' },
  summaryTableRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderBottomWidth: 0.75,
    borderBottomColor: '#9CA3AF',
  },
  sumLabel: { fontSize: 9.5, fontWeight: '700', color: '#0A0A0A' },
  tableFooterBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  finalBarText: { color: '#FFFFFF', fontSize: 10, fontWeight: '700' },
  lowerGrid: { flexDirection: 'row', minHeight: 72, paddingVertical: 4 },
  sectionRedHeading: { fontSize: 9.5, fontWeight: '800', marginBottom: 4 },
  lowerLine: { fontSize: 8.5, color: '#111827', marginBottom: 2 },
  vertDivider: { width: 1.5 },
  sigRow: { flexDirection: 'row', alignItems: 'flex-end', marginTop: 4 },
  sigLine: { width: '90%', height: 1, backgroundColor: '#0A0A0A', marginBottom: 4 },
  sheetFooter: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    paddingHorizontal: 10,
    paddingVertical: 8,
    gap: 6,
  },
  footerTxt: { color: '#FFFFFF', fontSize: 7.5 },
  drawer: {
    paddingHorizontal: spacing.md,
    paddingTop: spacing.sm,
    borderTopWidth: 1,
    gap: spacing.xs,
  },
  drawerRow: { flexDirection: 'row', gap: spacing.md },
  swatchRow: { flexDirection: 'row', gap: 8, marginTop: 4 },
  swatchDot: { width: 24, height: 24, borderRadius: 12 },
  projInput: {
    borderWidth: 1,
    borderRadius: radii.md,
    paddingHorizontal: spacing.md,
    height: 38,
    fontSize: 13,
    marginTop: 4,
  },
  toggleRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  toggleItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
});
