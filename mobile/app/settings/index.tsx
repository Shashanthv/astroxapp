import React, { useEffect, useRef, useState } from 'react';
import {
  KeyboardAvoidingView,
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
import { ArrowLeft, GearSix, Palette, RocketLaunch, ShieldCheck } from 'phosphor-react-native';
import { ThemePreference, useAppTheme } from '../../src/theme/ThemeProvider';
import { radii, spacing, typography } from '../../src/theme/tokens';
import { secureStorage } from '../../src/storage/secureStorage';
import { useAuthStore } from '../../src/store/authStore';
import { PERMISSIONS } from '../../src/types/api';
import { ApiClientError } from '../../src/api/client';
import { reportsApi } from '../../src/api/reportsApi';
import { appUpdatesApi } from '../../src/api/appUpdatesApi';
import { GlassCard } from '../../src/components/ui/GlassCard';
import { PrimaryButton } from '../../src/components/ui/PrimaryButton';
import { StatusFeedbackBanner } from '../../src/components/ui/StatusFeedbackBanner';

const BRAND_PRESETS = [
  { name: 'AstroX Minimal Red', primary: '#18181B', accent: '#C40000' },
  { name: 'Pure Monochrome', primary: '#111111', accent: '#52525B' },
  { name: 'Crimson Bold', primary: '#C40000', accent: '#18181B' },
  { name: 'Cyber Indigo', primary: '#4F46E5', accent: '#06B6D4' },
];

export default function AppSettingsScreen() {
  const { theme, preference, setPreference, setBrandConfig } = useAppTheme();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const queryClient = useQueryClient();
  const hasPermission = useAuthStore((s) => s.hasPermission);

  const canManageSettings = hasPermission(PERMISSIONS.SETTINGS_MANAGE);
  const isAdmin = useAuthStore((s) => s.isAdmin());

  const [updVersionCode, setUpdVersionCode] = useState('2');
  const [updVersionName, setUpdVersionName] = useState('1.1.0');
  const [updApkUrl, setUpdApkUrl] = useState('');
  const [updNotes, setUpdNotes] = useState('');
  const [updForce, setUpdForce] = useState(true);
  const [publishingUpdate, setPublishingUpdate] = useState(false);
  const canViewAuditLogs = hasPermission(PERMISSIONS.ACTIVITY_LOGS_VIEW);

  const [companyName, setCompanyName] = useState('AstroX Digital Marketing');
  const [legalName, setLegalName] = useState('AstroX Digital Marketing');
  const [gstNumber, setGstNumber] = useState('');
  const [panNumber, setPanNumber] = useState('');
  const [stateCode, setStateCode] = useState('29');
  const [address, setAddress] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [bankName, setBankName] = useState('');
  const [bankAccountNumber, setBankAccountNumber] = useState('');
  const [ifscCode, setIfscCode] = useState('');
  const [upiId, setUpiId] = useState('');
  const [quotationPrefix, setQuotationPrefix] = useState('AX-QT');
  const [invoicePrefix, setInvoicePrefix] = useState('AX-INV');
  const [defaultInvoiceTerms, setDefaultInvoiceTerms] = useState('');
  const [primaryColor, setPrimaryColor] = useState(theme.brand.primary);
  const [accentColor, setAccentColor] = useState(theme.brand.accent);

  const [saving, setSaving] = useState(false);
  const [banner, setBanner] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const hydratedRef = useRef(false);

  const { data: companyData } = useQuery({
    queryKey: ['settings', 'company'],
    queryFn: () => reportsApi.getCompanySettings(),
  });

  useEffect(() => {
    if (!companyData || hydratedRef.current) return;
    hydratedRef.current = true;
    setCompanyName(String(companyData.companyName ?? 'AstroX Digital Marketing'));
    setLegalName(String(companyData.legalName ?? 'AstroX Digital Marketing'));
    setGstNumber(companyData.gstNumber ? String(companyData.gstNumber) : '');
    setPanNumber(companyData.panNumber ? String(companyData.panNumber) : '');
    setStateCode(companyData.stateCode ? String(companyData.stateCode) : '');
    setAddress(companyData.address ? String(companyData.address) : '');
    setEmail(companyData.email ? String(companyData.email) : '');
    setPhone(companyData.phone ? String(companyData.phone) : '');
    setBankName(companyData.bankName ? String(companyData.bankName) : '');
    setBankAccountNumber(companyData.bankAccountNumber ? String(companyData.bankAccountNumber) : '');
    setIfscCode(companyData.ifscCode ? String(companyData.ifscCode) : '');
    setUpiId(companyData.upiId ? String(companyData.upiId) : '');
    setQuotationPrefix(String(companyData.quotationPrefix ?? 'AX-QT'));
    setInvoicePrefix(String(companyData.invoicePrefix ?? 'AX-INV'));
    setDefaultInvoiceTerms(companyData.defaultInvoiceTerms ? String(companyData.defaultInvoiceTerms) : '');
    const pCol = companyData.brandPrimaryColor ? String(companyData.brandPrimaryColor) : '#18181B';
    const aCol = companyData.brandAccentColor ? String(companyData.brandAccentColor) : '#C40000';
    setPrimaryColor(pCol);
    setAccentColor(aCol);
    setBrandConfig({ primary: pCol, accent: aCol });
  }, [companyData, setBrandConfig]);

  const handleSaveCompany = async () => {
    if (!companyName.trim() || !legalName.trim()) {
      setBanner({ type: 'error', message: 'Company Name and Legal Name are required.' });
      return;
    }
    setSaving(true);
    setBanner(null);
    try {
      await reportsApi.updateCompanySettings({
        companyName: companyName.trim(),
        legalName: legalName.trim(),
        gstNumber: gstNumber.trim() || null,
        panNumber: panNumber.trim() || null,
        stateCode: stateCode.trim() || null,
        address: address.trim() || null,
        email: email.trim() || null,
        phone: phone.trim() || null,
        bankName: bankName.trim() || null,
        bankAccountNumber: bankAccountNumber.trim() || null,
        ifscCode: ifscCode.trim() || null,
        upiId: upiId.trim() || null,
        quotationPrefix: quotationPrefix.trim() || 'AX-QT',
        invoicePrefix: invoicePrefix.trim() || 'AX-INV',
        defaultInvoiceTerms: defaultInvoiceTerms.trim() || null,
        brandPrimaryColor: primaryColor.trim() || '#6C47FF',
        brandAccentColor: accentColor.trim() || '#00D2FF',
      });
      setBrandConfig({
        primary: primaryColor.trim() || '#6C47FF',
        accent: accentColor.trim() || '#00D2FF',
      });
      await queryClient.invalidateQueries({ queryKey: ['settings', 'company'] });
      setBanner({ type: 'success', message: 'Company settings and central theme updated.' });
    } catch (err) {
      setBanner({
        type: 'error',
        message: err instanceof ApiClientError ? err.message : 'Unable to save settings.',
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: theme.background }}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
    >
      <View style={[styles.header, { paddingTop: Math.max(insets.top, spacing.md) + 8 }]}>
        <Pressable
          onPress={() => router.back()}
          style={[styles.iconBtn, { backgroundColor: theme.surface, borderColor: theme.border }]}
        >
          <ArrowLeft size={20} color={theme.textPrimary} />
        </Pressable>
        <View style={{ flex: 1 }}>
          <Text style={[typography.h1, { color: theme.textPrimary }]}>Settings</Text>
          <Text style={[typography.caption, { color: theme.textMuted }]}>
            Theme, branding, GST & security logs
          </Text>
        </View>
        <GearSix size={22} color={theme.brand.primary} weight="duotone" />
      </View>

      <ScrollView contentContainerStyle={styles.content}>
        {banner ? (
          <View style={{ marginBottom: spacing.md }}>
            <StatusFeedbackBanner variant={banner.type} message={banner.message} />
          </View>
        ) : null}

        <GlassCard style={{ marginBottom: spacing.md }}>
          <Text style={[typography.h3, { color: theme.textPrimary, marginBottom: spacing.sm }]}>
            Theme Mode
          </Text>
          <View style={styles.themeRow}>
            {(['dark', 'light', 'system'] as ThemePreference[]).map((pref) => {
              const active = preference === pref;
              return (
                <Pressable
                  key={pref}
                  onPress={async () => {
                    setPreference(pref);
                    await secureStorage.saveThemePreference(pref);
                  }}
                  style={[
                    styles.themeChip,
                    {
                      backgroundColor: active ? theme.brand.primary : theme.surfaceMuted,
                      borderColor: active ? theme.brand.primary : theme.border,
                    },
                  ]}
                >
                  <Text
                    style={[
                      typography.caption,
                      { color: active ? '#FFFFFF' : theme.textSecondary, textTransform: 'capitalize' },
                    ]}
                  >
                    {pref}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </GlassCard>

        {canViewAuditLogs ? (
          <Pressable onPress={() => router.push('/settings/activity-logs')} style={{ marginBottom: spacing.md }}>
            <GlassCard style={styles.auditCard}>
              <ShieldCheck size={24} color={theme.brand.primary} weight="duotone" />
              <View style={{ flex: 1 }}>
                <Text style={[typography.h3, { color: theme.textPrimary }]}>Security & Activity Logs</Text>
                <Text style={[typography.caption, { color: theme.textMuted }]}>
                  Inspect logins, RBAC changes, financial edits & file audits
                </Text>
              </View>
            </GlassCard>
          </Pressable>
        ) : null}

        <GlassCard style={{ marginBottom: spacing.md }}>
          <View style={styles.brandHead}>
            <Palette size={20} color={theme.brand.primary} weight="duotone" />
            <Text style={[typography.h3, { color: theme.textPrimary }]}>
              Central Brand Palette
            </Text>
          </View>

          <View style={styles.presetGrid}>
            {BRAND_PRESETS.map((p) => {
              const isSelected =
                primaryColor.trim().toLowerCase() === p.primary.toLowerCase() &&
                accentColor.trim().toLowerCase() === p.accent.toLowerCase();
              return (
                <Pressable
                  key={p.name}
                  disabled={!canManageSettings}
                  onPress={() => {
                    setPrimaryColor(p.primary);
                    setAccentColor(p.accent);
                    setBrandConfig({ primary: p.primary, accent: p.accent });
                  }}
                  style={[
                    styles.presetChip,
                    {
                      backgroundColor: isSelected ? theme.brand.primarySoft : theme.surfaceMuted,
                      borderColor: isSelected ? theme.brand.primary : theme.border,
                    },
                  ]}
                >
                  <View style={[styles.swatch, { backgroundColor: p.primary }]} />
                  <View style={[styles.swatch, { backgroundColor: p.accent }]} />
                  <Text style={[typography.caption, { color: theme.textPrimary }]}>{p.name}</Text>
                </Pressable>
              );
            })}
          </View>

          <View style={styles.twoCol}>
            <View style={{ flex: 1 }}>
              <Text style={[typography.caption, { color: theme.textSecondary }]}>Primary Hex</Text>
              <TextInput
                editable={canManageSettings}
                value={primaryColor}
                onChangeText={(val) => {
                  setPrimaryColor(val);
                  if (/^#[0-9a-fA-F]{6}$/.test(val.trim())) {
                    setBrandConfig({ primary: val.trim() });
                  }
                }}
                style={[styles.input, { color: theme.textPrimary, borderColor: theme.border, backgroundColor: theme.surfaceMuted }]}
              />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[typography.caption, { color: theme.textSecondary }]}>Accent Hex</Text>
              <TextInput
                editable={canManageSettings}
                value={accentColor}
                onChangeText={(val) => {
                  setAccentColor(val);
                  if (/^#[0-9a-fA-F]{6}$/.test(val.trim())) {
                    setBrandConfig({ accent: val.trim() });
                  }
                }}
                style={[styles.input, { color: theme.textPrimary, borderColor: theme.border, backgroundColor: theme.surfaceMuted }]}
              />
            </View>
          </View>

          {canManageSettings ? (
            <View style={{ marginTop: spacing.md }}>
              <PrimaryButton title="Apply & Save Palette" loading={saving} onPress={handleSaveCompany} />
            </View>
          ) : null}
        </GlassCard>

        <GlassCard style={{ marginBottom: spacing.lg }}>
          <Text style={[typography.h3, { color: theme.textPrimary, marginBottom: spacing.sm }]}>
            Company, GST & Billing Profile
          </Text>

          {[
            { label: 'Company Name *', val: companyName, set: setCompanyName },
            { label: 'Legal Name *', val: legalName, set: setLegalName },
            { label: 'GSTIN', val: gstNumber, set: setGstNumber },
            { label: 'PAN Number', val: panNumber, set: setPanNumber },
            { label: 'State Code (GST)', val: stateCode, set: setStateCode },
            { label: 'Business Address', val: address, set: setAddress },
            { label: 'Billing Email', val: email, set: setEmail },
            { label: 'Phone', val: phone, set: setPhone },
            { label: 'Bank Name', val: bankName, set: setBankName },
            { label: 'Bank Account #', val: bankAccountNumber, set: setBankAccountNumber },
            { label: 'IFSC Code', val: ifscCode, set: setIfscCode },
            { label: 'UPI ID', val: upiId, set: setUpiId },
            { label: 'Quotation Prefix', val: quotationPrefix, set: setQuotationPrefix },
            { label: 'Invoice Prefix', val: invoicePrefix, set: setInvoicePrefix },
            { label: 'Default Invoice Terms', val: defaultInvoiceTerms, set: setDefaultInvoiceTerms },
          ].map((f) => (
            <View key={f.label} style={{ marginBottom: spacing.sm }}>
              <Text style={[typography.caption, { color: theme.textSecondary }]}>{f.label}</Text>
              <TextInput
                editable={canManageSettings}
                value={f.val}
                onChangeText={f.set}
                style={[styles.input, { color: theme.textPrimary, borderColor: theme.border, backgroundColor: theme.surfaceMuted }]}
              />
            </View>
          ))}

          {canManageSettings ? (
            <PrimaryButton title="Save Company Settings" loading={saving} onPress={handleSaveCompany} />
          ) : (
            <Text style={[typography.caption, { color: theme.textMuted }]}>
              Only Administrators with Settings permissions can modify company billing settings.
            </Text>
          )}
        </GlassCard>

        {isAdmin ? (
          <GlassCard style={{ marginBottom: spacing.md }}>
            <View style={styles.brandHead}>
              <RocketLaunch size={20} color={theme.brand.accent} weight="duotone" />
              <Text style={[typography.h3, { color: theme.textPrimary }]}>
                Publish App Update (OTA APK)
              </Text>
            </View>
            <Text style={[typography.caption, { color: theme.textMuted, marginBottom: spacing.sm }]}>
              Employees automatically see a compulsory update popup on app open and receive an in-app notification.
            </Text>

            <View style={styles.twoCol}>
              <View style={{ flex: 1 }}>
                <Text style={[typography.caption, { color: theme.textSecondary }]}>Version Name</Text>
                <TextInput
                  value={updVersionName}
                  onChangeText={setUpdVersionName}
                  placeholder="1.1.0"
                  placeholderTextColor={theme.textMuted}
                  style={[styles.input, { color: theme.textPrimary, borderColor: theme.border, backgroundColor: theme.surfaceMuted }]}
                />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[typography.caption, { color: theme.textSecondary }]}>Build Code</Text>
                <TextInput
                  value={updVersionCode}
                  onChangeText={setUpdVersionCode}
                  keyboardType="numeric"
                  placeholder="2"
                  placeholderTextColor={theme.textMuted}
                  style={[styles.input, { color: theme.textPrimary, borderColor: theme.border, backgroundColor: theme.surfaceMuted }]}
                />
              </View>
            </View>

            <Text style={[typography.caption, { color: theme.textSecondary }]}>APK Direct Download URL *</Text>
            <TextInput
              value={updApkUrl}
              onChangeText={setUpdApkUrl}
              autoCapitalize="none"
              placeholder="https://github.com/.../AstroX-Business-Suite.apk"
              placeholderTextColor={theme.textMuted}
              style={[styles.input, { color: theme.textPrimary, borderColor: theme.border, backgroundColor: theme.surfaceMuted }]}
            />

            <Text style={[typography.caption, { color: theme.textSecondary }]}>Release Notes</Text>
            <TextInput
              value={updNotes}
              onChangeText={setUpdNotes}
              multiline
              placeholder="What's new in this version..."
              placeholderTextColor={theme.textMuted}
              style={[styles.input, { minHeight: 60, textAlignVertical: 'top', color: theme.textPrimary, borderColor: theme.border, backgroundColor: theme.surfaceMuted }]}
            />

            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: spacing.md }}>
              <Text style={[typography.bodyMedium, { color: theme.textPrimary }]}>Compulsory (Force Update)</Text>
              <Switch value={updForce} onValueChange={setUpdForce} />
            </View>

            <PrimaryButton
              title="Publish Update & Notify Team"
              loading={publishingUpdate}
              onPress={async () => {
                const code = Number(updVersionCode);
                if (!updVersionName.trim() || !updApkUrl.trim() || Number.isNaN(code) || code < 1) {
                  setBanner({ type: 'error', message: 'Enter valid Version Name, Build Code, and APK URL.' });
                  return;
                }
                setPublishingUpdate(true);
                setBanner(null);
                try {
                  const res = await appUpdatesApi.publish({
                    versionCode: code,
                    versionName: updVersionName.trim(),
                    minSupportedVersionCode: updForce ? code : 1,
                    apkDownloadUrl: updApkUrl.trim(),
                    releaseNotes: updNotes.trim() || null,
                    forceUpdate: updForce,
                  });
                  setBanner({
                    type: 'success',
                    message: `Update v${res.versionName} published! Notified ${res.notifiedUsers ?? 0} team members.`,
                  });
                } catch (err) {
                  setBanner({
                    type: 'error',
                    message: err instanceof ApiClientError ? err.message : 'Unable to publish update.',
                  });
                } finally {
                  setPublishingUpdate(false);
                }
              }}
            />
          </GlassCard>
        ) : null}
      </ScrollView>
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
  themeRow: { flexDirection: 'row', gap: spacing.xs },
  themeChip: {
    flex: 1,
    height: 36,
    borderRadius: radii.md,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  auditCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  brandHead: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: spacing.sm },
  presetGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs, marginBottom: spacing.sm },
  presetChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
    borderRadius: radii.full,
    borderWidth: 1,
  },
  swatch: { width: 12, height: 12, borderRadius: 6 },
  twoCol: { flexDirection: 'row', gap: spacing.sm },
  input: {
    marginTop: 4,
    borderRadius: radii.md,
    borderWidth: 1,
    paddingHorizontal: spacing.md,
    height: 42,
    fontSize: 14,
  },
});
