import React, { useEffect, useState } from 'react';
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
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { zodResolver } from '@hookform/resolvers/zod';
import { ArrowLeft, Plus, Trash } from 'phosphor-react-native';
import { useAppTheme } from '../../src/theme/ThemeProvider';
import { radii, spacing, typography } from '../../src/theme/tokens';
import {
  BillingFrequencyType,
  PricingModelType,
  SaveServicePackagePayload,
} from '../../src/types/commercial';
import { commercialApi } from '../../src/api/commercialApi';
import { ApiClientError } from '../../src/api/client';
import { FormField } from '../../src/components/ui/FormField';
import { PrimaryButton } from '../../src/components/ui/PrimaryButton';
import { StatusFeedbackBanner } from '../../src/components/ui/StatusFeedbackBanner';

const schema = z.object({
  name: z.string().trim().min(2, 'Service name is required.'),
  category: z.string().trim().min(2, 'Category is required.'),
  shortDescription: z.string().trim().min(4, 'Short description is required.'),
  basePrice: z.string().min(1, 'Base price is required.'),
  discountPercentage: z.string(),
  gstPercentage: z.string(),
  serviceDuration: z.string().optional(),
  deliverables: z.string().optional(),
  termsAndConditions: z.string().optional(),
});

type Values = z.infer<typeof schema>;

export default function CreateServiceScreen() {
  const { serviceId } = useLocalSearchParams<{ serviceId?: string }>();
  const editingId = typeof serviceId === 'string' && serviceId ? serviceId : null;
  const { theme } = useAppTheme();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const queryClient = useQueryClient();

  const [pricingModel, setPricingModel] = useState<PricingModelType>('Monthly');
  const [billingFreq, setBillingFreq] = useState<BillingFrequencyType>('Monthly');
  const [gstEnabled, setGstEnabled] = useState(true);
  const [packages, setPackages] = useState<SaveServicePackagePayload[]>([]);
  const [pkgName, setPkgName] = useState('');
  const [pkgPrice, setPkgPrice] = useState('');
  const [pkgDesc, setPkgDesc] = useState('');
  const [pkgBillingFreq, setPkgBillingFreq] = useState<BillingFrequencyType>('Monthly');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const { data: existingService } = useQuery({
    queryKey: ['services', 'detail', editingId],
    queryFn: () => commercialApi.getService(editingId!),
    enabled: Boolean(editingId),
  });

  const {
    control,
    handleSubmit,
    reset,
    formState: { isSubmitting },
  } = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: {
      name: '',
      category: '',
      shortDescription: '',
      basePrice: '',
      discountPercentage: '0',
      gstPercentage: '18',
      serviceDuration: '',
      deliverables: '',
      termsAndConditions: '',
    },
  });

  useEffect(() => {
    if (!existingService) return;
    reset({
      name: existingService.name,
      category: existingService.category,
      shortDescription: existingService.shortDescription,
      basePrice: String(existingService.basePrice),
      discountPercentage: String(existingService.discountPercentage),
      gstPercentage: String(existingService.gstPercentage || 18),
      serviceDuration: existingService.serviceDuration ?? '',
      deliverables: existingService.deliverables ?? '',
      termsAndConditions: existingService.termsAndConditions ?? '',
    });
    setPricingModel(existingService.pricingModel as PricingModelType);
    setBillingFreq(existingService.billingFrequency as BillingFrequencyType);
    setGstEnabled(existingService.gstPercentage > 0);
    setPackages(
      existingService.packages.map((p, idx) => ({
        packageName: p.packageName,
        description: p.description,
        price: p.price,
        discountPercentage: p.discountPercentage,
        billingFrequency: p.billingFrequency as BillingFrequencyType,
        duration: p.duration,
        deliverables: p.deliverables,
        isActive: p.isActive,
        displayOrder: p.displayOrder || idx + 1,
      }))
    );
  }, [existingService, reset]);

  const addPackage = () => {
    setErrorMessage(null);
    const price = Number(pkgPrice);
    if (!pkgName.trim()) {
      setErrorMessage('Enter a package name before tapping Add Package.');
      return;
    }
    if (pkgPrice.trim() === '' || Number.isNaN(price) || price < 0) {
      setErrorMessage('Enter a valid non-negative package price.');
      return;
    }
    setPackages((prev) => [
      ...prev,
      {
        packageName: pkgName.trim(),
        description: pkgDesc.trim() || null,
        price,
        discountPercentage: 0,
        billingFrequency: pkgBillingFreq,
        isActive: true,
        displayOrder: prev.length + 1,
      },
    ]);
    setPkgName('');
    setPkgPrice('');
    setPkgDesc('');
  };

  const onSubmit = async (values: Values) => {
    setErrorMessage(null);
    const basePrice = Number(values.basePrice);
    const discountPercentage = Number(values.discountPercentage || '0');
    const gstPercentage = gstEnabled ? Number(values.gstPercentage || '18') : 0;

    if (Number.isNaN(basePrice) || basePrice < 0) {
      setErrorMessage('Enter a valid base price.');
      return;
    }

    const finalPackages = [...packages];
    if (pkgName.trim() && pkgPrice.trim() !== '') {
      const pendingPrice = Number(pkgPrice);
      if (!Number.isNaN(pendingPrice) && pendingPrice >= 0) {
        finalPackages.push({
          packageName: pkgName.trim(),
          description: pkgDesc.trim() || null,
          price: pendingPrice,
          discountPercentage: 0,
          billingFrequency: pkgBillingFreq,
          isActive: true,
          displayOrder: finalPackages.length + 1,
        });
      }
    }

    const payload = {
      name: values.name,
      category: values.category,
      shortDescription: values.shortDescription,
      pricingModel,
      basePrice,
      discountPercentage,
      gstPercentage,
      billingFrequency: billingFreq,
      serviceDuration: values.serviceDuration || null,
      deliverables: values.deliverables || null,
      termsAndConditions: values.termsAndConditions || null,
      isActive: existingService?.isActive ?? true,
      packages: finalPackages,
    };

    try {
      if (editingId) {
        await commercialApi.updateService(editingId, payload);
      } else {
        await commercialApi.createService(payload);
      }
      await queryClient.invalidateQueries({ queryKey: ['services'] });
      router.back();
    } catch (err) {
      setErrorMessage(err instanceof ApiClientError ? err.message : 'Unable to save service.');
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
          { paddingTop: Math.max(insets.top, spacing.md) + 8, paddingBottom: 50 },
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
          <Text style={[typography.h1, { color: theme.textPrimary }]}>
            {editingId ? 'Edit Service' : 'New Service'}
          </Text>
        </View>

        {errorMessage ? (
          <View style={{ marginBottom: spacing.md }}>
            <StatusFeedbackBanner variant="error" message={errorMessage} />
          </View>
        ) : null}

        <View style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.border }]}>
          <FormField control={control} name="name" label="Service Name *" placeholder="e.g. SEO Services" />
          <FormField control={control} name="category" label="Category *" placeholder="e.g. Organic Growth" />
          <FormField
            control={control}
            name="shortDescription"
            label="Short Description *"
            placeholder="Technical SEO, content optimization & backlinks"
          />
          <FormField
            control={control}
            name="basePrice"
            label="Base Price (INR) *"
            placeholder="20000"
            keyboardType="numeric"
          />
          <View style={styles.gstRow}>
            <View style={{ flex: 1 }}>
              <Text style={[typography.bodyMedium, { color: theme.textPrimary }]}>Enable GST</Text>
              <Text style={[typography.caption, { color: theme.textMuted }]}>
                {gstEnabled ? 'GST percentage applies to this service' : 'No GST (0%) for this service'}
              </Text>
            </View>
            <Switch value={gstEnabled} onValueChange={setGstEnabled} />
          </View>
          <View style={styles.twoCol}>
            <View style={{ flex: 1 }}>
              <FormField
                control={control}
                name="discountPercentage"
                label="Default Disc %"
                keyboardType="numeric"
              />
            </View>
            {gstEnabled ? (
              <View style={{ flex: 1 }}>
                <FormField
                  control={control}
                  name="gstPercentage"
                  label="GST %"
                  keyboardType="numeric"
                />
              </View>
            ) : null}
          </View>

          <Text style={[typography.caption, { color: theme.textSecondary, marginBottom: 6 }]}>
            Pricing Model
          </Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
            {(['OneTime', 'Monthly', 'Yearly', 'PerCampaign', 'Custom'] as PricingModelType[]).map((pm) => {
              const active = pricingModel === pm;
              return (
                <Pressable
                  key={pm}
                  onPress={() => setPricingModel(pm)}
                  style={[
                    styles.chip,
                    {
                      backgroundColor: active ? theme.brand.primary : theme.surfaceElevated,
                      borderColor: active ? theme.brand.primary : theme.border,
                    },
                  ]}
                >
                  <Text style={[typography.caption, { color: active ? '#FFFFFF' : theme.textSecondary }]}>{pm}</Text>
                </Pressable>
              );
            })}
          </ScrollView>

          <Text style={[typography.caption, { color: theme.textSecondary, marginTop: spacing.md, marginBottom: 6 }]}>
            Billing Frequency
          </Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
            {(['OneTime', 'Monthly', 'Quarterly', 'Yearly', 'Custom'] as BillingFrequencyType[]).map((bf) => {
              const active = billingFreq === bf;
              return (
                <Pressable
                  key={bf}
                  onPress={() => setBillingFreq(bf)}
                  style={[
                    styles.chip,
                    {
                      backgroundColor: active ? theme.brand.primary : theme.surfaceElevated,
                      borderColor: active ? theme.brand.primary : theme.border,
                    },
                  ]}
                >
                  <Text style={[typography.caption, { color: active ? '#FFFFFF' : theme.textSecondary }]}>{bf}</Text>
                </Pressable>
              );
            })}
          </ScrollView>

          <View style={{ marginTop: spacing.md }}>
            <FormField control={control} name="deliverables" label="Deliverables" placeholder="Key deliverables included" multiline />
            <FormField control={control} name="termsAndConditions" label="Terms & Conditions" placeholder="Payment & scope terms" multiline />
          </View>

          {/* Optional Multi-Package Builder */}
          <Text style={[typography.h3, { color: theme.textPrimary, marginTop: spacing.sm, marginBottom: spacing.sm }]}>
            Pricing Packages ({packages.length})
          </Text>
          {packages.map((p, idx) => (
            <Pressable
              key={`${p.packageName}-${idx}`}
              onPress={() => {
                setPkgName(p.packageName);
                setPkgPrice(String(p.price));
                setPkgDesc(p.description ?? '');
                setPkgBillingFreq((p.billingFrequency as BillingFrequencyType) || 'Monthly');
                setPackages((prev) => prev.filter((_, i) => i !== idx));
              }}
              style={[styles.pkgItem, { backgroundColor: theme.surfaceMuted, borderColor: theme.borderSubtle }]}
            >
              <View style={{ flex: 1 }}>
                <Text style={[typography.bodyMedium, { color: theme.textPrimary }]}>{p.packageName}</Text>
                <Text style={[typography.caption, { color: theme.brand.accent }]}>
                  ₹{Math.round(p.price).toLocaleString('en-IN')} ({p.billingFrequency}) • Tap to edit
                </Text>
              </View>
              <Pressable onPress={() => setPackages((prev) => prev.filter((_, i) => i !== idx))} hitSlop={8}>
                <Trash size={18} color={theme.danger} />
              </Pressable>
            </Pressable>
          ))}

          <View style={[styles.pkgBuilder, { backgroundColor: theme.surfaceElevated, borderColor: theme.border }]}>
            <TextInput
              value={pkgName}
              onChangeText={setPkgName}
              placeholder="Package name (e.g. Starter, Pro)"
              placeholderTextColor={theme.textMuted}
              style={[styles.miniInput, typography.body, { color: theme.textPrimary, borderColor: theme.border }]}
            />
            <TextInput
              value={pkgPrice}
              onChangeText={setPkgPrice}
              placeholder="Package price (INR)"
              placeholderTextColor={theme.textMuted}
              keyboardType="numeric"
              style={[styles.miniInput, typography.body, { color: theme.textPrimary, borderColor: theme.border }]}
            />
            <TextInput
              value={pkgDesc}
              onChangeText={setPkgDesc}
              placeholder="Short scope note (optional)"
              placeholderTextColor={theme.textMuted}
              style={[styles.miniInput, typography.body, { color: theme.textPrimary, borderColor: theme.border }]}
            />
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6, marginVertical: 4 }}>
              {(['OneTime', 'Monthly', 'Quarterly', 'Yearly'] as BillingFrequencyType[]).map((bf) => {
                const active = pkgBillingFreq === bf;
                return (
                  <Pressable
                    key={bf}
                    onPress={() => setPkgBillingFreq(bf)}
                    style={[
                      styles.chip,
                      {
                        backgroundColor: active ? theme.brand.primary : theme.surface,
                        borderColor: active ? theme.brand.primary : theme.border,
                      },
                    ]}
                  >
                    <Text style={[typography.micro, { color: active ? '#FFFFFF' : theme.textSecondary }]}>{bf}</Text>
                  </Pressable>
                );
              })}
            </ScrollView>
            <Pressable onPress={addPackage} style={[styles.addPkgBtn, { backgroundColor: theme.brand.primarySoft }]}>
              <Plus size={16} color={theme.brand.primary} weight="bold" />
              <Text style={[typography.caption, { color: theme.brand.primary }]}>Add Package</Text>
            </Pressable>
          </View>

          <PrimaryButton title="Save Service" onPress={handleSubmit(onSubmit)} loading={isSubmitting} />
        </View>
      </ScrollView>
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
  card: { borderRadius: radii.xl, borderWidth: 1, padding: spacing.xl },
  twoCol: { flexDirection: 'row', gap: spacing.md },
  gstRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: spacing.sm, paddingVertical: 4 },
  chipRow: { gap: spacing.sm, paddingBottom: 4 },
  chip: { paddingHorizontal: spacing.md, paddingVertical: 7, borderRadius: radii.full, borderWidth: 1 },
  pkgItem: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: spacing.md,
    borderRadius: radii.md,
    borderWidth: 1,
    marginBottom: spacing.sm,
  },
  pkgBuilder: {
    padding: spacing.md,
    borderRadius: radii.md,
    borderWidth: 1,
    gap: spacing.sm,
    marginBottom: spacing.lg,
  },
  miniInput: {
    borderWidth: 1,
    borderRadius: radii.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  addPkgBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 9,
    borderRadius: radii.sm,
  },
});
