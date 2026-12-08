import React, { useCallback, useEffect, useState } from 'react';
import {
  AppState,
  Linking,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import Constants from 'expo-constants';
import * as FileSystem from 'expo-file-system/legacy';
import * as IntentLauncher from 'expo-intent-launcher';
import { ArrowCircleDown, RocketLaunch } from 'phosphor-react-native';
import { useAppTheme } from '../../theme/ThemeProvider';
import { radii, spacing, typography } from '../../theme/tokens';
import { appUpdatesApi, AppReleaseInfoDto } from '../../api/appUpdatesApi';
import { PrimaryButton } from './PrimaryButton';

const CURRENT_VERSION_CODE = Constants.expoConfig?.android?.versionCode ?? 1;
const CURRENT_VERSION_NAME = Constants.expoConfig?.version ?? '1.0.0';

export function CompulsoryUpdateModal() {
  const { theme } = useAppTheme();
  const [release, setRelease] = useState<AppReleaseInfoDto | null>(null);
  const [dismissed, setDismissed] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [progress, setProgress] = useState<number>(0);
  const [errorText, setErrorText] = useState<string | null>(null);

  const checkForUpdate = useCallback(async () => {
    try {
      const latest = await appUpdatesApi.getLatest();
      if (
        latest &&
        latest.apkDownloadUrl &&
        (latest.versionCode > CURRENT_VERSION_CODE ||
          CURRENT_VERSION_CODE < latest.minSupportedVersionCode)
      ) {
        setRelease(latest);
        setDismissed(false);
      } else {
        setRelease(null);
      }
    } catch {
      // Silently ignore offline / startup network errors
    }
  }, []);

  useEffect(() => {
    void checkForUpdate();
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        void checkForUpdate();
      }
    });
    return () => sub.remove();
  }, [checkForUpdate]);

  const isMandatory = Boolean(
    release && (release.forceUpdate || CURRENT_VERSION_CODE < release.minSupportedVersionCode)
  );
  const visible = Boolean(release && (!dismissed || isMandatory));

  const handleDownloadAndInstall = async () => {
    if (!release?.apkDownloadUrl) return;
    setErrorText(null);

    if (Platform.OS !== 'android') {
      await Linking.openURL(release.apkDownloadUrl);
      return;
    }

    setDownloading(true);
    setProgress(0);
    try {
      const targetUri = `${FileSystem.cacheDirectory ?? FileSystem.documentDirectory}astrox-update-v${release.versionCode}.apk`;
      const downloadResumable = FileSystem.createDownloadResumable(
        release.apkDownloadUrl,
        targetUri,
        {},
        (dp) => {
          if (dp.totalBytesExpectedToWrite > 0) {
            setProgress(Math.round((dp.totalBytesWritten / dp.totalBytesExpectedToWrite) * 100));
          }
        }
      );

      const res = await downloadResumable.downloadAsync();
      if (!res?.uri) {
        throw new Error('Download failed.');
      }

      const contentUri = await FileSystem.getContentUriAsync(res.uri);
      await IntentLauncher.startActivityAsync('android.intent.action.VIEW', {
        data: contentUri,
        flags: 1, // FLAG_GRANT_READ_URI_PERMISSION
        type: 'application/vnd.android.package-archive',
      });
    } catch {
      setErrorText('Direct install failed — opening download link in browser...');
      await Linking.openURL(release.apkDownloadUrl).catch(() => undefined);
    } finally {
      setDownloading(false);
    }
  };

  if (!visible || !release) return null;

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={() => {
        if (!isMandatory) setDismissed(true);
      }}
    >
      <View style={styles.backdrop}>
        <View style={[styles.card, { backgroundColor: theme.surfaceElevated, borderColor: theme.border }]}>
          <View style={[styles.iconWrap, { backgroundColor: theme.brand.primarySoft }]}>
            <RocketLaunch size={28} color={theme.brand.primary} weight="bold" />
          </View>

          <Text style={[typography.micro, { color: theme.brand.accent, marginTop: spacing.md }]}>
            {isMandatory ? 'REQUIRED UPDATE' : 'NEW UPDATE AVAILABLE'}
          </Text>
          <Text style={[typography.h2, { color: theme.textPrimary, marginTop: 4, textAlign: 'center' }]}>
            AstroX v{release.versionName}
          </Text>
          <Text style={[typography.caption, { color: theme.textMuted, marginTop: 2 }]}>
            Installed: v{CURRENT_VERSION_NAME} (Build {CURRENT_VERSION_CODE}) → New Build {release.versionCode}
          </Text>

          {release.releaseNotes ? (
            <View style={[styles.notesBox, { backgroundColor: theme.surfaceMuted, borderColor: theme.borderSubtle }]}>
              <Text style={[typography.micro, { color: theme.textMuted, marginBottom: 4 }]}>WHAT&apos;S NEW</Text>
              <Text style={[typography.body, { color: theme.textSecondary }]}>{release.releaseNotes}</Text>
            </View>
          ) : null}

          {downloading ? (
            <View style={styles.progressWrap}>
              <View style={[styles.progressTrack, { backgroundColor: theme.surfaceMuted }]}>
                <View style={[styles.progressFill, { width: `${progress}%`, backgroundColor: theme.brand.primary }]} />
              </View>
              <Text style={[typography.caption, { color: theme.textPrimary, marginTop: 6 }]}>
                Downloading APK... {progress}%
              </Text>
            </View>
          ) : null}

          {errorText ? (
            <Text style={[typography.caption, { color: theme.danger, marginTop: spacing.sm, textAlign: 'center' }]}>
              {errorText}
            </Text>
          ) : null}

          <View style={{ width: '100%', marginTop: spacing.lg, gap: spacing.sm }}>
            <PrimaryButton
              title={downloading ? `Downloading ${progress}%` : 'Update & Install Now'}
              loading={downloading}
              onPress={handleDownloadAndInstall}
              leftIcon={<ArrowCircleDown size={18} color="#FFFFFF" weight="bold" />}
            />
            {!isMandatory && !downloading ? (
              <Pressable onPress={() => setDismissed(true)} style={{ paddingVertical: 8, alignItems: 'center' }}>
                <Text style={[typography.caption, { color: theme.textMuted }]}>Later</Text>
              </Pressable>
            ) : null}
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(6, 8, 18, 0.82)',
    justifyContent: 'center',
    paddingHorizontal: spacing.lg,
  },
  card: {
    borderRadius: radii.xl,
    borderWidth: 1,
    padding: spacing.xl,
    alignItems: 'center',
  },
  iconWrap: {
    width: 60,
    height: 60,
    borderRadius: 30,
    alignItems: 'center',
    justifyContent: 'center',
  },
  notesBox: {
    width: '100%',
    borderRadius: radii.md,
    borderWidth: 1,
    padding: spacing.md,
    marginTop: spacing.md,
  },
  progressWrap: {
    width: '100%',
    alignItems: 'center',
    marginTop: spacing.md,
  },
  progressTrack: {
    width: '100%',
    height: 8,
    borderRadius: 4,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    borderRadius: 4,
  },
});
