import React, { useEffect, useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft } from 'phosphor-react-native';
import { useAppTheme } from '../../src/theme/ThemeProvider';
import { radii, spacing, typography } from '../../src/theme/tokens';
import {
  InfluencerPlatform,
  InfluencerStatus,
  influencersApi,
} from '../../src/api/influencersApi';
import { ApiClientError } from '../../src/api/client';
import { GlassCard } from '../../src/components/ui/GlassCard';
import { PrimaryButton } from '../../src/components/ui/PrimaryButton';
import { StatusFeedbackBanner } from '../../src/components/ui/StatusFeedbackBanner';

const PLATFORMS: InfluencerPlatform[] = ['Instagram', 'YouTube', 'LinkedIn', 'X', 'Other'];
const STATUSES: InfluencerStatus[] = ['Prospect', 'Active', 'Contracted', 'Paused'];

export default function CreateInfluencerScreen() {
  const { influencerId } = useLocalSearchParams<{ influencerId?: string }>();
  const editingId = typeof influencerId === 'string' && influencerId ? influencerId : null;
  const { theme } = useAppTheme();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const queryClient = useQueryClient();

  const [name, setName] = useState('');
  const [handle, setHandle] = useState('');
  const [platform, setPlatform] = useState<InfluencerPlatform>('Instagram');
  const [status, setStatus] = useState<InfluencerStatus>('Active');
  const [niche, setNiche] = useState('');
  const [followers, setFollowers] = useState('');
  const [engagement, setEngagement] = useState('');
  const [rate, setRate] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [city, setCity] = useState('');
  const [notes, setNotes] = useState('');
  const [busy, setBusy] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const { data: existing } = useQuery({
    queryKey: ['influencers', 'detail', editingId],
    queryFn: () => influencersApi.getById(editingId!),
    enabled: Boolean(editingId),
  });

  useEffect(() => {
    if (!existing) return;
    setName(existing.name);
    setHandle(existing.handle);
    setPlatform((existing.platform as InfluencerPlatform) || 'Instagram');
    setStatus((existing.status as InfluencerStatus) || 'Active');
    setNiche(existing.niche ?? '');
    setFollowers(String(existing.followersCount));
    setEngagement(String(existing.engagementRate));
    setRate(String(existing.ratePerDeliverable));
    setPhone(existing.phoneNumber ?? '');
    setEmail(existing.email ?? '');
    setCity(existing.city ?? '');
    setNotes(existing.notes ?? '');
  }, [existing]);

  const handleSave = async () => {
    if (!name.trim() || !handle.trim()) {
      setErrorMessage('Creator name and @handle are required.');
      return;
    }

    setBusy(true);
    setErrorMessage(null);
    try {
      const payload = {
        name: name.trim(),
        handle: handle.trim(),
        platform,
        status,
        niche: niche.trim() || null,
        followersCount: Number(followers) || 0,
        engagementRate: Number(engagement) || 0,
        ratePerDeliverable: Number(rate) || 0,
        phoneNumber: phone.trim() || null,
        email: email.trim() || null,
        city: city.trim() || null,
        notes: notes.trim() || null,
      };
      if (editingId) {
        await influencersApi.update(editingId, payload);
      } else {
        await influencersApi.create(payload);
      }
      await queryClient.invalidateQueries({ queryKey: ['influencers'] });
      router.back();
    } catch (err) {
      setErrorMessage(err instanceof ApiClientError ? err.message : 'Unable to save influencer.');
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
          <Text style={[typography.h1, { color: theme.textPrimary }]}>
            {editingId ? 'Edit Influencer' : 'Add Influencer'}
          </Text>
        </View>

        {errorMessage ? (
          <View style={{ marginBottom: spacing.md }}>
            <StatusFeedbackBanner variant="error" message={errorMessage} />
          </View>
        ) : null}

        <GlassCard style={{ marginBottom: spacing.md }}>
          <Text style={[typography.caption, { color: theme.textSecondary }]}>Creator Name *</Text>
          <TextInput
            value={name}
            onChangeText={setName}
            placeholder="e.g. Riya Sharma"
            placeholderTextColor={theme.textMuted}
            style={[styles.input, { color: theme.textPrimary, borderColor: theme.border, backgroundColor: theme.surfaceMuted }]}
          />

          <Text style={[typography.caption, { color: theme.textSecondary, marginTop: spacing.md }]}>Handle / Channel *</Text>
          <TextInput
            value={handle}
            onChangeText={setHandle}
            placeholder="@riyasharma.creates"
            autoCapitalize="none"
            placeholderTextColor={theme.textMuted}
            style={[styles.input, { color: theme.textPrimary, borderColor: theme.border, backgroundColor: theme.surfaceMuted }]}
          />

          <Text style={[typography.caption, { color: theme.textSecondary, marginTop: spacing.md }]}>Platform</Text>
          <View style={styles.wrapChips}>
            {PLATFORMS.map((p) => {
              const active = platform === p;
              return (
                <Pressable
                  key={p}
                  onPress={() => setPlatform(p)}
                  style={[
                    styles.chip,
                    {
                      backgroundColor: active ? theme.brand.primary : theme.surfaceMuted,
                      borderColor: active ? theme.brand.primary : theme.border,
                    },
                  ]}
                >
                  <Text style={[typography.caption, { color: active ? '#FFFFFF' : theme.textSecondary }]}>{p}</Text>
                </Pressable>
              );
            })}
          </View>

          <Text style={[typography.caption, { color: theme.textSecondary, marginTop: spacing.md }]}>Status</Text>
          <View style={styles.wrapChips}>
            {STATUSES.map((s) => {
              const active = status === s;
              return (
                <Pressable
                  key={s}
                  onPress={() => setStatus(s)}
                  style={[
                    styles.chip,
                    {
                      backgroundColor: active ? theme.brand.primary : theme.surfaceMuted,
                      borderColor: active ? theme.brand.primary : theme.border,
                    },
                  ]}
                >
                  <Text style={[typography.caption, { color: active ? '#FFFFFF' : theme.textSecondary }]}>{s}</Text>
                </Pressable>
              );
            })}
          </View>

          <View style={styles.twoCol}>
            <View style={{ flex: 1 }}>
              <Text style={[typography.caption, { color: theme.textSecondary }]}>Followers</Text>
              <TextInput
                value={followers}
                onChangeText={setFollowers}
                keyboardType="numeric"
                placeholder="50000"
                placeholderTextColor={theme.textMuted}
                style={[styles.input, { color: theme.textPrimary, borderColor: theme.border, backgroundColor: theme.surfaceMuted }]}
              />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[typography.caption, { color: theme.textSecondary }]}>Rate / Post (INR)</Text>
              <TextInput
                value={rate}
                onChangeText={setRate}
                keyboardType="numeric"
                placeholder="5000"
                placeholderTextColor={theme.textMuted}
                style={[styles.input, { color: theme.textPrimary, borderColor: theme.border, backgroundColor: theme.surfaceMuted }]}
              />
            </View>
          </View>

          <View style={styles.twoCol}>
            <View style={{ flex: 1 }}>
              <Text style={[typography.caption, { color: theme.textSecondary }]}>Engagement %</Text>
              <TextInput
                value={engagement}
                onChangeText={setEngagement}
                keyboardType="numeric"
                placeholder="4.5"
                placeholderTextColor={theme.textMuted}
                style={[styles.input, { color: theme.textPrimary, borderColor: theme.border, backgroundColor: theme.surfaceMuted }]}
              />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[typography.caption, { color: theme.textSecondary }]}>Niche</Text>
              <TextInput
                value={niche}
                onChangeText={setNiche}
                placeholder="Fashion, Tech..."
                placeholderTextColor={theme.textMuted}
                style={[styles.input, { color: theme.textPrimary, borderColor: theme.border, backgroundColor: theme.surfaceMuted }]}
              />
            </View>
          </View>

          <Text style={[typography.caption, { color: theme.textSecondary, marginTop: spacing.md }]}>Phone / WhatsApp</Text>
          <TextInput
            value={phone}
            onChangeText={setPhone}
            keyboardType="phone-pad"
            placeholder="+91 9876543210"
            placeholderTextColor={theme.textMuted}
            style={[styles.input, { color: theme.textPrimary, borderColor: theme.border, backgroundColor: theme.surfaceMuted }]}
          />

          <Text style={[typography.caption, { color: theme.textSecondary, marginTop: spacing.md }]}>Email & City</Text>
          <View style={styles.twoCol}>
            <View style={{ flex: 1 }}>
              <TextInput
                value={email}
                onChangeText={setEmail}
                keyboardType="email-address"
                autoCapitalize="none"
                placeholder="creator@mail.com"
                placeholderTextColor={theme.textMuted}
                style={[styles.input, { color: theme.textPrimary, borderColor: theme.border, backgroundColor: theme.surfaceMuted }]}
              />
            </View>
            <View style={{ flex: 1 }}>
              <TextInput
                value={city}
                onChangeText={setCity}
                placeholder="Bengaluru"
                placeholderTextColor={theme.textMuted}
                style={[styles.input, { color: theme.textPrimary, borderColor: theme.border, backgroundColor: theme.surfaceMuted }]}
              />
            </View>
          </View>

          <Text style={[typography.caption, { color: theme.textSecondary, marginTop: spacing.md }]}>Notes</Text>
          <TextInput
            value={notes}
            onChangeText={setNotes}
            multiline
            placeholder="Campaign terms, deliverables, past performance..."
            placeholderTextColor={theme.textMuted}
            style={[styles.input, { minHeight: 72, textAlignVertical: 'top', color: theme.textPrimary, borderColor: theme.border, backgroundColor: theme.surfaceMuted }]}
          />
        </GlassCard>

        <PrimaryButton title={editingId ? 'Update Influencer' : 'Save Influencer'} loading={busy} onPress={handleSave} />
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
  input: { borderWidth: 1, borderRadius: radii.md, paddingHorizontal: spacing.md, paddingVertical: 10, marginTop: 6 },
  wrapChips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 8 },
  chip: { paddingHorizontal: 12, paddingVertical: 7, borderRadius: radii.full, borderWidth: 1 },
  twoCol: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.md },
});
