export type BusinessReportType =
  | 'LeadReport'
  | 'LeadConversion'
  | 'ClientAcquisition'
  | 'QuotationReport'
  | 'InvoiceReport'
  | 'PaymentCollection'
  | 'PendingPayments'
  | 'RevenueSummary'
  | 'ServiceRevenue'
  | 'EmployeePerformance'
  | 'TaskCompletion';

export const BUSINESS_REPORT_CATALOG: {
  type: BusinessReportType;
  label: string;
  permissionKind: 'sales' | 'performance';
}[] = [
  { type: 'RevenueSummary', label: 'Revenue Summary', permissionKind: 'sales' },
  { type: 'LeadReport', label: 'Lead Report', permissionKind: 'sales' },
  { type: 'LeadConversion', label: 'Lead Conversion', permissionKind: 'sales' },
  { type: 'ClientAcquisition', label: 'Client Acquisition', permissionKind: 'sales' },
  { type: 'QuotationReport', label: 'Quotation Report', permissionKind: 'sales' },
  { type: 'InvoiceReport', label: 'Invoice Report', permissionKind: 'sales' },
  { type: 'PaymentCollection', label: 'Payment Collection', permissionKind: 'sales' },
  { type: 'PendingPayments', label: 'Pending Payments', permissionKind: 'sales' },
  { type: 'ServiceRevenue', label: 'Service Revenue', permissionKind: 'sales' },
  { type: 'EmployeePerformance', label: 'Employee Performance', permissionKind: 'performance' },
  { type: 'TaskCompletion', label: 'Task Completion', permissionKind: 'performance' },
];

export interface ReportKpiDto {
  label: string;
  value: string;
}

export interface ReportResponseDto {
  reportType: BusinessReportType;
  title: string;
  description: string;
  fromDate: string;
  toDate: string;
  employeeId: string | null;
  summaryKpis: ReportKpiDto[];
  columns: string[];
  rows: string[][];
  generatedAtUtc: string;
}

export interface ActivityLogDto {
  id: string;
  action: string;
  entityType: string;
  entityId: string | null;
  summary: string;
  actorName: string;
  occurredAt: string;
}
