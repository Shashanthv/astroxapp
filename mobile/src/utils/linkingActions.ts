import { Alert, Linking } from 'react-native';

export async function dialPhoneNumber(phoneNumber?: string | null) {
  if (!phoneNumber) return;
  const cleaned = phoneNumber.replace(/[^\d+]/g, '');
  const url = `tel:${cleaned}`;
  if (await Linking.canOpenURL(url)) {
    await Linking.openURL(url);
  } else {
    Alert.alert('Unavailable', 'Phone dialer is not available on this device.');
  }
}

export async function openWhatsAppChat(phoneNumber?: string | null, presetText?: string) {
  if (!phoneNumber) return;
  const digits = phoneNumber.replace(/[^\d]/g, '');
  const query = presetText ? `?text=${encodeURIComponent(presetText)}` : '';
  const url = `https://wa.me/${digits}${query}`;
  if (await Linking.canOpenURL(url)) {
    await Linking.openURL(url);
  } else {
    Alert.alert('Unavailable', 'WhatsApp could not be opened on this device.');
  }
}

export async function openEmailComposer(email?: string | null, subject?: string) {
  if (!email) return;
  const query = subject ? `?subject=${encodeURIComponent(subject)}` : '';
  const url = `mailto:${email.trim()}${query}`;
  if (await Linking.canOpenURL(url)) {
    await Linking.openURL(url);
  } else {
    Alert.alert('Unavailable', 'No email application is configured on this device.');
  }
}
