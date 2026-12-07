import { apiClient } from './client';
import { DashboardDatePreset, DashboardSummaryDto } from '../types/api';

export interface DashboardQueryParams {
  preset: DashboardDatePreset;
  fromDate?: string;
  toDate?: string;
}

export const dashboardApi = {
  async getSummary(params: DashboardQueryParams): Promise<DashboardSummaryDto> {
    const { data } = await apiClient.get<DashboardSummaryDto>('/dashboard/summary', {
      params: {
        preset: params.preset,
        ...(params.fromDate ? { fromDate: params.fromDate } : {}),
        ...(params.toDate ? { toDate: params.toDate } : {}),
      },
    });
    return data;
  },
};
