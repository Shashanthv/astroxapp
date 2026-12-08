import { apiClient } from './client';

export interface AppReleaseInfoDto {
  id: string;
  versionCode: number;
  versionName: string;
  minSupportedVersionCode: number;
  apkDownloadUrl: string;
  releaseNotes: string | null;
  forceUpdate: boolean;
  publishedAtUtc: string;
}

export interface PublishAppUpdatePayload {
  versionCode: number;
  versionName: string;
  minSupportedVersionCode: number;
  apkDownloadUrl: string;
  releaseNotes?: string | null;
  forceUpdate: boolean;
}

export const appUpdatesApi = {
  async getLatest(): Promise<AppReleaseInfoDto> {
    const { data } = await apiClient.get<AppReleaseInfoDto>('/app-updates/latest');
    return data;
  },

  async publish(payload: PublishAppUpdatePayload): Promise<AppReleaseInfoDto & { notifiedUsers?: number }> {
    const { data } = await apiClient.post<AppReleaseInfoDto & { notifiedUsers?: number }>('/app-updates/publish', payload);
    return data;
  },
};
