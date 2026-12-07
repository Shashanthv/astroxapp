import { Alert } from 'react-native';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { API_BASE_URL, apiClient } from './client';
import { secureStorage } from '../storage/secureStorage';
import {
  ActivityLogDto,
  BusinessReportType,
  ReportResponseDto,
} from '../types/reports';
import { PagedResult } from '../types/employees';

export const reportsApi = {
  async getReport(params: {
    reportType: BusinessReportType;
    fromDate?: string;
    toDate?: string;
    employeeId?: string;
  }): Promise<ReportResponseDto> {
    const { data } = await apiClient.get<ReportResponseDto>(`/reports/${params.reportType}`, {
      params: {
        ...(params.fromDate ? { fromDate: params.fromDate } : {}),
        ...(params.toDate ? { toDate: params.toDate } : {}),
        ...(params.employeeId ? { employeeId: params.employeeId } : {}),
      },
    });
    return data;
  },

  async downloadAndShareExport(params: {
    reportType: BusinessReportType;
    format: 'pdf' | 'xlsx';
    fromDate?: string;
    toDate?: string;
    employeeId?: string;
  }): Promise<void> {
    const token = await secureStorage.getAccessToken();
    if (!token) {
      Alert.alert('Authentication Required', 'Please sign in again before exporting reports.');
      return;
    }

    const qs = new URLSearchParams({ format: params.format });
    if (params.fromDate) qs.set('fromDate', params.fromDate);
    if (params.toDate) qs.set('toDate', params.toDate);
    if (params.employeeId) qs.set('employeeId', params.employeeId);

    const ext = params.format === 'pdf' ? 'pdf' : 'xlsx';
    const mimeType =
      params.format === 'pdf'
        ? 'application/pdf'
        : 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

    const fileName = `AstroX-${params.reportType}.${ext}`;
    const target = new File(Paths.cache, fileName);
    const downloaded = await File.downloadFileAsync(
      `${API_BASE_URL}/reports/${params.reportType}/export?${qs.toString()}`,
      target,
      {
        headers: {
          Authorization: `Bearer ${token}`,
          Accept: mimeType,
        },
        idempotent: true,
      }
    );

    if (await Sharing.isAvailableAsync()) {
      await Sharing.shareAsync(downloaded.uri, {
        mimeType,
        dialogTitle: `Export ${params.reportType} (${ext.toUpperCase()})`,
      });
    } else {
      Alert.alert('Export Ready', `Saved report to ${downloaded.uri}`);
    }
  },

  async listActivityLogs(params?: {
    entityType?: string;
    page?: number;
    pageSize?: number;
  }): Promise<PagedResult<ActivityLogDto>> {
    const { data } = await apiClient.get<PagedResult<ActivityLogDto>>('/settings/activity-logs', {
      params,
    });
    return data;
  },

  async getCompanySettings(): Promise<Record<string, unknown> | null> {
    const { data } = await apiClient.get<Record<string, unknown> | null>('/settings/company');
    return data;
  },

  async updateCompanySettings(payload: {
    companyName: string;
    legalName: string;
    gstNumber?: string | null;
    panNumber?: string | null;
    stateCode?: string | null;
    address?: string | null;
    email?: string | null;
    phone?: string | null;
    bankName?: string | null;
    bankAccountNumber?: string | null;
    ifscCode?: string | null;
    upiId?: string | null;
    quotationPrefix: string;
    invoicePrefix: string;
    defaultInvoiceTerms?: string | null;
    brandPrimaryColor: string;
    brandAccentColor: string;
  }): Promise<Record<string, unknown>> {
    const { data } = await apiClient.put<Record<string, unknown>>('/settings/company', payload);
    return data;
  },
};
