export interface AuthUserDto {
  userId: string;
  employeeId: string | null;
  employeeCode: string | null;
  email: string;
  fullName: string;
  designation: string | null;
  department: string | null;
  profilePhotoUrl: string | null;
  accountStatus: string;
  roles: string[];
  permissions: string[];
}

export interface AuthTokenResponse {
  accessToken: string;
  accessTokenExpiresAtUtc: string;
  refreshToken: string;
  refreshTokenExpiresAtUtc: string;
  user: AuthUserDto;
}

export interface ProblemDetailsError {
  status?: number;
  title?: string;
  detail?: string;
  code?: string;
  errors?: Record<string, string[]>;
}

export type DashboardDatePreset =
  | 'Today'
  | 'ThisWeek'
  | 'ThisMonth'
  | 'LastMonth'
  | 'Custom';

export interface DashboardKpisDto {
  totalLeads: number;
  newLeads: number;
  qualifiedLeads: number;
  convertedLeads: number;
  totalClients: number;
  activeClients: number;
  totalQuotations: number;
  pendingQuotations: number;
  acceptedQuotations: number;
  totalInvoices: number;
  paidInvoices: number;
  unpaidInvoices: number;
  outstandingPayments: number;
  monthlyRevenue: number;
}

export interface DashboardMeetingDto {
  id: string;
  title: string;
  meetingType: string;
  meetingDate: string;
  startTime: string;
  endTime: string;
  location: string | null;
  clientOrLeadName: string | null;
  assignedEmployeeName: string;
}

export interface DashboardTaskDto {
  id: string;
  title: string;
  priority: string;
  status: string;
  dueDate: string | null;
  assignedEmployeeName: string;
  relatedClientName: string | null;
}

export interface EmployeePerformanceDto {
  employeeId: string;
  employeeCode: string;
  fullName: string;
  designation: string;
  assignedLeads: number;
  convertedLeads: number;
  completedTasks: number;
  revenueCollected: number;
}

export interface MonthlyRevenuePointDto {
  monthLabel: string;
  invoicedAmount: number;
  collectedAmount: number;
}

export interface LeadConversionPointDto {
  monthLabel: string;
  totalLeads: number;
  convertedLeads: number;
  conversionRatePercent: number;
}

export interface LeadSourceBreakdownDto {
  sourceName: string;
  count: number;
  percentage: number;
}

export interface SalesPipelineStageDto {
  stage: string;
  count: number;
  estimatedValue: number;
}

export interface MonthlyQuotationPointDto {
  monthLabel: string;
  count: number;
  totalValue: number;
  acceptedValue: number;
}

export interface InvoiceCollectionDto {
  paidAmount: number;
  partiallyPaidPendingAmount: number;
  unpaidAmount: number;
  overdueAmount: number;
}

export interface DashboardChartsDto {
  monthlyRevenue: MonthlyRevenuePointDto[];
  leadConversion: LeadConversionPointDto[];
  leadSources: LeadSourceBreakdownDto[];
  salesPipeline: SalesPipelineStageDto[];
  monthlyQuotations: MonthlyQuotationPointDto[];
  invoiceCollection: InvoiceCollectionDto;
}

export interface DashboardSummaryDto {
  scope: 'Admin' | 'Personal';
  rangeStart: string;
  rangeEnd: string;
  kpis: DashboardKpisDto;
  upcomingMeetings: DashboardMeetingDto[];
  todaysTasks: DashboardTaskDto[];
  employeePerformance: EmployeePerformanceDto[];
  charts: DashboardChartsDto;
  generatedAtUtc: string;
}

export const PERMISSIONS = {
  DASHBOARD_ADMIN: 'dashboard.view.admin',
  DASHBOARD_PERSONAL: 'dashboard.view.personal',
  EMPLOYEES_VIEW: 'employees.view',
  EMPLOYEES_MANAGE: 'employees.manage',
  ROLES_MANAGE: 'roles.manage',
  LEADS_VIEW_ALL: 'leads.view.all',
  LEADS_VIEW_ASSIGNED: 'leads.view.assigned',
  LEADS_CREATE: 'leads.create',
  LEADS_UPDATE_ALL: 'leads.update.all',
  LEADS_UPDATE_ASSIGNED: 'leads.update.assigned',
  LEADS_DELETE: 'leads.delete',
  LEADS_ASSIGN: 'leads.assign',
  LEADS_CONVERT: 'leads.convert',
  CLIENTS_VIEW_ALL: 'clients.view.all',
  CLIENTS_VIEW_PERMITTED: 'clients.view.permitted',
  CLIENTS_CREATE: 'clients.create',
  CLIENTS_UPDATE: 'clients.update',
  CLIENTS_DELETE: 'clients.delete',
  SERVICES_VIEW: 'services.view',
  SERVICES_MANAGE: 'services.manage',
  QUOTATIONS_VIEW_ALL: 'quotations.view.all',
  QUOTATIONS_VIEW_ASSIGNED: 'quotations.view.assigned',
  QUOTATIONS_CREATE: 'quotations.create',
  QUOTATIONS_UPDATE: 'quotations.update',
  INVOICES_VIEW_ALL: 'invoices.view.all',
  INVOICES_VIEW_ASSIGNED: 'invoices.view.assigned',
  INVOICES_CREATE: 'invoices.create',
  INVOICES_ISSUE: 'invoices.issue',
  INVOICES_CANCEL: 'invoices.cancel',
  PAYMENTS_RECORD: 'payments.record',
  MEETINGS_VIEW_ALL: 'meetings.view.all',
  MEETINGS_VIEW_ASSIGNED: 'meetings.view.assigned',
  MEETINGS_SCHEDULE: 'meetings.schedule',
  MEETING_NOTES_CREATE: 'meeting_notes.create',
  TASKS_VIEW_ALL: 'tasks.view.all',
  TASKS_VIEW_ASSIGNED: 'tasks.view.assigned',
  TASKS_ASSIGN: 'tasks.assign',
  TASKS_UPDATE_STATUS: 'tasks.update_status',
  REMINDERS_MANAGE_ALL: 'reminders.manage.all',
  REMINDERS_MANAGE_PERSONAL: 'reminders.manage.personal',
  DOCUMENTS_VIEW_COMPANY: 'documents.view.company',
  DOCUMENTS_VIEW_PERMITTED: 'documents.view.permitted',
  DOCUMENTS_UPLOAD: 'documents.upload',
  DOCUMENTS_MANAGE: 'documents.manage',
  REPORTS_VIEW_SALES: 'reports.view.sales',
  REPORTS_VIEW_PERFORMANCE: 'reports.view.performance',
  SETTINGS_MANAGE: 'settings.manage',
  ACTIVITY_LOGS_VIEW: 'activity_logs.view',
  NOTIFICATIONS_MANAGE: 'notifications.manage',
} as const;
