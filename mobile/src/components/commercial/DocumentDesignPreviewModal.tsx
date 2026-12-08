import React, { useState } from 'react';
import {
  Image,
  KeyboardAvoidingView,
  Modal,
  Platform,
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
import { FilePdf, Lock, LockOpen, Palette, X } from 'phosphor-react-native';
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

type StudioTab = 'colors' | 'type' | 'layout' | 'fields';
type BlockKey = 'docTitle' | 'companyName' | 'projectLabel' | 'termsNote' | 'footerTagline';

const HEADER_SWATCHES = ['#0A0A0A', '#18181B', '#1E293B', '#FFFFFF'];
const ACCENT_SWATCHES = ['#C40000', '#DC2626', '#111111', '#4F46E5'];
const PAGE_BG_SWATCHES = ['#FFFFFF', '#FAFAFA', '#F4F4F5', '#FFFBEB'];
const LOGO_SIZES = [28, 38, 48, 58] as const;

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

  const [designDrawerOpen, setDesignDrawerOpen] = useState(true);
  const [studioTab, setStudioTab] = useState<StudioTab>('colors');

  // Colors
  const [headerBg, setHeaderBg] = useState('#0A0A0A');
  const [accentColor, setAccentColor] = useState('#C40000');
  const [pageBg, setPageBg] = useState('#FFFFFF');
  const [tableHeaderBg, setTableHeaderBg] = useState('#0A0A0A');
  const [footerBg, setFooterBg] = useState('#0A0A0A');

  // Logo, Typography & Lines
  const [logoSize, setLogoSize] = useState<number>(44);
  const [logoAlign, setLogoAlign] = useState<'flex-start' | 'center' | 'flex-end'>('flex-start');
  const [textScale, setTextScale] = useState<number>(1);
  const [lineThickness, setLineThickness] = useState<number>(1.5);
  const [showRibbon, setShowRibbon] = useState(true);
  const [showLines, setShowLines] = useState(true);

  // Layout & White Space
  const [keepWhiteSpace, setKeepWhiteSpace] = useState(true);
  const [stripedRows, setStripedRows] = useState(false);
  const [showClientGst, setShowClientGst] = useState(true);
  const [showPaymentDetails, setShowPaymentDetails] = useState(true);
  const [showSignature, setShowSignature] = useState(true);
  const [showFooter, setShowFooter] = useState(true);

  // Variable vs Static + Lock / Unlock per block
  const [blockMode, setBlockMode] = useState<Record<BlockKey, 'variable' | 'static'>>({
    docTitle: 'variable',
    companyName: 'variable',
    projectLabel: 'static',
    termsNote: 'variable',
    footerTagline: 'static',
  });
  const [locked, setLocked] = useState<Record<BlockKey, boolean>>({
    docTitle: false,
    companyName: true,
    projectLabel: false,
    termsNote: false,
    footerTagline: false,
  });
  const [staticValues, setStaticValues] = useState<Record<BlockKey, string>>({
    docTitle: documentType === 'INVOICE' ? 'TAX INVOICE' : 'PROJECT QUOTATION',
    companyName: 'ASTROX DIGITAL MARKETING',
    projectLabel: '',
    termsNote: 'Thank you for your trust and business.',
    footerTagline: 'Pushing Beyond The Stars',
  });

  const { data: company } = useQuery({
    queryKey: ['settings', 'company'],
    queryFn: () => reportsApi.getCompanySettings(),
    enabled: visible,
  });

  const isLightHeader = headerBg.toUpperCase() === '#FFFFFF';
  const isLightFooter = footerBg.toUpperCase() === '#FFFFFF' || footerBg.toUpperCase() === '#F4F4F5';
  const liveCompanyName = String(company?.companyName ?? 'ASTROX DIGITAL MARKETING').toUpperCase();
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

  const resolvedTitle = blockMode.docTitle === 'variable' ? documentType : staticValues.docTitle || documentType;
  const resolvedCompany = blockMode.companyName === 'variable' ? liveCompanyName : staticValues.companyName || liveCompanyName;
  const resolvedProject =
    blockMode.projectLabel === 'variable'
      ? `${documentType} • ${documentNumber}`
      : staticValues.projectLabel.trim();
  const resolvedTermsNote =
    blockMode.termsNote === 'variable'
      ? paymentTerms?.trim() || 'We look forward to continuing our work together and delivering excellence.'
      : staticValues.termsNote;
  const resolvedTagline =
    blockMode.footerTagline === 'variable'
      ? String(company?.website || 'astroxdigitalmarketing.in')
      : staticValues.footerTagline;

  const bodyPad = keepWhiteSpace ? 16 : 9;
  const rowPadV = keepWhiteSpace ? 9 : 5;
  const ruleMarginV = keepWhiteSpace ? 10 : 4;

  const toggleLock = (k: BlockKey) => setLocked((p) => ({ ...p, [k]: !p[k] }));
  const toggleMode = (k: BlockKey) => {
    if (locked[k]) return;
    setBlockMode((p) => ({ ...p, [k]: p[k] === 'variable' ? 'static' : 'variable' }));
  };

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView
        style={[styles.container, { backgroundColor: theme.background }]}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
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
              {documentType === 'INVOICE' ? 'Invoice' : 'Quotation'} Design Studio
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
            <Text style={[typography.caption, { color: theme.textPrimary }]}>
              {designDrawerOpen ? 'Hide Studio' : 'Design'}
            </Text>
          </Pressable>
        </View>

        {/* Live Sheet Preview */}
        <ScrollView style={{ flex: 1 }} contentContainerStyle={styles.previewScroll}>
          <View style={[styles.sheet, { backgroundColor: pageBg }]}>
            {/* Top Banner */}
            <View
              style={[
                styles.sheetHeader,
                {
                  backgroundColor: headerBg,
                  height: Math.max(54, logoSize + 20),
                  justifyContent: showRibbon ? 'space-between' : logoAlign,
                  paddingRight: showRibbon ? 0 : 12,
                },
              ]}
            >
              <View style={{ flex: showRibbon ? 1 : 0, alignItems: showRibbon ? logoAlign : 'center' }}>
                <Image
                  source={
                    isLightHeader
                      ? require('../../../assets/logo-light.png')
                      : require('../../../assets/logo-dark.png')
                  }
                  style={{ width: Math.round(logoSize * 3.1), height: logoSize }}
                  resizeMode="contain"
                />
              </View>
              {showRibbon ? (
                <View style={[styles.ribbonBox, { backgroundColor: accentColor }]}>
                  <Text style={[styles.ribbonText, { fontSize: Math.round(15 * textScale) }]}>
                    {resolvedTitle}
                  </Text>
                </View>
              ) : null}
            </View>

            {/* Party & Metadata */}
            <View style={{ padding: bodyPad }}>
              <View style={[styles.partyRow, { marginBottom: keepWhiteSpace ? 10 : 5 }]}>
                <View style={{ flex: 1.15 }}>
                  <Text style={[styles.boldLabel, { fontSize: 10 * textScale }]}>
                    {documentType === 'INVOICE' ? 'BILLED TO:' : 'Quotation TO:'}
                  </Text>
                  <Text style={[styles.clientTitle, { fontSize: 12 * textScale }]}>{clientName}</Text>
                  {clientSubtitle ? (
                    <Text style={[styles.subText, { fontSize: 9 * textScale }]}>{clientSubtitle}</Text>
                  ) : null}
                  {showClientGst && clientGst ? (
                    <Text style={[styles.subText, { fontSize: 9 * textScale }]}>GSTIN: {clientGst}</Text>
                  ) : null}
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.metaText, { fontSize: 9 * textScale }]}>
                    {documentType === 'INVOICE' ? 'Invoice No:' : 'Quotation No:'}{' '}
                    <Text style={{ fontWeight: '700' }}>{documentNumber}</Text>
                  </Text>
                  <Text style={[styles.metaText, { fontSize: 9 * textScale }]}>Date: {documentDate}</Text>
                  <Text style={[styles.metaText, { fontSize: 9 * textScale }]}>
                    {secondaryDateLabel}: {secondaryDate}
                  </Text>
                  {resolvedProject ? (
                    <Text style={[styles.metaText, { fontSize: 9 * textScale }]}>
                      Project: {resolvedProject}
                    </Text>
                  ) : null}
                </View>
              </View>

              {showLines ? (
                <View style={{ height: lineThickness, backgroundColor: accentColor, marginVertical: ruleMarginV }} />
              ) : null}

              {/* Bordered Table */}
              <View style={[styles.tableBox, { borderWidth: Math.max(0.75, lineThickness * 0.65) }]}>
                <View style={[styles.tableHeader, { backgroundColor: tableHeaderBg }]}>
                  <Text style={[styles.thText, { fontSize: 9.5 * textScale }]}>DESCRIPTION</Text>
                  <Text style={[styles.thText, { fontSize: 9.5 * textScale }]}>AMOUNT (INR)</Text>
                </View>

                {items.map((item, idx) => (
                  <View
                    key={idx}
                    style={[
                      styles.tableRow,
                      {
                        paddingVertical: rowPadV,
                        backgroundColor: stripedRows && idx % 2 === 1 ? 'rgba(0,0,0,0.03)' : 'transparent',
                      },
                    ]}
                  >
                    <View style={{ flex: 1, paddingRight: 8 }}>
                      <Text style={[styles.itemTitle, { fontSize: 10 * textScale }]}>• {item.title}</Text>
                      {item.description ? (
                        <Text style={[styles.itemDesc, { fontSize: 8.5 * textScale }]}>{item.description}</Text>
                      ) : null}
                    </View>
                    <Text style={[styles.itemAmount, { fontSize: 10 * textScale }]}>
                      {formatInr(item.amount)}
                    </Text>
                  </View>
                ))}

                <View style={styles.summaryTableRow}>
                  <Text style={[styles.sumLabel, { fontSize: 9.5 * textScale }]}>
                    {documentType === 'INVOICE' ? 'Total Project Amount' : 'Total Quoted Amount'}
                  </Text>
                  <Text style={[styles.sumLabel, { fontSize: 9.5 * textScale }]}>{formatInr(totalAmount)}</Text>
                </View>

                <View style={styles.summaryTableRow}>
                  <Text style={[styles.sumLabel, { fontSize: 9.5 * textScale }]}>
                    {documentType === 'INVOICE' ? 'Amount Already Paid' : 'Advance Received'}
                  </Text>
                  <Text style={[styles.sumLabel, { fontSize: 9.5 * textScale }]}>{formatInr(amountPaid)}</Text>
                </View>

                <View style={[styles.tableFooterBar, { backgroundColor: tableHeaderBg }]}>
                  <Text style={[styles.finalBarText, { fontSize: 10 * textScale }]}>Remaining Amount Due</Text>
                  <Text style={[styles.finalBarText, { fontSize: 10 * textScale }]}>{formatInr(balanceDue)}</Text>
                </View>
              </View>

              {showLines ? (
                <View style={{ height: lineThickness, backgroundColor: accentColor, marginVertical: ruleMarginV }} />
              ) : null}

              {/* Lower Two-Column Summary / Terms & Payment Details */}
              <View style={[styles.lowerGrid, { minHeight: keepWhiteSpace ? 72 : 44 }]}>
                <View style={{ flex: 1, paddingRight: 8 }}>
                  <Text style={[styles.sectionRedHeading, { color: accentColor, fontSize: 9.5 * textScale }]}>
                    {documentType === 'INVOICE' ? 'PAYMENT SUMMARY' : 'PAYMENT TERMS'}
                  </Text>
                  {documentType === 'INVOICE' ? (
                    <>
                      <Text style={[styles.lowerLine, { fontSize: 8.5 * textScale }]}>
                        Total Amount: {formatInr(totalAmount)}
                      </Text>
                      <Text style={[styles.lowerLine, { fontSize: 8.5 * textScale }]}>
                        Amount Paid: {formatInr(amountPaid)}
                      </Text>
                      <Text style={[styles.lowerLine, { fontWeight: '700', fontSize: 8.5 * textScale }]}>
                        Remaining Due: {balanceDue <= 0 ? 'PAID' : formatInr(balanceDue)}
                      </Text>
                    </>
                  ) : (
                    <Text style={[styles.lowerLine, { fontSize: 8.5 * textScale }]}>
                      {paymentTerms?.trim() || ' '}
                    </Text>
                  )}
                </View>

                {showLines ? <View style={{ width: lineThickness, backgroundColor: accentColor }} /> : null}

                <View style={{ flex: 1.1, paddingLeft: 10 }}>
                  <Text style={[styles.sectionRedHeading, { color: accentColor, fontSize: 9.5 * textScale }]}>
                    PAYMENT DETAILS
                  </Text>
                  {showPaymentDetails ? (
                    <>
                      <Text style={[styles.lowerLine, { fontSize: 8.5 * textScale }]}>Bank Name: {bankName}</Text>
                      <Text style={[styles.lowerLine, { fontSize: 8.5 * textScale }]}>Account Name: {accountName}</Text>
                      <Text style={[styles.lowerLine, { fontSize: 8.5 * textScale }]}>Account No: {accountNo}</Text>
                      <Text style={[styles.lowerLine, { fontSize: 8.5 * textScale }]}>IFSC: {ifsc}</Text>
                    </>
                  ) : (
                    <Text style={styles.subText}>Hidden</Text>
                  )}
                </View>
              </View>

              {showLines ? (
                <View style={{ height: lineThickness, backgroundColor: accentColor, marginVertical: ruleMarginV }} />
              ) : null}

              {/* Thank You & Signature */}
              <View style={[styles.sigRow, { marginTop: keepWhiteSpace ? 10 : 2 }]}>
                <View style={{ flex: 1.3, paddingRight: 10 }}>
                  <Text style={[styles.boldLabel, { fontSize: 10 * textScale }]}>
                    Thank you for your trust and business.
                  </Text>
                  <Text style={[styles.subText, { fontSize: 8.5 * textScale }]}>{resolvedTermsNote}</Text>
                </View>
                {showSignature ? (
                  <View style={{ flex: 1, alignItems: 'center', justifyContent: 'flex-end', paddingTop: keepWhiteSpace ? 22 : 6 }}>
                    <View style={styles.sigLine} />
                    <Text style={[styles.boldLabel, { fontSize: 9 * textScale, textAlign: 'center' }]}>
                      {resolvedCompany}
                    </Text>
                    <Text style={[styles.subText, { fontSize: 8 * textScale }]}>{resolvedTagline}</Text>
                  </View>
                ) : null}
              </View>
            </View>

            {/* Footer */}
            {showFooter ? (
              <View style={[styles.sheetFooter, { backgroundColor: footerBg }]}>
                <Text style={[styles.footerTxt, { color: isLightFooter ? '#111827' : '#FFFFFF' }]}>{website}</Text>
                <Text style={[styles.footerTxt, { color: isLightFooter ? '#111827' : '#FFFFFF' }]}>{email}</Text>
                <Text style={[styles.footerTxt, { color: isLightFooter ? '#111827' : '#FFFFFF' }]}>{phone}</Text>
                <Text style={[styles.footerTxt, { color: isLightFooter ? '#111827' : '#FFFFFF' }]}>{address}</Text>
              </View>
            ) : null}
          </View>
        </ScrollView>

        {/* Full Canva-Style Design Studio Drawer */}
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
            {/* Studio Tabs */}
            <View style={styles.tabRow}>
              {(
                [
                  { id: 'colors', label: 'Colors' },
                  { id: 'type', label: 'Logo & Type' },
                  { id: 'layout', label: 'Layout' },
                  { id: 'fields', label: 'Fields & Lock' },
                ] as { id: StudioTab; label: string }[]
              ).map((t) => {
                const active = studioTab === t.id;
                return (
                  <Pressable
                    key={t.id}
                    onPress={() => setStudioTab(t.id)}
                    style={[
                      styles.tabPill,
                      {
                        backgroundColor: active ? theme.brand.primary : theme.surfaceMuted,
                        borderColor: active ? theme.brand.primary : theme.border,
                      },
                    ]}
                  >
                    <Text style={[typography.micro, { color: active ? '#FFFFFF' : theme.textSecondary }]}>
                      {t.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            <ScrollView style={{ maxHeight: 185 }} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
              {studioTab === 'colors' ? (
                <View style={{ gap: 8 }}>
                  <View style={styles.drawerRow}>
                    <View style={{ flex: 1 }}>
                      <Text style={[typography.micro, { color: theme.textMuted }]}>HEADER BG</Text>
                      <View style={styles.swatchRow}>
                        {HEADER_SWATCHES.map((hex) => (
                          <Pressable
                            key={hex}
                            onPress={() => setHeaderBg(hex)}
                            style={[styles.swatchDot, { backgroundColor: hex, borderColor: headerBg === hex ? theme.brand.accent : '#9CA3AF', borderWidth: headerBg === hex ? 2.5 : 1 }]}
                          />
                        ))}
                      </View>
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={[typography.micro, { color: theme.textMuted }]}>RIBBON & LINES</Text>
                      <View style={styles.swatchRow}>
                        {ACCENT_SWATCHES.map((hex) => (
                          <Pressable
                            key={hex}
                            onPress={() => setAccentColor(hex)}
                            style={[styles.swatchDot, { backgroundColor: hex, borderColor: accentColor === hex ? theme.textPrimary : '#9CA3AF', borderWidth: accentColor === hex ? 2.5 : 1 }]}
                          />
                        ))}
                      </View>
                    </View>
                  </View>

                  <View style={styles.drawerRow}>
                    <View style={{ flex: 1 }}>
                      <Text style={[typography.micro, { color: theme.textMuted }]}>PAGE BG</Text>
                      <View style={styles.swatchRow}>
                        {PAGE_BG_SWATCHES.map((hex) => (
                          <Pressable
                            key={hex}
                            onPress={() => setPageBg(hex)}
                            style={[styles.swatchDot, { backgroundColor: hex, borderColor: pageBg === hex ? theme.brand.accent : '#9CA3AF', borderWidth: pageBg === hex ? 2.5 : 1 }]}
                          />
                        ))}
                      </View>
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={[typography.micro, { color: theme.textMuted }]}>TABLE & FOOTER BG</Text>
                      <View style={styles.swatchRow}>
                        {HEADER_SWATCHES.map((hex) => (
                          <Pressable
                            key={hex}
                            onPress={() => {
                              setTableHeaderBg(hex === '#FFFFFF' ? '#18181B' : hex);
                              setFooterBg(hex);
                            }}
                            style={[styles.swatchDot, { backgroundColor: hex, borderColor: footerBg === hex ? theme.brand.accent : '#9CA3AF', borderWidth: footerBg === hex ? 2.5 : 1 }]}
                          />
                        ))}
                      </View>
                    </View>
                  </View>
                </View>
              ) : null}

              {studioTab === 'type' ? (
                <View style={{ gap: 10 }}>
                  <View style={styles.drawerRow}>
                    <View style={{ flex: 1 }}>
                      <Text style={[typography.micro, { color: theme.textMuted }]}>LOGO SIZE</Text>
                      <View style={styles.swatchRow}>
                        {LOGO_SIZES.map((sz) => (
                          <Pressable
                            key={sz}
                            onPress={() => setLogoSize(sz)}
                            style={[styles.miniPill, { backgroundColor: logoSize === sz ? theme.brand.primary : theme.surfaceMuted }]}
                          >
                            <Text style={[typography.micro, { color: logoSize === sz ? '#FFFFFF' : theme.textPrimary }]}>{sz}</Text>
                          </Pressable>
                        ))}
                      </View>
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={[typography.micro, { color: theme.textMuted }]}>LOGO ALIGN</Text>
                      <View style={styles.swatchRow}>
                        {(
                          [
                            { id: 'flex-start', label: 'L' },
                            { id: 'center', label: 'C' },
                            { id: 'flex-end', label: 'R' },
                          ] as const
                        ).map((a) => (
                          <Pressable
                            key={a.id}
                            onPress={() => setLogoAlign(a.id)}
                            style={[styles.miniPill, { backgroundColor: logoAlign === a.id ? theme.brand.primary : theme.surfaceMuted }]}
                          >
                            <Text style={[typography.micro, { color: logoAlign === a.id ? '#FFFFFF' : theme.textPrimary }]}>{a.label}</Text>
                          </Pressable>
                        ))}
                      </View>
                    </View>
                  </View>

                  <View style={styles.drawerRow}>
                    <View style={{ flex: 1 }}>
                      <Text style={[typography.micro, { color: theme.textMuted }]}>TEXT SIZE</Text>
                      <View style={styles.swatchRow}>
                        {[
                          { v: 0.9, l: 'S' },
                          { v: 1, l: 'M' },
                          { v: 1.12, l: 'L' },
                        ].map((s) => (
                          <Pressable
                            key={s.l}
                            onPress={() => setTextScale(s.v)}
                            style={[styles.miniPill, { backgroundColor: textScale === s.v ? theme.brand.primary : theme.surfaceMuted }]}
                          >
                            <Text style={[typography.micro, { color: textScale === s.v ? '#FFFFFF' : theme.textPrimary }]}>{s.l}</Text>
                          </Pressable>
                        ))}
                      </View>
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={[typography.micro, { color: theme.textMuted }]}>LINE WIDTH</Text>
                      <View style={styles.swatchRow}>
                        {[1, 1.5, 2.5].map((lw) => (
                          <Pressable
                            key={lw}
                            onPress={() => setLineThickness(lw)}
                            style={[styles.miniPill, { backgroundColor: lineThickness === lw ? theme.brand.primary : theme.surfaceMuted }]}
                          >
                            <Text style={[typography.micro, { color: lineThickness === lw ? '#FFFFFF' : theme.textPrimary }]}>{lw}px</Text>
                          </Pressable>
                        ))}
                      </View>
                    </View>
                  </View>
                </View>
              ) : null}

              {studioTab === 'layout' ? (
                <View style={{ gap: 6 }}>
                  <View style={styles.toggleRow}>
                    <View style={styles.toggleItem}>
                      <Text style={[typography.caption, { color: theme.textSecondary }]}>Keep White Space</Text>
                      <Switch value={keepWhiteSpace} onValueChange={setKeepWhiteSpace} />
                    </View>
                    <View style={styles.toggleItem}>
                      <Text style={[typography.caption, { color: theme.textSecondary }]}>Row Stripes</Text>
                      <Switch value={stripedRows} onValueChange={setStripedRows} />
                    </View>
                  </View>
                  <View style={styles.toggleRow}>
                    <View style={styles.toggleItem}>
                      <Text style={[typography.caption, { color: theme.textSecondary }]}>Red Ribbon</Text>
                      <Switch value={showRibbon} onValueChange={setShowRibbon} />
                    </View>
                    <View style={styles.toggleItem}>
                      <Text style={[typography.caption, { color: theme.textSecondary }]}>Divider Lines</Text>
                      <Switch value={showLines} onValueChange={setShowLines} />
                    </View>
                  </View>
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
                  <View style={styles.toggleRow}>
                    <View style={styles.toggleItem}>
                      <Text style={[typography.caption, { color: theme.textSecondary }]}>Client GSTIN</Text>
                      <Switch value={showClientGst} onValueChange={setShowClientGst} />
                    </View>
                    <View style={styles.toggleItem}>
                      <Text style={[typography.caption, { color: theme.textSecondary }]}>Footer Bar</Text>
                      <Switch value={showFooter} onValueChange={setShowFooter} />
                    </View>
                  </View>
                </View>
              ) : null}

              {studioTab === 'fields' ? (
                <View style={{ gap: 8 }}>
                  {(
                    [
                      { key: 'docTitle', label: 'Document Title' },
                      { key: 'companyName', label: 'Company Name' },
                      { key: 'projectLabel', label: 'Project Label' },
                      { key: 'termsNote', label: 'Closing Note' },
                      { key: 'footerTagline', label: 'Tagline' },
                    ] as { key: BlockKey; label: string }[]
                  ).map((blk) => {
                    const isLocked = locked[blk.key];
                    const isVar = blockMode[blk.key] === 'variable';
                    return (
                      <View key={blk.key} style={[styles.fieldLockRow, { borderColor: theme.borderSubtle }]}>
                        <View style={styles.rowBetween}>
                          <Text style={[typography.caption, { color: theme.textPrimary }]}>{blk.label}</Text>
                          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                            <Pressable
                              onPress={() => toggleMode(blk.key)}
                              style={[
                                styles.miniPill,
                                {
                                  backgroundColor: isVar ? theme.brand.primarySoft : theme.surfaceMuted,
                                  opacity: isLocked ? 0.5 : 1,
                                },
                              ]}
                            >
                              <Text style={[typography.micro, { color: isVar ? theme.brand.primary : theme.textSecondary }]}>
                                {isVar ? 'VARIABLE' : 'STATIC'}
                              </Text>
                            </Pressable>
                            <Pressable
                              onPress={() => toggleLock(blk.key)}
                              style={[styles.miniPill, { backgroundColor: isLocked ? theme.dangerSoft : theme.surfaceMuted }]}
                            >
                              {isLocked ? (
                                <Lock size={13} color={theme.danger} />
                              ) : (
                                <LockOpen size={13} color={theme.textSecondary} />
                              )}
                            </Pressable>
                          </View>
                        </View>
                        {!isVar ? (
                          <TextInput
                            editable={!isLocked}
                            value={staticValues[blk.key]}
                            onChangeText={(txt) => setStaticValues((p) => ({ ...p, [blk.key]: txt }))}
                            placeholder={`Static ${blk.label}...`}
                            placeholderTextColor={theme.textMuted}
                            style={[
                              styles.projInput,
                              {
                                color: theme.textPrimary,
                                borderColor: theme.border,
                                backgroundColor: theme.surfaceMuted,
                                opacity: isLocked ? 0.6 : 1,
                              },
                            ]}
                          />
                        ) : null}
                      </View>
                    );
                  })}
                </View>
              ) : null}
            </ScrollView>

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
      </KeyboardAvoidingView>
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
    paddingLeft: 12,
  },
  ribbonBox: {
    height: '100%',
    paddingHorizontal: 18,
    justifyContent: 'center',
    alignItems: 'center',
  },
  ribbonText: { color: '#FFFFFF', fontWeight: '800', letterSpacing: 1 },
  partyRow: { flexDirection: 'row', gap: 10 },
  boldLabel: { fontWeight: '700', color: '#111827' },
  clientTitle: { fontWeight: '700', color: '#0A0A0A', marginTop: 2 },
  subText: { color: '#4B5563', marginTop: 1 },
  metaText: { color: '#111827', marginBottom: 2 },
  tableBox: { borderColor: '#9CA3AF' },
  tableHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  thText: { color: '#FFFFFF', fontWeight: '700' },
  tableRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: 10,
    borderBottomWidth: 0.75,
    borderBottomColor: '#9CA3AF',
  },
  itemTitle: { fontWeight: '700', color: '#0A0A0A' },
  itemDesc: { color: '#1F2937', marginTop: 2, lineHeight: 13 },
  itemAmount: { fontWeight: '700', color: '#0A0A0A' },
  summaryTableRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderBottomWidth: 0.75,
    borderBottomColor: '#9CA3AF',
  },
  sumLabel: { fontWeight: '700', color: '#0A0A0A' },
  tableFooterBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  finalBarText: { color: '#FFFFFF', fontWeight: '700' },
  lowerGrid: { flexDirection: 'row', paddingVertical: 4 },
  sectionRedHeading: { fontWeight: '800', marginBottom: 4 },
  lowerLine: { color: '#111827', marginBottom: 2 },
  sigRow: { flexDirection: 'row', alignItems: 'flex-end' },
  sigLine: { width: '90%', height: 1, backgroundColor: '#0A0A0A', marginBottom: 4 },
  sheetFooter: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    paddingHorizontal: 10,
    paddingVertical: 8,
    gap: 6,
  },
  footerTxt: { fontSize: 7.5 },
  drawer: {
    paddingHorizontal: spacing.md,
    paddingTop: spacing.sm,
    borderTopWidth: 1,
    gap: spacing.xs,
  },
  tabRow: { flexDirection: 'row', gap: 6, marginBottom: 4 },
  tabPill: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 6,
    borderRadius: radii.full,
    borderWidth: 1,
  },
  drawerRow: { flexDirection: 'row', gap: spacing.md },
  swatchRow: { flexDirection: 'row', gap: 8, marginTop: 4 },
  swatchDot: { width: 24, height: 24, borderRadius: 12 },
  miniPill: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: radii.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  projInput: {
    borderWidth: 1,
    borderRadius: radii.md,
    paddingHorizontal: spacing.md,
    height: 36,
    fontSize: 13,
    marginTop: 6,
  },
  toggleRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  toggleItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  fieldLockRow: { paddingBottom: 6, borderBottomWidth: 1 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
});
