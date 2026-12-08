import { apiClient } from './client';

export type InfluencerPlatform = 'Instagram' | 'YouTube' | 'LinkedIn' | 'X' | 'Other';
export type InfluencerStatus = 'Prospect' | 'Active' | 'Contracted' | 'Paused';
export type InfluencerDeliverableType = 'Reel' | 'Post' | 'Story' | 'YouTubeVideo' | 'Short' | 'Other';
export type InfluencerTaskStatus = 'Pending' | 'InProgress' | 'Submitted' | 'Approved' | 'Paid';

export interface InfluencerTaskDto {
  id: string;
  influencerId: string;
  title: string;
  deliverableType: InfluencerDeliverableType | string;
  description: string | null;
  dueDate: string | null;
  fee: number;
  status: InfluencerTaskStatus | string;
  contentUrl: string | null;
  createdAt: string;
}

export interface InfluencerSummaryDto {
  id: string;
  name: string;
  handle: string;
  platform: InfluencerPlatform | string;
  niche: string | null;
  followersCount: number;
  engagementRate: number;
  phoneNumber: string | null;
  email: string | null;
  city: string | null;
  ratePerDeliverable: number;
  status: InfluencerStatus | string;
  clientId: string | null;
  assignedEmployeeId: string | null;
  notes: string | null;
  totalTasks: number;
  pendingTasks: number;
  createdAt: string;
}

export interface InfluencerDetailDto extends Omit<InfluencerSummaryDto, 'totalTasks' | 'pendingTasks'> {
  tasks: InfluencerTaskDto[];
}

export interface SaveInfluencerPayload {
  name: string;
  handle: string;
  platform: InfluencerPlatform | string;
  niche?: string | null;
  followersCount: number;
  engagementRate: number;
  phoneNumber?: string | null;
  email?: string | null;
  city?: string | null;
  ratePerDeliverable: number;
  status: InfluencerStatus | string;
  clientId?: string | null;
  assignedEmployeeId?: string | null;
  notes?: string | null;
}

export interface SaveInfluencerTaskPayload {
  title: string;
  deliverableType: InfluencerDeliverableType | string;
  description?: string | null;
  dueDate?: string | null;
  fee: number;
  contentUrl?: string | null;
}

export const influencersApi = {
  async list(params?: { search?: string; platform?: string; status?: string }): Promise<InfluencerSummaryDto[]> {
    const { data } = await apiClient.get<InfluencerSummaryDto[]>('/influencers', { params });
    return data;
  },

  async getById(id: string): Promise<InfluencerDetailDto> {
    const { data } = await apiClient.get<InfluencerDetailDto>(`/influencers/${id}`);
    return data;
  },

  async create(payload: SaveInfluencerPayload): Promise<{ id: string }> {
    const { data } = await apiClient.post<{ id: string }>('/influencers', payload);
    return data;
  },

  async update(id: string, payload: SaveInfluencerPayload): Promise<{ id: string }> {
    const { data } = await apiClient.put<{ id: string }>(`/influencers/${id}`, payload);
    return data;
  },

  async remove(id: string): Promise<void> {
    await apiClient.delete(`/influencers/${id}`);
  },

  async addTask(id: string, payload: SaveInfluencerTaskPayload): Promise<{ id: string }> {
    const { data } = await apiClient.post<{ id: string }>(`/influencers/${id}/tasks`, payload);
    return data;
  },

  async updateTaskStatus(
    id: string,
    taskId: string,
    status: InfluencerTaskStatus,
    contentUrl?: string | null
  ): Promise<void> {
    await apiClient.patch(`/influencers/${id}/tasks/${taskId}/status`, { status, contentUrl });
  },

  async deleteTask(id: string, taskId: string): Promise<void> {
    await apiClient.delete(`/influencers/${id}/tasks/${taskId}`);
  },
};
