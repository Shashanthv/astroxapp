import { Platform } from 'react-native';
import * as Notifications from 'expo-notifications';

export const ANDROID_CHANNELS = {
  REMINDERS: 'astrox-reminders',
  MEETINGS: 'astrox-meetings',
  ALERTS: 'astrox-alerts',
} as const;

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldPlaySound: true,
    shouldSetBadge: true,
    shouldShowBanner: true,
    shouldShowList: true,
  }),
});

export async function configureAndroidNotificationChannels(): Promise<void> {
  if (Platform.OS !== 'android') return;

  await Notifications.setNotificationChannelAsync(ANDROID_CHANNELS.REMINDERS, {
    name: 'Follow-ups & Reminders',
    importance: Notifications.AndroidImportance.HIGH,
    vibrationPattern: [0, 250, 150, 250],
    lightColor: '#6C47FF',
  });

  await Notifications.setNotificationChannelAsync(ANDROID_CHANNELS.MEETINGS, {
    name: 'Meeting Alerts',
    importance: Notifications.AndroidImportance.HIGH,
    vibrationPattern: [0, 250, 250, 250],
    lightColor: '#00D2FF',
  });

  await Notifications.setNotificationChannelAsync(ANDROID_CHANNELS.ALERTS, {
    name: 'CRM & Billing Alerts',
    importance: Notifications.AndroidImportance.DEFAULT,
    lightColor: '#6C47FF',
  });
}

export async function ensureNotificationPermissions(): Promise<boolean> {
  const current = await Notifications.getPermissionsAsync();
  if (current.granted) return true;
  const requested = await Notifications.requestPermissionsAsync();
  return requested.granted;
}

export async function scheduleLocalAndroidNotification(params: {
  title: string;
  body: string;
  triggerDate: Date;
  channelId?: string;
}): Promise<string | null> {
  if (params.triggerDate.getTime() <= Date.now()) return null;

  const granted = await ensureNotificationPermissions();
  if (!granted) return null;

  return Notifications.scheduleNotificationAsync({
    content: {
      title: params.title,
      body: params.body,
      sound: true,
      ...(Platform.OS === 'android'
        ? { channelId: params.channelId ?? ANDROID_CHANNELS.REMINDERS }
        : {}),
    },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.DATE,
      date: params.triggerDate,
    },
  });
}
