import { Alert } from 'react-native';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { API_BASE_URL } from '../api/client';
import { secureStorage } from '../storage/secureStorage';

export async function downloadAndSharePdf(
  relativeEndpoint: string,
  fileName: string,
  dialogTitle: string
): Promise<void> {
  const token = await secureStorage.getAccessToken();
  if (!token) {
    Alert.alert('Authentication Required', 'Please sign in again before downloading PDFs.');
    return;
  }

  const target = new File(Paths.cache, fileName);
  const downloaded = await File.downloadFileAsync(`${API_BASE_URL}${relativeEndpoint}`, target, {
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: 'application/pdf',
    },
    idempotent: true,
  });

  if (await Sharing.isAvailableAsync()) {
    await Sharing.shareAsync(downloaded.uri, {
      mimeType: 'application/pdf',
      dialogTitle,
      UTI: 'com.adobe.pdf',
    });
  } else {
    Alert.alert('Downloaded', `Saved PDF to ${downloaded.uri}`);
  }
}
