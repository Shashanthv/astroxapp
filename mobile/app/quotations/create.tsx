import React, { useEffect, useMemo, useState } from 'react';
import {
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
import { useRouter } from 'expo-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, Package, Plus, Trash, X } from 'phosphor-react-native';
import { useAppTheme } from '../../src/theme/ThemeProvider';
import { radii, spacing, typography } from '../../src/theme/tokens';
import { commercialApi } from '../../src/api/commercialApi';
import { crmApi } from '../../src/api/crmApi';
import { ApiClientError } from '../../src/api/client';
import { SaveQuotationItemPayload, ServiceDto, ServicePackageDto } from '../../src/types/commercial';
import { GlassCard } from '../../src/components/ui/GlassCard';
import { PrimaryButton } from '../../src/components/ui/PrimaryButton';
import { StatusFeedbackBanner } from '../../src/components/ui/StatusFeedbackBanner';
import { DatePickerField } from '../../src/components/ui/DatePickerField';
import { secureStorage } from '../../src/storage/secureStorage';

export default function CreateQuotationScreen() {
  const { theme } = useAppTheme();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const queryClient = useQueryClient();

  const today = new Date().toISOString().slice(0, 10);
  const expiryDefault = new Date(Date.now() + 15 * 86400_000).toISOString().slice(0, 10);

  const [recipientMode, setRecipientMode] = useState<'client' | 'lead' | 'manual'>('client');
  const [selectedClientId, setSelectedClientId] = useState<string | null>(null);
  const [selectedLeadId, setSelectedLeadId] = useState<string | null>(null);
  const [manualName, setManualName] = useState('');
  const [manualAddress, setManualAddress] = useState('');
  const [manualGst, setManualGst] = useState('');
  const [quotationDate, setQuotationDate] = useState(today);
  const [expiryDate, setExpiryDate] = useState(expiryDefault);
  const [customCharges, setCustomCharges] = useState('0');
  const [gstEnabled, setGstEnabled] = useState(true);
  const [paymentTerms, setPaymentTerms] = useState('50% advance, 50% upon delivery');
  const [projectTimeline, setProjectTimeline] = useState('4 weeks');
  const [terms, setTerms] = useState('Quotation valid for 15 days. GST extra as applicable.');
  const [items, setItems] = useState<SaveQuotationItemPayload[]>([]);

  const [servicePickerOpen, setServicePickerOpen] = useState(false);
  const [clientPickerOpen, setClientPickerOpen] = useState(false);
  const [clientSearch, setClientSearch] = useState('');
  const [newClientOpen, setNewClientOpen] = useState(false);
  const [ncBusiness, setNcBusiness] = useState('');
  const [ncContact, setNcContact] = useState('');
  const [ncMobile, setNcMobile] = useState('');
  const [ncEmail, setNcEmail] = useState('');
  const [ncGst, setNcGst] = useState('');
  const [ncAddress, setNcAddress] = useState('');
  const [savingClient, setSavingClient] = useState(false);
  const [customItemName, setCustomItemName] = useState('');
  const [customItemPrice, setCustomItemPrice] = useState('');
  const [customItemGst, setCustomItemGst] = useState('18');
  const [panoCount, setPanoCount] = useState('10');
  const [panoRate, setPanoRate] = useState('500');
  const [overallDiscPct, setOverallDiscPct] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    secureStorage.getPanoRate().then((r) => setPanoRate(String(r))).catch(() => undefined);
  }, []);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const { data: services } = useQuery({
    queryKey: ['services', { activeOnly: true }],
    queryFn: () => commercialApi.listServices({ activeOnly: true }),
  });

  const { data: clientsData } = useQuery({
    queryKey: ['clients', 'picker'],
    queryFn: () => crmApi.listClients({ pageSize: 60 }),
    enabled: recipientMode === 'client',
  });

  const selectedClient = useMemo(
    () => (clientsData?.items ?? []).find((c) => c.id === selectedClientId) ?? null,
    [clientsData?.items, selectedClientId]
  );

  const filteredClients = useMemo(() => {
    const term = clientSearch.trim().toLowerCase();
    const list = clientsData?.items ?? [];
    if (!term) return list;
    return list.filter(
      (c) =>
        c.businessName.toLowerCase().includes(term) ||
        c.contactPerson.toLowerCase().includes(term)
    );
  }, [clientsData?.items, clientSearch]);

  const handleCreateInlineClient = async () => {
    if (!ncBusiness.trim() || !ncContact.trim() || !ncMobile.trim()) {
      setErrorMessage('Business Name, Contact Person, and Mobile are required to add a client.');
      return;
    }
    setSavingClient(true);
    setErrorMessage(null);
    try {
      const created = await crmApi.createClient({
        businessName: ncBusiness.trim(),
        contactPerson: ncContact.trim(),
        mobileNumber: ncMobile.trim(),
        whatsAppNumber: ncMobile.trim(),
        email: ncEmail.trim() || null,
        gstNumber: ncGst.trim() || null,
        businessAddress: ncAddress.trim() || null,
        status: 'Active',
      });
      await queryClient.invalidateQueries({ queryKey: ['clients'] });
      setSelectedClientId(created.id);
      setNewClientOpen(false);
      setNcBusiness('');
      setNcContact('');
      setNcMobile('');
      setNcEmail('');
      setNcGst('');
      setNcAddress('');
    } catch (err) {
      setErrorMessage(err instanceof ApiClientError ? err.message : 'Unable to create client.');
    } finally {
      setSavingClient(false);
    }
  };

  const { data: leadsData } = useQuery({
    queryKey: ['leads', 'picker'],
    queryFn: () => crmApi.listLeads({ pageSize: 50 }),
    enabled: recipientMode === 'lead',
  });

  const totals = useMemo(() => {
    let subtotal = 0;
    let discountTotal = 0;
    let taxTotal = 0;

    for (const item of items) {
      const gross = item.quantity * item.unitPrice;
      const disc = gross * (item.discountPercentage / 100);
      const net = gross - disc;
      const tax = gstEnabled ? net * (item.gstPercentage / 100) : 0;
      subtotal += gross;
      discountTotal += disc;
      taxTotal += tax;
    }

    const extra = Number(customCharges) || 0;
    const grandTotal = subtotal - discountTotal + taxTotal + extra;
    return { subtotal, discountTotal, taxTotal, extra, grandTotal };
  }, [items, customCharges, gstEnabled]);

  const addServiceItem = (service: ServiceDto, pkg?: ServicePackageDto) => {
    setItems((prev) => [
      ...prev,
      {
        serviceId: service.id,
        servicePackageId: pkg?.id ?? null,
        itemName: pkg ? `${service.name} — ${pkg.packageName}` : service.name,
        description: pkg?.description ?? service.shortDescription,
        quantity: 1,
        unitPrice: pkg ? pkg.price : service.basePrice,
        discountPercentage: pkg ? pkg.discountPercentage : service.discountPercentage,
        gstPercentage: service.gstPercentage,
      },
    ]);
    setServicePickerOpen(false);
  };

  const addCustomLineItem = () => {
    const price = Number(customItemPrice);
    const gst = Number(customItemGst || '18');
    if (!customItemName.trim() || Number.isNaN(price) || price < 0) return;

    setItems((prev) => [
      ...prev,
      {
        itemName: customItemName.trim(),
        quantity: 1,
        unitPrice: price,
        discountPercentage: 0,
        gstPercentage: Number.isNaN(gst) ? 18 : gst,
      },
    ]);
    setCustomItemName('');
    setCustomItemPrice('');
  };

  const updateItemField = (index: number, patch: Partial<SaveQuotationItemPayload>) => {
    setItems((prev) => prev.map((it, idx) => (idx === index ? { ...it, ...patch } : it)));
  };

  const handleSave = async (saveAsDraft: boolean) => {
    setErrorMessage(null);
    if (items.length === 0) {
      setErrorMessage('Add at least one service or custom line item.');
      return;
    }

    setBusy(true);
    try {
      const created = await commercialApi.createQuotation({
        quotationDate,
        expiryDate,
        clientId: recipientMode === 'client' ? selectedClientId : null,
        leadId: recipientMode === 'lead' ? selectedLeadId : null,
        clientNameOverride: recipientMode === 'manual' ? manualName : null,
        clientAddressOverride: recipientMode === 'manual' ? manualAddress : null,
        clientGstOverride: recipientMode === 'manual' ? manualGst : null,
        customCharges: Number(customCharges) || 0,
        paymentTerms,
        projectTimeline,
        termsAndConditions: terms,
        saveAsDraft,
        items: items.map((i) => ({
          ...i,
          gstPercentage: gstEnabled ? i.gstPercentage : 0,
        })),
      });

      await queryClient.invalidateQueries({ queryKey: ['quotations'] });
      await queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      router.replace(`/quotations/${created.id}`);
    } catch (err) {
      setErrorMessage(err instanceof ApiClientError ? err.message : 'Unable to save quotation.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: theme.background }}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
    >
      <ScrollView
        contentContainerStyle={[
          styles.content,
          { paddingTop: Math.max(insets.top, spacing.md) + 8, paddingBottom: 60 },
        ]}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.topBar}>
          <Pressable
            onPress={() => router.back()}
            style={[styles.iconBtn, { backgroundColor: theme.surface, borderColor: theme.border }]}
          >
            <ArrowLeft size={20} color={theme.textPrimary} />
          </Pressable>
          <Text style={[typography.h1, { color: theme.textPrimary }]}>New Quotation</Text>
        </View>

        {errorMessage ? (
          <View style={{ marginBottom: spacing.md }}>
            <StatusFeedbackBanner variant="error" message={errorMessage} />
          </View>
        ) : null}

        {/* Recipient Section */}
        <GlassCard style={{ marginBottom: spacing.md }}>
          <Text style={[typography.h3, { color: theme.textPrimary, marginBottom: spacing.sm }]}>
            Recipient
          </Text>
          <View style={styles.segmentRow}>
            {(['client', 'lead', 'manual'] as const).map((m) => {
              const active = recipientMode === m;
              return (
                <Pressable
                  key={m}
                  onPress={() => setRecipientMode(m)}
                  style={[
                    styles.segmentBtn,
                    {
                      backgroundColor: active ? theme.brand.primary : theme.surfaceMuted,
                      borderColor: active ? theme.brand.primary : theme.border,
                    },
                  ]}
                >
                  <Text style={[typography.caption, { color: active ? '#FFFFFF' : theme.textSecondary }]}>
                    {m.toUpperCase()}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          {recipientMode === 'client' ? (
            <View style={{ gap: spacing.sm, marginTop: spacing.xs }}>
              <View style={styles.sectionHeaderRow}>
                <Text style={[typography.caption, { color: theme.textSecondary }]}>Selected Client</Text>
                <Pressable
                  onPress={() => setNewClientOpen(true)}
                  style={[styles.inlineAddBtn, { backgroundColor: theme.brand.primarySoft }]}
                >
                  <Plus size={14} color={theme.brand.primary} weight="bold" />
                  <Text style={[typography.caption, { color: theme.brand.primary }]}>New Client</Text>
                </Pressable>
              </View>
              <Pressable
                onPress={() => setClientPickerOpen(true)}
                style={[
                  styles.clientSelectBox,
                  { backgroundColor: theme.surfaceElevated, borderColor: theme.border },
                ]}
              >
                <Text style={[typography.body, { color: selectedClient ? theme.textPrimary : theme.textMuted }]}>
                  {selectedClient
                    ? `${selectedClient.businessName} (${selectedClient.contactPerson})`
                    : 'Tap to select existing client...'}
                </Text>
              </Pressable>
            </View>
          ) : null}

          {recipientMode === 'lead' ? (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.pickerScroll}>
              {(leadsData?.items ?? []).map((l) => {
                const active = selectedLeadId === l.id;
                return (
                  <Pressable
                    key={l.id}
                    onPress={() => setSelectedLeadId(l.id)}
                    style={[
                      styles.chip,
                      {
                        backgroundColor: active ? theme.brand.primary : theme.surfaceElevated,
                        borderColor: active ? theme.brand.primary : theme.border,
                      },
                    ]}
                  >
                    <Text style={[typography.caption, { color: active ? '#FFFFFF' : theme.textSecondary }]}>
                      {l.businessName}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>
          ) : null}

          {recipientMode === 'manual' ? (
            <View style={{ gap: spacing.sm, marginTop: spacing.md }}>
              <TextInput
                value={manualName}
                onChangeText={setManualName}
                placeholder="Client / Business Name *"
                placeholderTextColor={theme.textMuted}
                style={[styles.input, typography.body, { color: theme.textPrimary, borderColor: theme.border }]}
              />
              <TextInput
                value={manualAddress}
                onChangeText={setManualAddress}
                placeholder="Address (optional)"
                placeholderTextColor={theme.textMuted}
                style={[styles.input, typography.body, { color: theme.textPrimary, borderColor: theme.border }]}
              />
              <TextInput
                value={manualGst}
                onChangeText={setManualGst}
                placeholder="GST Number (optional)"
                placeholderTextColor={theme.textMuted}
                autoCapitalize="characters"
                style={[styles.input, typography.body, { color: theme.textPrimary, borderColor: theme.border }]}
              />
            </View>
          ) : null}

          <View style={[styles.twoCol, { marginTop: spacing.md }]}>
            <DatePickerField label="DATE" value={quotationDate} onChange={setQuotationDate} />
            <DatePickerField label="EXPIRY DATE" value={expiryDate} onChange={setExpiryDate} />
          </View>
          <View style={[styles.rowBetween, { marginTop: spacing.md }]}>
            <View style={{ flex: 1 }}>
              <Text style={[typography.bodyMedium, { color: theme.textPrimary }]}>Enable GST</Text>
              <Text style={[typography.caption, { color: theme.textMuted }]}>
                {gstEnabled ? 'GST % applies to quoted items' : 'GST disabled (0%)'}
              </Text>
            </View>
            <Switch
              value={gstEnabled}
              onValueChange={setGstEnabled}
              trackColor={{ false: theme.border, true: theme.brand.primary }}
            />
          </View>
        </GlassCard>

        {/* Line Items */}
        <GlassCard style={{ marginBottom: spacing.md }}>
          <View style={styles.rowBetween}>
            <Text style={[typography.h3, { color: theme.textPrimary }]}>
              Line Items ({items.length})
            </Text>
            <Pressable
              onPress={() => setServicePickerOpen(true)}
              style={[styles.pickSvcBtn, { backgroundColor: theme.brand.primarySoft }]}
            >
              <Package size={16} color={theme.brand.primary} weight="bold" />
              <Text style={[typography.caption, { color: theme.brand.primary }]}>From Catalogue</Text>
            </Pressable>
          </View>

          {items.map((item, idx) => (
            <View
              key={`${item.itemName}-${idx}`}
              style={[styles.lineCard, { backgroundColor: theme.surfaceMuted, borderColor: theme.borderSubtle }]}
            >
              <View style={styles.rowBetween}>
                <Text style={[typography.h3, { color: theme.textPrimary, flex: 1 }]}>{item.itemName}</Text>
                <Pressable onPress={() => setItems((prev) => prev.filter((_, i) => i !== idx))}>
                  <Trash size={17} color={theme.danger} />
                </Pressable>
              </View>

              <View style={styles.fourCol}>
                <View style={{ flex: 1 }}>
                  <Text style={[typography.micro, { color: theme.textMuted }]}>QTY</Text>
                  <TextInput
                    value={String(item.quantity)}
                    onChangeText={(v) => updateItemField(idx, { quantity: Number(v) || 1 })}
                    keyboardType="numeric"
                    style={[styles.miniInput, typography.caption, { color: theme.textPrimary, borderColor: theme.border }]}
                  />
                </View>
                <View style={{ flex: 2 }}>
                  <Text style={[typography.micro, { color: theme.textMuted }]}>RATE (₹)</Text>
                  <TextInput
                    value={String(item.unitPrice)}
                    onChangeText={(v) => updateItemField(idx, { unitPrice: Number(v) || 0 })}
                    keyboardType="numeric"
                    style={[styles.miniInput, typography.caption, { color: theme.textPrimary, borderColor: theme.border }]}
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={[typography.micro, { color: theme.textMuted }]}>DISC%</Text>
                  <TextInput
                    value={String(item.discountPercentage)}
                    onChangeText={(v) => updateItemField(idx, { discountPercentage: Number(v) || 0 })}
                    keyboardType="numeric"
                    style={[styles.miniInput, typography.caption, { color: theme.textPrimary, borderColor: theme.border }]}
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={[typography.micro, { color: theme.textMuted }]}>GST%</Text>
                  <TextInput
                    value={String(item.gstPercentage)}
                    onChangeText={(v) => updateItemField(idx, { gstPercentage: Number(v) || 0 })}
                    keyboardType="numeric"
                    style={[styles.miniInput, typography.caption, { color: theme.textPrimary, borderColor: theme.border }]}
                  />
                </View>
              </View>

              <View style={{ flexDirection: 'row', gap: 6, marginTop: 6 }}>
                {[
                  { label: '-₹500', fn: () => Math.max(0, item.unitPrice - 500) },
                  { label: '+₹500', fn: () => item.unitPrice + 500 },
                  { label: '-10%', fn: () => Math.max(0, Math.round(item.unitPrice * 0.9)) },
                  { label: '+10%', fn: () => Math.round(item.unitPrice * 1.1) },
                ].map((adj) => (
                  <Pressable
                    key={adj.label}
                    onPress={() => updateItemField(idx, { unitPrice: adj.fn() })}
                    style={[styles.chip, { paddingHorizontal: 8, paddingVertical: 4, backgroundColor: theme.surface, borderColor: theme.border }]}
                  >
                    <Text style={[typography.micro, { color: theme.textPrimary }]}>{adj.label}</Text>
                  </Pressable>
                ))}
              </View>
            </View>
          ))}

          {/* Google Street View Auto Pano Calculator */}
          <View style={[styles.customBuilder, { borderColor: theme.border }]}>
            <Text style={[typography.caption, { color: theme.brand.accent }]}>
              360° Google Street View Pano Calculator
            </Text>
            <View style={styles.twoCol}>
              <View style={{ flex: 1 }}>
                <Text style={[typography.micro, { color: theme.textMuted }]}>PANO COUNT</Text>
                <TextInput
                  value={panoCount}
                  onChangeText={setPanoCount}
                  keyboardType="numeric"
                  placeholder="10"
                  placeholderTextColor={theme.textMuted}
                  style={[styles.input, typography.body, { color: theme.textPrimary, borderColor: theme.border }]}
                />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[typography.micro, { color: theme.textMuted }]}>RATE / PANO (₹)</Text>
                <TextInput
                  value={panoRate}
                  onChangeText={(v) => {
                    setPanoRate(v);
                    const n = Number(v);
                    if (!Number.isNaN(n) && n > 0) void secureStorage.savePanoRate(n);
                  }}
                  keyboardType="numeric"
                  placeholder="500"
                  placeholderTextColor={theme.textMuted}
                  style={[styles.input, typography.body, { color: theme.textPrimary, borderColor: theme.border }]}
                />
              </View>
            </View>
            <Pressable
              onPress={() => {
                const cnt = Math.max(1, Number(panoCount) || 0);
                const rt = Math.max(0, Number(panoRate) || 0);
                if (cnt <= 0 || rt <= 0) return;
                void secureStorage.savePanoRate(rt);
                setItems((prev) => [
                  ...prev,
                  {
                    itemName: `Google Street View 360° Virtual Tour (${cnt} Panos)`,
                    description: `${cnt} 360° panoramic viewpoints @ ₹${rt}/pano`,
                    quantity: cnt,
                    unitPrice: rt,
                    discountPercentage: 0,
                    gstPercentage: gstEnabled ? 18 : 0,
                  },
                ]);
              }}
              style={[styles.addCustomBtn, { backgroundColor: theme.brand.primarySoft }]}
            >
              <Plus size={15} color={theme.brand.primary} weight="bold" />
              <Text style={[typography.caption, { color: theme.brand.primary }]}>
                Add Street View (₹{Math.round((Number(panoCount) || 0) * (Number(panoRate) || 0)).toLocaleString('en-IN')})
              </Text>
            </Pressable>
          </View>

          {/* Add Custom Item */}
          <View style={[styles.customBuilder, { borderColor: theme.border }]}>
            <Text style={[typography.caption, { color: theme.textSecondary }]}>Add Custom Service</Text>
            <TextInput
              value={customItemName}
              onChangeText={setCustomItemName}
              placeholder="Custom service name"
              placeholderTextColor={theme.textMuted}
              style={[styles.input, typography.body, { color: theme.textPrimary, borderColor: theme.border }]}
            />
            <View style={styles.twoCol}>
              <TextInput
                value={customItemPrice}
                onChangeText={setCustomItemPrice}
                placeholder="Price (₹)"
                placeholderTextColor={theme.textMuted}
                keyboardType="numeric"
                style={[styles.input, { flex: 1 }, typography.body, { color: theme.textPrimary, borderColor: theme.border }]}
              />
              <TextInput
                value={customItemGst}
                onChangeText={setCustomItemGst}
                placeholder="GST %"
                placeholderTextColor={theme.textMuted}
                keyboardType="numeric"
                style={[styles.input, { width: 90 }, typography.body, { color: theme.textPrimary, borderColor: theme.border }]}
              />
            </View>
            <Pressable onPress={addCustomLineItem} style={[styles.addCustomBtn, { backgroundColor: theme.brand.accentSoft }]}>
              <Plus size={15} color={theme.brand.accent} weight="bold" />
              <Text style={[typography.caption, { color: theme.brand.accent }]}>Add Custom Item</Text>
            </Pressable>
          </View>
        </GlassCard>

        {/* Totals & Terms */}
        <GlassCard style={{ marginBottom: spacing.md }}>
          <Text style={[typography.h3, { color: theme.textPrimary, marginBottom: spacing.sm }]}>
            Summary & Terms
          </Text>
          <View style={styles.summaryRow}>
            <Text style={[typography.body, { color: theme.textSecondary }]}>Subtotal</Text>
            <Text style={[typography.bodyMedium, { color: theme.textPrimary }]}>
              ₹{Math.round(totals.subtotal).toLocaleString('en-IN')}
            </Text>
          </View>
          <View style={styles.summaryRow}>
            <Text style={[typography.body, { color: theme.textSecondary }]}>Discounts</Text>
            <Text style={[typography.bodyMedium, { color: theme.warning }]}>
              - ₹{Math.round(totals.discountTotal).toLocaleString('en-IN')}
            </Text>
          </View>
          <View style={styles.summaryRow}>
            <Text style={[typography.body, { color: theme.textSecondary }]}>GST Total</Text>
            <Text style={[typography.bodyMedium, { color: theme.textPrimary }]}>
              ₹{Math.round(totals.taxTotal).toLocaleString('en-IN')}
            </Text>
          </View>
          <View style={[styles.summaryRow, { marginTop: 4 }]}>
            <Text style={[typography.body, { color: theme.textSecondary }]}>Overall Discount %</Text>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <TextInput
                value={overallDiscPct}
                onChangeText={setOverallDiscPct}
                keyboardType="numeric"
                placeholder="0"
                placeholderTextColor={theme.textMuted}
                style={[styles.miniInput, { width: 64, textAlign: 'right' }, typography.body, { color: theme.textPrimary, borderColor: theme.border }]}
              />
              <Pressable
                onPress={() => {
                  const pct = Math.min(100, Math.max(0, Number(overallDiscPct) || 0));
                  setItems((prev) => prev.map((it) => ({ ...it, discountPercentage: pct })));
                }}
                style={[styles.chip, { paddingHorizontal: 10, paddingVertical: 5, backgroundColor: theme.brand.primarySoft, borderColor: theme.brand.primary }]}
              >
                <Text style={[typography.micro, { color: theme.brand.primary }]}>Apply</Text>
              </Pressable>
            </View>
          </View>
          <View style={[styles.summaryRow, { marginTop: 4 }]}>
            <Text style={[typography.body, { color: theme.textSecondary }]}>Custom Charges (₹)</Text>
            <TextInput
              value={customCharges}
              onChangeText={setCustomCharges}
              keyboardType="numeric"
              style={[styles.miniInput, { width: 100, textAlign: 'right' }, typography.body, { color: theme.textPrimary, borderColor: theme.border }]}
            />
          </View>
          <View style={[styles.grandRow, { borderTopColor: theme.border }]}>
            <Text style={[typography.h2, { color: theme.textPrimary }]}>Grand Total</Text>
            <Text style={[typography.h2, { color: theme.success }]}>
              ₹{Math.round(totals.grandTotal).toLocaleString('en-IN')}
            </Text>
          </View>

          <View style={{ gap: spacing.sm, marginTop: spacing.md }}>
            <TextInput
              value={paymentTerms}
              onChangeText={setPaymentTerms}
              placeholder="Payment terms"
              placeholderTextColor={theme.textMuted}
              style={[styles.input, typography.body, { color: theme.textPrimary, borderColor: theme.border }]}
            />
            <TextInput
              value={projectTimeline}
              onChangeText={setProjectTimeline}
              placeholder="Project timeline"
              placeholderTextColor={theme.textMuted}
              style={[styles.input, typography.body, { color: theme.textPrimary, borderColor: theme.border }]}
            />
            <TextInput
              value={terms}
              onChangeText={setTerms}
              placeholder="Terms & conditions"
              placeholderTextColor={theme.textMuted}
              multiline
              style={[styles.input, typography.body, { color: theme.textPrimary, borderColor: theme.border }]}
            />
          </View>

          <View style={{ flexDirection: 'row', gap: spacing.sm, marginTop: spacing.md }}>
            <PrimaryButton
              title="Save Draft"
              variant="outline"
              onPress={() => {
                void handleSave(true);
              }}
              loading={busy}
              style={{ flex: 1 }}
            />
            <PrimaryButton
              title="Create & Send"
              onPress={() => {
                void handleSave(false);
              }}
              loading={busy}
              style={{ flex: 1 }}
            />
          </View>
        </GlassCard>
      </ScrollView>

      {/* Service Catalogue Picker Modal */}
      <Modal visible={servicePickerOpen} transparent animationType="slide" onRequestClose={() => setServicePickerOpen(false)}>
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalSheet, { backgroundColor: theme.surfaceElevated, borderColor: theme.border }]}>
            <View style={styles.rowBetween}>
              <Text style={[typography.h2, { color: theme.textPrimary }]}>Select from Catalogue</Text>
              <Pressable onPress={() => setServicePickerOpen(false)}>
                <X size={20} color={theme.textMuted} />
              </Pressable>
            </View>
            <ScrollView style={{ marginTop: spacing.md }}>
              {(services ?? []).length === 0 ? (
                <Text style={[typography.body, { color: theme.textMuted }]}>
                  No active services in catalogue yet. Add services first or use Custom Item.
                </Text>
              ) : (
                (services ?? []).map((svc) => (
                  <View key={svc.id} style={[styles.svcPickCard, { borderColor: theme.borderSubtle }]}>
                    <Pressable onPress={() => addServiceItem(svc)}>
                      <Text style={[typography.h3, { color: theme.textPrimary }]}>{svc.name}</Text>
                      <Text style={[typography.caption, { color: theme.brand.accent }]}>
                        Base: ₹{Math.round(svc.basePrice).toLocaleString('en-IN')} • GST {svc.gstPercentage}%
                      </Text>
                    </Pressable>
                    {svc.packages.map((pkg) => (
                      <Pressable
                        key={pkg.id}
                        onPress={() => addServiceItem(svc, pkg)}
                        style={[styles.pkgPickRow, { backgroundColor: theme.surfaceMuted }]}
                      >
                        <Text style={[typography.caption, { color: theme.textPrimary }]}>
                          + {pkg.packageName}
                        </Text>
                        <Text style={[typography.caption, { color: theme.brand.primary }]}>
                          ₹{Math.round(pkg.price).toLocaleString('en-IN')}
                        </Text>
                      </Pressable>
                    ))}
                  </View>
                ))
              )}
            </ScrollView>
          </View>
        </View>
      </Modal>

      <Modal visible={clientPickerOpen} transparent animationType="slide" onRequestClose={() => setClientPickerOpen(false)}>
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalSheet, { backgroundColor: theme.surfaceElevated, borderColor: theme.border }]}>
            <View style={styles.rowBetween}>
              <Text style={[typography.h2, { color: theme.textPrimary }]}>Select Client</Text>
              <Pressable onPress={() => setClientPickerOpen(false)}>
                <X size={20} color={theme.textMuted} />
              </Pressable>
            </View>
            <TextInput
              value={clientSearch}
              onChangeText={setClientSearch}
              placeholder="Search business or contact name..."
              placeholderTextColor={theme.textMuted}
              style={[styles.input, typography.body, { color: theme.textPrimary, borderColor: theme.border, marginTop: spacing.sm }]}
            />
            <ScrollView style={{ marginTop: spacing.sm }}>
              {filteredClients.map((c) => (
                <Pressable
                  key={c.id}
                  onPress={() => {
                    setSelectedClientId(c.id);
                    setClientPickerOpen(false);
                  }}
                  style={[styles.svcPickCard, { borderColor: theme.borderSubtle }]}
                >
                  <Text style={[typography.h3, { color: theme.textPrimary }]}>{c.businessName}</Text>
                  <Text style={[typography.caption, { color: theme.textMuted }]}>
                    {c.contactPerson} • {c.mobileNumber}
                  </Text>
                </Pressable>
              ))}
              {filteredClients.length === 0 ? (
                <Text style={[typography.body, { color: theme.textMuted, paddingVertical: spacing.md }]}>
                  No matching clients. Tap &quot;New Client&quot; to add one.
                </Text>
              ) : null}
            </ScrollView>
          </View>
        </View>
      </Modal>

      <Modal visible={newClientOpen} transparent animationType="slide" onRequestClose={() => setNewClientOpen(false)}>
        <View style={styles.modalBackdrop}>
          <ScrollView style={[styles.modalSheet, { backgroundColor: theme.surfaceElevated, borderColor: theme.border, maxHeight: '85%' }]}>
            <View style={styles.rowBetween}>
              <Text style={[typography.h2, { color: theme.textPrimary }]}>Add Custom Client</Text>
              <Pressable onPress={() => setNewClientOpen(false)}>
                <X size={20} color={theme.textMuted} />
              </Pressable>
            </View>
            <TextInput
              value={ncBusiness}
              onChangeText={setNcBusiness}
              placeholder="Business / Client Name *"
              placeholderTextColor={theme.textMuted}
              style={[styles.input, typography.body, { color: theme.textPrimary, borderColor: theme.border, marginTop: spacing.sm }]}
            />
            <TextInput
              value={ncContact}
              onChangeText={setNcContact}
              placeholder="Contact Person *"
              placeholderTextColor={theme.textMuted}
              style={[styles.input, typography.body, { color: theme.textPrimary, borderColor: theme.border, marginTop: spacing.xs }]}
            />
            <TextInput
              value={ncMobile}
              onChangeText={setNcMobile}
              keyboardType="phone-pad"
              placeholder="Mobile Number *"
              placeholderTextColor={theme.textMuted}
              style={[styles.input, typography.body, { color: theme.textPrimary, borderColor: theme.border, marginTop: spacing.xs }]}
            />
            <TextInput
              value={ncEmail}
              onChangeText={setNcEmail}
              keyboardType="email-address"
              autoCapitalize="none"
              placeholder="Email (optional)"
              placeholderTextColor={theme.textMuted}
              style={[styles.input, typography.body, { color: theme.textPrimary, borderColor: theme.border, marginTop: spacing.xs }]}
            />
            <TextInput
              value={ncGst}
              onChangeText={setNcGst}
              autoCapitalize="characters"
              placeholder="GSTIN (optional)"
              placeholderTextColor={theme.textMuted}
              style={[styles.input, typography.body, { color: theme.textPrimary, borderColor: theme.border, marginTop: spacing.xs }]}
            />
            <TextInput
              value={ncAddress}
              onChangeText={setNcAddress}
              placeholder="Billing Address (optional)"
              placeholderTextColor={theme.textMuted}
              style={[styles.input, typography.body, { color: theme.textPrimary, borderColor: theme.border, marginTop: spacing.xs, marginBottom: spacing.md }]}
            />
            <PrimaryButton title="Save & Select Client" loading={savingClient} onPress={handleCreateInlineClient} />
            <View style={{ height: 24 }} />
          </ScrollView>
        </View>
      </Modal>
    </KeyboardAvoidingView>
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
  segmentRow: { flexDirection: 'row', gap: spacing.sm, marginBottom: spacing.sm },
  segmentBtn: { flex: 1, alignItems: 'center', paddingVertical: 8, borderRadius: radii.md, borderWidth: 1 },
  pickerScroll: { gap: spacing.sm, paddingVertical: spacing.sm },
  chip: { paddingHorizontal: spacing.md, paddingVertical: 7, borderRadius: radii.full, borderWidth: 1 },
  input: { borderWidth: 1, borderRadius: radii.md, paddingHorizontal: spacing.md, paddingVertical: spacing.sm },
  twoCol: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.sm },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  pickSvcBtn: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 10, paddingVertical: 6, borderRadius: radii.full },
  lineCard: { padding: spacing.md, borderRadius: radii.md, borderWidth: 1, marginTop: spacing.sm, gap: spacing.sm },
  fourCol: { flexDirection: 'row', gap: spacing.xs },
  miniInput: { borderWidth: 1, borderRadius: radii.sm, paddingHorizontal: 8, paddingVertical: 5, marginTop: 2 },
  customBuilder: { marginTop: spacing.md, paddingTop: spacing.md, borderTopWidth: 1, gap: spacing.sm },
  addCustomBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingVertical: 9, borderRadius: radii.md },
  summaryRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 },
  grandRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', borderTopWidth: 1, paddingTop: spacing.sm, marginTop: spacing.sm },
  modalBackdrop: { flex: 1, backgroundColor: 'rgba(6, 8, 18, 0.72)', justifyContent: 'flex-end' },
  modalSheet: { borderTopLeftRadius: radii.xl, borderTopRightRadius: radii.xl, borderWidth: 1, padding: spacing.xl, maxHeight: '78%' },
  svcPickCard: { paddingVertical: spacing.md, borderBottomWidth: 1, gap: 6 },
  pkgPickRow: { flexDirection: 'row', justifyContent: 'space-between', padding: spacing.sm, borderRadius: radii.sm },
  sectionHeaderRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  inlineAddBtn: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 10, paddingVertical: 6, borderRadius: radii.full },
  clientSelectBox: { borderWidth: 1, borderRadius: radii.md, paddingHorizontal: spacing.md, paddingVertical: spacing.md },
});
