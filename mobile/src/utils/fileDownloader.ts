import { Alert } from 'react-native';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { API_BASE_URL } from '../api/client';
import { secureStorage } from '../storage/secureStorage';

export async function downloadDocumentToCache(
  documentId: string,
  fileName: string,
  mimeType: string,
  inlinePreview: boolean
): Promise<string | null> {
  const token = await secureStorage.getAccessToken();
  if (!token) {
    Alert.alert('Authentication Required', 'Please sign in again before accessing documents.');
    return null;
  }

  const safeName = `${documentId.slice(0, 8)}-${fileName.replace(/[^a-zA-Z0-9._-]/g, '_')}`;
  const target = new File(Paths.cache, safeName);
  const endpoint = inlinePreview
    ? `${API_BASE_URL}/documents/${documentId}/preview`
    : `${API_BASE_URL}/documents/${documentId}/download`;

  const downloaded = await File.downloadFileAsync(endpoint, target, {
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: mimeType || '*/*',
    },
    idempotent: true,
  });

  return downloaded.uri;
}

export async function downloadAndShareDocument(
  documentId: string,
  fileName: string,
  mimeType: string
): Promise<void> {
  const uri = await downloadDocumentToCache(documentId, fileName, mimeType, false);
  if (!uri) return;

  if (await Sharing.isAvailableAsync()) {
    await Sharing.shareAsync(uri, {
      mimeType: mimeType || 'application/octet-stream',
      dialogTitle: fileName,
    });
  } else {
    Alert.alert('Downloaded', `Saved ${fileName} to ${uri}`);
  }
}
