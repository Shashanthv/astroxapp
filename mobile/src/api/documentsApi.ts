import { apiClient } from './client';
import { PagedResult } from '../types/employees';
import { DocumentDto, DocumentFolderCategoryEnum } from '../types/documents';

export const documentsApi = {
  async list(params?: {
    folderCategory?: DocumentFolderCategoryEnum;
    entityType?: string;
    entityId?: string;
    search?: string;
    page?: number;
    pageSize?: number;
  }): Promise<PagedResult<DocumentDto>> {
    const { data } = await apiClient.get<PagedResult<DocumentDto>>('/documents', { params });
    return data;
  },

  async history(limit = 50): Promise<DocumentDto[]> {
    const { data } = await apiClient.get<DocumentDto[]>('/documents/history', {
      params: { limit },
    });
    return data;
  },

  async upload(params: {
    uri: string;
    name: string;
    mimeType: string;
    folderCategory: DocumentFolderCategoryEnum;
    entityType?: string | null;
    entityId?: string | null;
    description?: string | null;
  }): Promise<DocumentDto> {
    const form = new FormData();
    form.append('file', {
      uri: params.uri,
      name: params.name,
      type: params.mimeType || 'application/octet-stream',
    } as unknown as Blob);
    form.append('folderCategory', params.folderCategory);
    if (params.entityType && params.entityId) {
      form.append('entityType', params.entityType);
      form.append('entityId', params.entityId);
    }
    if (params.description?.trim()) {
      form.append('description', params.description.trim());
    }

    const { data } = await apiClient.post<DocumentDto>('/documents/upload', form, {
      headers: {
        'Content-Type': 'multipart/form-data',
      },
    });
    return data;
  },

  async rename(
    documentId: string,
    payload: { fileName: string; description?: string | null }
  ): Promise<DocumentDto> {
    const { data } = await apiClient.patch<DocumentDto>(`/documents/${documentId}/rename`, payload);
    return data;
  },

  async remove(documentId: string): Promise<void> {
    await apiClient.delete(`/documents/${documentId}`);
  },
};
