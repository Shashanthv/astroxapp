import { apiClient } from './client';
import { PagedResult } from '../types/employees';
import {
  ClientContactDto,
  ClientDetailDto,
  ClientStatusType,
  ClientSummaryDto,
  ClientTimelineEntryDto,
  CreateClientPayload,
  CreateLeadPayload,
  DuplicateLeadMatchDto,
  LeadDetailDto,
  LeadPriorityType,
  LeadSourceDto,
  LeadStatusType,
  LeadSummaryDto,
} from '../types/crm';

export const crmApi = {
  async getLeadSources(): Promise<LeadSourceDto[]> {
    const { data } = await apiClient.get<LeadSourceDto[]>('/leads/sources');
    return data;
  },

  async checkLeadDuplicates(params: {
    phoneNumber?: string;
    whatsAppNumber?: string;
    email?: string;
    businessName?: string;
  }): Promise<DuplicateLeadMatchDto[]> {
    const { data } = await apiClient.get<DuplicateLeadMatchDto[]>('/leads/check-duplicates', {
      params,
    });
    return data;
  },

  async listLeads(params: {
    search?: string;
    status?: LeadStatusType;
    priority?: LeadPriorityType;
    sortBy?: string;
    page?: number;
    pageSize?: number;
  }): Promise<PagedResult<LeadSummaryDto>> {
    const { data } = await apiClient.get<PagedResult<LeadSummaryDto>>('/leads', { params });
    return data;
  },

  async getLead(leadId: string): Promise<LeadDetailDto> {
    const { data } = await apiClient.get<LeadDetailDto>(`/leads/${leadId}`);
    return data;
  },

  async createLead(payload: CreateLeadPayload): Promise<LeadDetailDto> {
    const { data } = await apiClient.post<LeadDetailDto>('/leads', payload);
    return data;
  },

  async changeLeadStatus(leadId: string, status: LeadStatusType, notes?: string): Promise<LeadDetailDto> {
    const { data } = await apiClient.patch<LeadDetailDto>(`/leads/${leadId}/status`, {
      status,
      notes,
    });
    return data;
  },

  async transferLead(leadId: string, targetEmployeeId: string, reason?: string): Promise<LeadDetailDto> {
    const { data } = await apiClient.post<LeadDetailDto>(`/leads/${leadId}/transfer`, {
      targetEmployeeId,
      reason,
    });
    return data;
  },

  async addLeadFollowUp(
    leadId: string,
    payload: { title: string; description?: string; nextFollowUpAt?: string | null }
  ): Promise<LeadDetailDto> {
    const { data } = await apiClient.post<LeadDetailDto>(`/leads/${leadId}/follow-up`, payload);
    return data;
  },

  async convertLeadToClient(
    leadId: string,
    payload: { gstNumber?: string; industry?: string; notes?: string }
  ): Promise<{ clientId: string }> {
    const { data } = await apiClient.post<{ clientId: string }>(`/leads/${leadId}/convert`, payload);
    return data;
  },

  async deleteLead(leadId: string): Promise<void> {
    await apiClient.delete(`/leads/${leadId}`);
  },

  async listClients(params: {
    search?: string;
    status?: ClientStatusType;
    page?: number;
    pageSize?: number;
  }): Promise<PagedResult<ClientSummaryDto>> {
    const { data } = await apiClient.get<PagedResult<ClientSummaryDto>>('/clients', { params });
    return data;
  },

  async getClient(clientId: string): Promise<ClientDetailDto> {
    const { data } = await apiClient.get<ClientDetailDto>(`/clients/${clientId}`);
    return data;
  },

  async getClientTimeline(clientId: string): Promise<ClientTimelineEntryDto[]> {
    const { data } = await apiClient.get<ClientTimelineEntryDto[]>(`/clients/${clientId}/timeline`);
    return data;
  },

  async createClient(payload: CreateClientPayload): Promise<ClientDetailDto> {
    const { data } = await apiClient.post<ClientDetailDto>('/clients', payload);
    return data;
  },

  async updateClient(
    clientId: string,
    payload: Omit<CreateClientPayload, 'clientSince'>
  ): Promise<ClientDetailDto> {
    const { data } = await apiClient.put<ClientDetailDto>(`/clients/${clientId}`, payload);
    return data;
  },

  async addClientContact(
    clientId: string,
    payload: {
      fullName: string;
      designation?: string;
      email?: string;
      phoneNumber: string;
      whatsAppNumber?: string;
      isPrimary: boolean;
    }
  ): Promise<ClientContactDto> {
    const { data } = await apiClient.post<ClientContactDto>(`/clients/${clientId}/contacts`, payload);
    return data;
  },

  async addClientNote(clientId: string, title: string, note: string): Promise<void> {
    await apiClient.post(`/clients/${clientId}/notes`, { title, note });
  },

  async deleteClient(clientId: string): Promise<void> {
    await apiClient.delete(`/clients/${clientId}`);
  },
};
