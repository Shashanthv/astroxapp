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
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, Package, Plus, Trash, X } from 'phosphor-react-native';
import { useAppTheme } from '../../src/theme/ThemeProvider';
import { radii, spacing, typography } from '../../src/theme/tokens';
import { commercialApi } from '../../src/api/commercialApi';
import { crmApi } from '../../src/api/crmApi';
import { ApiClientError } from '../../src/api/client';
import { SaveInvoiceItemPayload, ServiceDto } from '../../src/types/commercial';
import { GlassCard } from '../../src/components/ui/GlassCard';
import { PrimaryButton } from '../../src/components/ui/PrimaryButton';
import { StatusFeedbackBanner } from '../../src/components/ui/StatusFeedbackBanner';
import { DatePickerField } from '../../src/components/ui/DatePickerField';
import { secureStorage } from '../../src/storage/secureStorage';

export default function CreateInvoiceScreen() {
  const { invoiceId: rawInvoiceId } = useLocalSearchParams<{ invoiceId?: string }>();
  const editingInvoiceId = typeof rawInvoiceId === 'string' && rawInvoiceId ? rawInvoiceId : null;
  const { theme } = useAppTheme();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const queryClient = useQueryClient();

  const today = new Date().toISOString().slice(0, 10);
  const dueDefault = new Date(Date.now() + 15 * 86400_000).toISOString().slice(0, 10);

  const [clientId, setClientId] = useState<string>('');
  const [invoiceDate, setInvoiceDate] = useState(today);
  const [dueDate, setDueDate] = useState(dueDefault);
  const [placeOfSupply, setPlaceOfSupply] = useState('29');
  const [isInterState, setIsInterState] = useState(false);
  const [gstEnabled, setGstEnabled] = useState(true);
  const [paymentInstructions, setPaymentInstructions] = useState('NEFT / RTGS / UPI');
  const [notes, setNotes] = useState('');
  const [items, setItems] = useState<SaveInvoiceItemPayload[]>([]);

  const [pickerOpen, setPickerOpen] = useState(false);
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
  const [customName, setCustomName] = useState('');
  const [customPrice, setCustomPrice] = useState('');
  const [customGst, setCustomGst] = useState('18');
  const [panoCount, setPanoCount] = useState('10');
  const [panoRate, setPanoRate] = useState('500');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    secureStorage.getPanoRate().then((r) => setPanoRate(String(r))).catch(() => undefined);
  }, []);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const { data: existingInvoice } = useQuery({
    queryKey: ['invoices', 'detail', editingInvoiceId],
    queryFn: () => commercialApi.getInvoice(editingInvoiceId!),
    enabled: Boolean(editingInvoiceId),
  });

  useEffect(() => {
    if (!existingInvoice) return;
    setClientId(existingInvoice.clientId);
    setInvoiceDate(existingInvoice.invoiceDate);
    setDueDate(existingInvoice.dueDate);
    setPlaceOfSupply(existingInvoice.placeOfSupplyStateCode ?? '29');
    setIsInterState(existingInvoice.isInterState);
    setPaymentInstructions(existingInvoice.paymentInstructions ?? 'NEFT / RTGS / UPI');
    setNotes(existingInvoice.notes ?? '');
    setGstEnabled(existingInvoice.items.some((i) => i.gstPercentage > 0));
    setItems(
      existingInvoice.items.map((i) => ({
        serviceId: i.serviceId,
        itemName: i.itemName,
        description: i.description,
        hsnSacCode: i.hsnSacCode,
        quantity: i.quantity,
        unitPrice: i.unitPrice,
        discountAmount: i.discountAmount,
        gstPercentage: i.gstPercentage,
      }))
    );
  }, [existingInvoice]);

  const { data: clientsData } = useQuery({
    queryKey: ['clients', 'invoice-picker'],
    queryFn: () => crmApi.listClients({ pageSize: 60 }),
  });

  const selectedClient = useMemo(
    () => (clientsData?.items ?? []).find((c) => c.id === clientId) ?? null,
    [clientsData?.items, clientId]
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
      setClientId(created.id);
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

  const { data: services } = useQuery({
    queryKey: ['services', { activeOnly: true }],
    queryFn: () => commercialApi.listServices({ activeOnly: true }),
  });

  const totals = useMemo(() => {
    let taxable = 0;
    let tax = 0;
    for (const i of items) {
      const gross = i.quantity * i.unitPrice;
      const net = Math.max(0, gross - i.discountAmount);
      taxable += net;
      tax += gstEnabled ? net * (i.gstPercentage / 100) : 0;
    }
    return {
      taxable,
      cgst: isInterState ? 0 : tax / 2,
      sgst: isInterState ? 0 : tax / 2,
      igst: isInterState ? tax : 0,
      total: taxable + tax,
    };
  }, [items, isInterState, gstEnabled]);

  const addServiceItem = (svc: ServiceDto) => {
    setItems((prev) => [
      ...prev,
      {
        serviceId: svc.id,
        itemName: svc.name,
        description: svc.shortDescription,
        hsnSacCode: '998361',
        quantity: 1,
        unitPrice: svc.basePrice,
        discountAmount: 0,
        gstPercentage: svc.gstPercentage,
      },
    ]);
    setPickerOpen(false);
  };

  const addCustomItem = () => {
    const price = Number(customPrice);
    if (!customName.trim() || Number.isNaN(price) || price < 0) return;
    setItems((prev) => [
      ...prev,
      {
        itemName: customName.trim(),
        hsnSacCode: '998361',
        quantity: 1,
        unitPrice: price,
        discountAmount: 0,
        gstPercentage: Number(customGst || '18'),
      },
    ]);
    setCustomName('');
    setCustomPrice('');
  };

  const handleSaveDraft = async () => {
    setErrorMessage(null);
    if (!clientId) {
      setErrorMessage('Select a client first.');
      return;
    }
    if (items.length === 0) {
      setErrorMessage('Add at least one invoice line item.');
      return;
    }

    setBusy(true);
    try {
      const payload = {
        invoiceDate,
        dueDate,
        clientId,
        placeOfSupplyStateCode: placeOfSupply.trim() || null,
        isInterStateOverride: isInterState,
        paymentInstructions,
        notes: notes.trim() || null,
        items: items.map((i) => ({
          ...i,
          gstPercentage: gstEnabled ? i.gstPercentage : 0,
        })),
      };
      const saved = editingInvoiceId
        ? await commercialApi.updateInvoiceDraft(editingInvoiceId, payload)
        : await commercialApi.createInvoiceDraft(payload);
      await queryClient.invalidateQueries({ queryKey: ['invoices'] });
      await queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      router.replace(`/invoices/${saved.id}`);
    } catch (err) {
      setErrorMessage(err instanceof ApiClientError ? err.message : 'Unable to save invoice.');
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
          <Text style={[typography.h1, { color: theme.textPrimary }]}>New GST Invoice</Text>
        </View>

        {errorMessage ? (
          <View style={{ marginBottom: spacing.md }}>
            <StatusFeedbackBanner variant="error" message={errorMessage} />
          </View>
        ) : null}

        <GlassCard style={{ marginBottom: spacing.md }}>
          <View style={styles.sectionHeaderRow}>
            <Text style={[typography.h3, { color: theme.textPrimary }]}>
              Client & GST Details
            </Text>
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
              {selectedClient ? `${selectedClient.businessName} (${selectedClient.contactPerson})` : 'Tap to select existing client...'}
            </Text>
          </Pressable>

          <View style={styles.twoCol}>
            <DatePickerField label="INVOICE DATE" value={invoiceDate} onChange={setInvoiceDate} />
            <DatePickerField label="DUE DATE" value={dueDate} onChange={setDueDate} />
          </View>

          <View style={[styles.twoCol, { alignItems: 'center', marginTop: spacing.md }]}>
            <View style={{ flex: 1 }}>
              <Text style={[typography.micro, { color: theme.textMuted }]}>STATE CODE</Text>
              <TextInput
                value={placeOfSupply}
                onChangeText={setPlaceOfSupply}
                placeholder="29"
                style={[styles.input, typography.body, { color: theme.textPrimary, borderColor: theme.border }]}
              />
            </View>
            <View style={styles.switchBox}>
              <Text style={[typography.caption, { color: theme.textPrimary }]}>Enable GST</Text>
              <Switch
                value={gstEnabled}
                onValueChange={setGstEnabled}
                trackColor={{ false: theme.border, true: theme.brand.primary }}
              />
            </View>
            {gstEnabled ? (
              <View style={styles.switchBox}>
                <Text style={[typography.caption, { color: theme.textPrimary }]}>Inter-State</Text>
                <Switch
                  value={isInterState}
                  onValueChange={setIsInterState}
                  trackColor={{ false: theme.border, true: theme.brand.primary }}
                />
              </View>
            ) : null}
          </View>
        </GlassCard>

        <GlassCard style={{ marginBottom: spacing.md }}>
          <View style={styles.rowBetween}>
            <Text style={[typography.h3, { color: theme.textPrimary }]}>Items ({items.length})</Text>
            <Pressable
              onPress={() => setPickerOpen(true)}
              style={[styles.pickBtn, { backgroundColor: theme.brand.primarySoft }]}
            >
              <Package size={15} color={theme.brand.primary} weight="bold" />
              <Text style={[typography.caption, { color: theme.brand.primary }]}>From Services</Text>
            </Pressable>
          </View>

          {items.map((item, idx) => (
            <View
              key={`${item.itemName}-${idx}`}
              style={[styles.lineCard, { backgroundColor: theme.surfaceMuted, borderColor: theme.borderSubtle }]}
            >
              <View style={styles.rowBetween}>
                <Text style={[typography.bodyMedium, { color: theme.textPrimary, flex: 1 }]}>{item.itemName}</Text>
                <Pressable onPress={() => setItems((prev) => prev.filter((_, i) => i !== idx))}>
                  <Trash size={17} color={theme.danger} />
                </Pressable>
              </View>
              <Text style={[typography.caption, { color: theme.textSecondary }]}>
                Qty {item.quantity} × ₹{Math.round(item.unitPrice).toLocaleString('en-IN')} • GST {item.gstPercentage}% • SAC{' '}
                {item.hsnSacCode ?? '998361'}
              </Text>
            </View>
          ))}

          {/* Street View Auto Pano Calculator */}
          <View style={[styles.customBox, { borderTopColor: theme.border }]}>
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
                    hsnSacCode: '998361',
                    quantity: cnt,
                    unitPrice: rt,
                    discountAmount: 0,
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

          <View style={[styles.customBox, { borderTopColor: theme.border }]}>
            <TextInput
              value={customName}
              onChangeText={setCustomName}
              placeholder="Custom service / item name"
              placeholderTextColor={theme.textMuted}
              style={[styles.input, typography.body, { color: theme.textPrimary, borderColor: theme.border }]}
            />
            <View style={styles.twoCol}>
              <TextInput
                value={customPrice}
                onChangeText={setCustomPrice}
                placeholder="Rate (₹)"
                placeholderTextColor={theme.textMuted}
                keyboardType="numeric"
                style={[styles.input, { flex: 1 }, typography.body, { color: theme.textPrimary, borderColor: theme.border }]}
              />
              <TextInput
                value={customGst}
                onChangeText={setCustomGst}
                placeholder="GST %"
                placeholderTextColor={theme.textMuted}
                keyboardType="numeric"
                style={[styles.input, { width: 90 }, typography.body, { color: theme.textPrimary, borderColor: theme.border }]}
              />
            </View>
            <Pressable onPress={addCustomItem} style={[styles.addCustomBtn, { backgroundColor: theme.brand.accentSoft }]}>
              <Plus size={15} color={theme.brand.accent} weight="bold" />
              <Text style={[typography.caption, { color: theme.brand.accent }]}>Add Line Item</Text>
            </Pressable>
          </View>
        </GlassCard>

        <GlassCard>
          <View style={styles.rowBetween}>
            <Text style={[typography.body, { color: theme.textSecondary }]}>Taxable Amount</Text>
            <Text style={[typography.bodyMedium, { color: theme.textPrimary }]}>
              ₹{Math.round(totals.taxable).toLocaleString('en-IN')}
            </Text>
          </View>
          {isInterState ? (
            <View style={styles.rowBetween}>
              <Text style={[typography.body, { color: theme.textSecondary }]}>IGST</Text>
              <Text style={[typography.bodyMedium, { color: theme.textPrimary }]}>
                ₹{Math.round(totals.igst).toLocaleString('en-IN')}
              </Text>
            </View>
          ) : (
            <>
              <View style={styles.rowBetween}>
                <Text style={[typography.body, { color: theme.textSecondary }]}>CGST</Text>
                <Text style={[typography.bodyMedium, { color: theme.textPrimary }]}>
                  ₹{Math.round(totals.cgst).toLocaleString('en-IN')}
                </Text>
              </View>
              <View style={styles.rowBetween}>
                <Text style={[typography.body, { color: theme.textSecondary }]}>SGST</Text>
                <Text style={[typography.bodyMedium, { color: theme.textPrimary }]}>
                  ₹{Math.round(totals.sgst).toLocaleString('en-IN')}
                </Text>
              </View>
            </>
          )}
          <View style={[styles.rowBetween, { borderTopWidth: 1, borderTopColor: theme.border, paddingTop: 8, marginTop: 6, marginBottom: spacing.md }]}>
            <Text style={[typography.h2, { color: theme.textPrimary }]}>Total Invoice</Text>
            <Text style={[typography.h2, { color: theme.success }]}>
              ₹{Math.round(totals.total).toLocaleString('en-IN')}
            </Text>
          </View>

          <TextInput
            value={paymentInstructions}
            onChangeText={setPaymentInstructions}
            placeholder="Payment instructions"
            placeholderTextColor={theme.textMuted}
            style={[styles.input, { marginBottom: spacing.sm }, typography.body, { color: theme.textPrimary, borderColor: theme.border }]}
          />
          <TextInput
            value={notes}
            onChangeText={setNotes}
            placeholder="Notes (optional)"
            placeholderTextColor={theme.textMuted}
            style={[styles.input, { marginBottom: spacing.md }, typography.body, { color: theme.textPrimary, borderColor: theme.border }]}
          />

          <PrimaryButton title="Save Draft Invoice" onPress={handleSaveDraft} loading={busy} />
        </GlassCard>
      </ScrollView>

      <Modal visible={pickerOpen} transparent animationType="slide" onRequestClose={() => setPickerOpen(false)}>
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalSheet, { backgroundColor: theme.surfaceElevated, borderColor: theme.border }]}>
            <View style={styles.rowBetween}>
              <Text style={[typography.h2, { color: theme.textPrimary }]}>Pick Service</Text>
              <Pressable onPress={() => setPickerOpen(false)}>
                <X size={20} color={theme.textMuted} />
              </Pressable>
            </View>
            <ScrollView style={{ marginTop: spacing.md }}>
              {(services ?? []).map((svc) => (
                <Pressable
                  key={svc.id}
                  onPress={() => addServiceItem(svc)}
                  style={[styles.svcRow, { borderColor: theme.borderSubtle }]}
                >
                  <Text style={[typography.h3, { color: theme.textPrimary }]}>{svc.name}</Text>
                  <Text style={[typography.caption, { color: theme.brand.accent }]}>
                    ₹{Math.round(svc.basePrice).toLocaleString('en-IN')} • GST {svc.gstPercentage}%
                  </Text>
                </Pressable>
              ))}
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
                    setClientId(c.id);
                    setClientPickerOpen(false);
                  }}
                  style={[styles.svcRow, { borderColor: theme.borderSubtle }]}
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
              style={[styles.input, typography.body, { color: theme.textPrimary, borderColor: theme.border }]}
            />
            <TextInput
              value={ncMobile}
              onChangeText={setNcMobile}
              keyboardType="phone-pad"
              placeholder="Mobile Number *"
              placeholderTextColor={theme.textMuted}
              style={[styles.input, typography.body, { color: theme.textPrimary, borderColor: theme.border }]}
            />
            <TextInput
              value={ncEmail}
              onChangeText={setNcEmail}
              keyboardType="email-address"
              autoCapitalize="none"
              placeholder="Email (optional)"
              placeholderTextColor={theme.textMuted}
              style={[styles.input, typography.body, { color: theme.textPrimary, borderColor: theme.border }]}
            />
            <TextInput
              value={ncGst}
              onChangeText={setNcGst}
              autoCapitalize="characters"
              placeholder="GSTIN (optional)"
              placeholderTextColor={theme.textMuted}
              style={[styles.input, typography.body, { color: theme.textPrimary, borderColor: theme.border }]}
            />
            <TextInput
              value={ncAddress}
              onChangeText={setNcAddress}
              placeholder="Billing Address (optional)"
              placeholderTextColor={theme.textMuted}
              style={[styles.input, typography.body, { color: theme.textPrimary, borderColor: theme.border, marginBottom: spacing.md }]}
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
  sectionHeaderRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: spacing.sm },
  inlineAddBtn: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 10, paddingVertical: 6, borderRadius: radii.full },
  clientSelectBox: { borderWidth: 1, borderRadius: radii.md, paddingHorizontal: spacing.md, paddingVertical: spacing.md },
  chipRow: { gap: spacing.sm, paddingBottom: spacing.sm },
  chip: { paddingHorizontal: spacing.md, paddingVertical: 7, borderRadius: radii.full, borderWidth: 1 },
  twoCol: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.sm },
  input: { borderWidth: 1, borderRadius: radii.md, paddingHorizontal: spacing.md, paddingVertical: spacing.sm, marginTop: 4 },
  switchBox: { flex: 1, alignItems: 'flex-end', justifyContent: 'center', gap: 4 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 },
  pickBtn: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 10, paddingVertical: 6, borderRadius: radii.full },
  lineCard: { padding: spacing.md, borderRadius: radii.md, borderWidth: 1, marginTop: spacing.sm },
  customBox: { marginTop: spacing.md, paddingTop: spacing.md, borderTopWidth: 1, gap: spacing.xs },
  addCustomBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingVertical: 9, borderRadius: radii.md, marginTop: spacing.xs },
  modalBackdrop: { flex: 1, backgroundColor: 'rgba(6, 8, 18, 0.72)', justifyContent: 'flex-end' },
  modalSheet: { borderTopLeftRadius: radii.xl, borderTopRightRadius: radii.xl, borderWidth: 1, padding: spacing.xl, maxHeight: '75%' },
  svcRow: { paddingVertical: spacing.md, borderBottomWidth: 1 },
});
