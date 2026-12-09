import { apiClient } from './client';
import { PagedResult } from '../types/employees';
import {
  InvoiceDetailDto,
  InvoiceStatusType,
  InvoiceSummaryDto,
  PaymentMethodType,
  QuotationDetailDto,
  QuotationStatusType,
  QuotationSummaryDto,
  SaveInvoicePayload,
  SaveQuotationPayload,
  SaveServicePayload,
  ServiceDto,
} from '../types/commercial';

export const commercialApi = {
  async listServices(params?: {
    search?: string;
    category?: string;
    activeOnly?: boolean;
  }): Promise<ServiceDto[]> {
    const { data } = await apiClient.get<ServiceDto[]>('/services', { params });
    return data;
  },

  async getService(serviceId: string): Promise<ServiceDto> {
    const { data } = await apiClient.get<ServiceDto>(`/services/${serviceId}`);
    return data;
  },

  async createService(payload: SaveServicePayload): Promise<ServiceDto> {
    const { data } = await apiClient.post<ServiceDto>('/services', payload);
    return data;
  },

  async updateService(serviceId: string, payload: SaveServicePayload): Promise<ServiceDto> {
    const { data } = await apiClient.put<ServiceDto>(`/services/${serviceId}`, payload);
    return data;
  },

  async setServiceActive(serviceId: string, isActive: boolean): Promise<ServiceDto> {
    const { data } = await apiClient.patch<ServiceDto>(
      `/services/${serviceId}/status`,
      null,
      { params: { isActive } }
    );
    return data;
  },

  async listQuotations(params?: {
    search?: string;
    status?: QuotationStatusType;
    clientId?: string;
    leadId?: string;
    page?: number;
    pageSize?: number;
  }): Promise<PagedResult<QuotationSummaryDto>> {
    const { data } = await apiClient.get<PagedResult<QuotationSummaryDto>>('/quotations', {
      params,
    });
    return data;
  },

  async getQuotation(quotationId: string): Promise<QuotationDetailDto> {
    const { data } = await apiClient.get<QuotationDetailDto>(`/quotations/${quotationId}`);
    return data;
  },

  async createQuotation(payload: SaveQuotationPayload): Promise<QuotationDetailDto> {
    const { data } = await apiClient.post<QuotationDetailDto>('/quotations', payload);
    return data;
  },

  async duplicateQuotation(quotationId: string): Promise<QuotationDetailDto> {
    const { data } = await apiClient.post<QuotationDetailDto>(`/quotations/${quotationId}/duplicate`);
    return data;
  },

  async changeQuotationStatus(
    quotationId: string,
    status: QuotationStatusType
  ): Promise<QuotationDetailDto> {
    const { data } = await apiClient.patch<QuotationDetailDto>(
      `/quotations/${quotationId}/status`,
      { status }
    );
    return data;
  },

  async deleteQuotation(quotationId: string): Promise<void> {
    await apiClient.delete(`/quotations/${quotationId}`);
  },

  async listInvoices(params?: {
    search?: string;
    status?: InvoiceStatusType;
    clientId?: string;
    page?: number;
    pageSize?: number;
  }): Promise<PagedResult<InvoiceSummaryDto>> {
    const { data } = await apiClient.get<PagedResult<InvoiceSummaryDto>>('/invoices', { params });
    return data;
  },

  async getInvoice(invoiceId: string): Promise<InvoiceDetailDto> {
    const { data } = await apiClient.get<InvoiceDetailDto>(`/invoices/${invoiceId}`);
    return data;
  },

  async createInvoiceDraft(payload: SaveInvoicePayload): Promise<InvoiceDetailDto> {
    const { data } = await apiClient.post<InvoiceDetailDto>('/invoices', payload);
    return data;
  },

  async updateInvoiceDraft(invoiceId: string, payload: SaveInvoicePayload): Promise<InvoiceDetailDto> {
    const { data } = await apiClient.put<InvoiceDetailDto>(`/invoices/${invoiceId}`, payload);
    return data;
  },

  async createInvoiceFromQuotation(quotationId: string): Promise<InvoiceDetailDto> {
    const { data } = await apiClient.post<InvoiceDetailDto>(`/invoices/from-quotation/${quotationId}`);
    return data;
  },

  async issueInvoice(invoiceId: string): Promise<InvoiceDetailDto> {
    const { data } = await apiClient.post<InvoiceDetailDto>(`/invoices/${invoiceId}/issue`);
    return data;
  },

  async recordInvoicePayment(
    invoiceId: string,
    payload: {
      amount: number;
      paymentMethod: PaymentMethodType;
      transactionId?: string;
      notes?: string;
    }
  ): Promise<InvoiceDetailDto> {
    const { data } = await apiClient.post<InvoiceDetailDto>(`/invoices/${invoiceId}/payments`, payload);
    return data;
  },

  async cancelInvoice(invoiceId: string, reason: string): Promise<InvoiceDetailDto> {
    const { data } = await apiClient.post<InvoiceDetailDto>(`/invoices/${invoiceId}/cancel`, { reason });
    return data;
  },

  async supersedeInvoice(invoiceId: string, reason: string): Promise<InvoiceDetailDto> {
    const { data } = await apiClient.post<InvoiceDetailDto>(`/invoices/${invoiceId}/supersede`, { reason });
    return data;
  },

  async deleteInvoice(invoiceId: string): Promise<void> {
    await apiClient.delete(`/invoices/${invoiceId}`);
  },

  async deleteService(serviceId: string): Promise<void> {
    await apiClient.delete(`/services/${serviceId}`);
  },

  async deleteAllServices(): Promise<void> {
    await apiClient.delete('/services/all');
  },
};
