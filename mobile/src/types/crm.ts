export type LeadPriorityType = 'Low' | 'Medium' | 'High' | 'Urgent';
export type LeadStatusType =
  | 'New'
  | 'Contacted'
  | 'Interested'
  | 'MeetingScheduled'
  | 'ProposalSent'
  | 'Negotiation'
  | 'Won'
  | 'Lost';

export const LEAD_STATUSES: LeadStatusType[] = [
  'New',
  'Contacted',
  'Interested',
  'MeetingScheduled',
  'ProposalSent',
  'Negotiation',
  'Won',
  'Lost',
];

export type ClientStatusType = 'Active' | 'Inactive' | 'OnHold' | 'Churned';

export interface LeadSourceDto {
  id: string;
  code: string;
  name: string;
}

export interface LeadSummaryDto {
  id: string;
  leadCode: string;
  businessName: string;
  contactPerson: string;
  phoneNumber: string;
  whatsAppNumber: string | null;
  email: string | null;
  city: string | null;
  leadSourceName: string;
  estimatedBudget: number | null;
  currency: string;
  priority: LeadPriorityType;
  status: LeadStatusType;
  assignedEmployeeId: string | null;
  assignedEmployeeName: string | null;
  nextFollowUpAt: string | null;
  convertedClientId: string | null;
  createdAtUtc: string;
  updatedAtUtc: string;
}

export interface LeadActivityDto {
  id: string;
  activityType: string;
  title: string;
  description: string | null;
  previousStatus: string | null;
  newStatus: string | null;
  performedByEmployeeId: string | null;
  performedByEmployeeName: string | null;
  occurredAtUtc: string;
}

export interface LeadDetailDto {
  id: string;
  leadCode: string;
  businessName: string;
  contactPerson: string;
  phoneNumber: string;
  whatsAppNumber: string | null;
  email: string | null;
  businessCategory: string | null;
  website: string | null;
  businessAddress: string | null;
  city: string | null;
  leadSourceId: string;
  leadSourceName: string;
  estimatedBudget: number | null;
  currency: string;
  priority: LeadPriorityType;
  status: LeadStatusType;
  assignedEmployeeId: string | null;
  assignedEmployeeName: string | null;
  nextFollowUpAt: string | null;
  additionalNotes: string | null;
  convertedClientId: string | null;
  convertedAtUtc: string | null;
  interestedServiceIds: string[];
  activities: LeadActivityDto[];
  createdAtUtc: string;
  updatedAtUtc: string;
}

export interface DuplicateLeadMatchDto {
  id: string;
  leadCode: string;
  businessName: string;
  contactPerson: string;
  phoneNumber: string;
  email: string | null;
  status: string;
  matchReason: string;
}

export interface CreateLeadPayload {
  businessName: string;
  contactPerson: string;
  phoneNumber: string;
  whatsAppNumber?: string | null;
  email?: string | null;
  businessCategory?: string | null;
  website?: string | null;
  businessAddress?: string | null;
  city?: string | null;
  leadSourceId: string;
  estimatedBudget?: number | null;
  priority: LeadPriorityType;
  assignedEmployeeId?: string | null;
  status: LeadStatusType;
  nextFollowUpAt?: string | null;
  additionalNotes?: string | null;
  interestedServiceIds?: string[];
  ignoreDuplicateWarning?: boolean;
}

export interface ClientSummaryDto {
  id: string;
  clientCode: string;
  businessName: string;
  contactPerson: string;
  mobileNumber: string;
  whatsAppNumber: string | null;
  email: string | null;
  industry: string | null;
  status: ClientStatusType;
  clientSince: string;
  assignedAccountManagerId: string | null;
  assignedAccountManagerName: string | null;
}

export interface ClientContactDto {
  id: string;
  fullName: string;
  designation: string | null;
  email: string | null;
  phoneNumber: string;
  whatsAppNumber: string | null;
  isPrimary: boolean;
}

export interface ClientTimelineEntryDto {
  id: string;
  category: string;
  title: string;
  description: string | null;
  actorName: string | null;
  occurredAtUtc: string;
}

export interface ClientDetailDto extends ClientSummaryDto {
  website: string | null;
  businessAddress: string | null;
  gstNumber: string | null;
  notes: string | null;
  originLeadId: string | null;
  contacts: ClientContactDto[];
  purchasedServices: {
    id: string;
    serviceId: string;
    serviceName: string;
    status: string;
    startDate: string;
    endDate: string | null;
    agreedPrice: number;
    billingFrequency: string;
  }[];
  quotations: {
    id: string;
    quotationNumber: string;
    quotationDate: string;
    expiryDate: string;
    status: string;
    grandTotal: number;
  }[];
  invoices: {
    id: string;
    invoiceNumber: string;
    invoiceDate: string;
    dueDate: string;
    status: string;
    totalAmount: number;
    balanceDue: number;
  }[];
  payments: {
    id: string;
    paymentReference: string;
    paymentDateUtc: string;
    amount: number;
    paymentMethod: string;
    invoiceNumber: string;
  }[];
  meetings: {
    id: string;
    title: string;
    meetingType: string;
    status: string;
    meetingDate: string;
    startTime: string;
    endTime: string;
  }[];
  createdAtUtc: string;
}

export interface CreateClientPayload {
  businessName: string;
  contactPerson: string;
  mobileNumber: string;
  whatsAppNumber?: string | null;
  email?: string | null;
  website?: string | null;
  businessAddress?: string | null;
  gstNumber?: string | null;
  industry?: string | null;
  assignedAccountManagerId?: string | null;
  clientSince?: string | null;
  status: ClientStatusType;
  notes?: string | null;
}
