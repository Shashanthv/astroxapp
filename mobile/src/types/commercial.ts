export type PricingModelType = 'OneTime' | 'Monthly' | 'Yearly' | 'PerCampaign' | 'Custom';
export type BillingFrequencyType = 'OneTime' | 'Monthly' | 'Quarterly' | 'Yearly' | 'Custom';
export type QuotationStatusType = 'Draft' | 'Sent' | 'Viewed' | 'Accepted' | 'Rejected' | 'Expired';

export const QUOTATION_STATUSES: QuotationStatusType[] = [
  'Draft',
  'Sent',
  'Viewed',
  'Accepted',
  'Rejected',
  'Expired',
];

export type InvoiceStatusType =
  | 'Draft'
  | 'Issued'
  | 'PartiallyPaid'
  | 'Paid'
  | 'Overdue'
  | 'Cancelled';

export const INVOICE_STATUSES: InvoiceStatusType[] = [
  'Draft',
  'Issued',
  'PartiallyPaid',
  'Paid',
  'Overdue',
  'Cancelled',
];

export type PaymentMethodType = 'BankTransfer' | 'Upi' | 'Card' | 'Cash' | 'Cheque' | 'Other';

export interface ServicePackageDto {
  id: string;
  packageName: string;
  description: string | null;
  price: number;
  discountPercentage: number;
  billingFrequency: BillingFrequencyType;
  duration: string | null;
  deliverables: string | null;
  isActive: boolean;
  displayOrder: number;
}

export interface ServiceDto {
  id: string;
  name: string;
  category: string;
  shortDescription: string;
  fullDescription: string | null;
  pricingModel: PricingModelType;
  basePrice: number;
  discountPercentage: number;
  gstPercentage: number;
  billingFrequency: BillingFrequencyType;
  serviceDuration: string | null;
  deliverables: string | null;
  termsAndConditions: string | null;
  imageUrl: string | null;
  isActive: boolean;
  packages: ServicePackageDto[];
  createdAtUtc: string;
}

export interface SaveServicePackagePayload {
  packageName: string;
  description?: string | null;
  price: number;
  discountPercentage: number;
  billingFrequency: BillingFrequencyType;
  duration?: string | null;
  deliverables?: string | null;
  isActive?: boolean;
  displayOrder?: number;
}

export interface SaveServicePayload {
  name: string;
  category: string;
  shortDescription: string;
  fullDescription?: string | null;
  pricingModel: PricingModelType;
  basePrice: number;
  discountPercentage: number;
  gstPercentage: number;
  billingFrequency: BillingFrequencyType;
  serviceDuration?: string | null;
  deliverables?: string | null;
  termsAndConditions?: string | null;
  imageUrl?: string | null;
  isActive?: boolean;
  packages?: SaveServicePackagePayload[];
}

export interface QuotationSummaryDto {
  id: string;
  quotationNumber: string;
  quotationDate: string;
  expiryDate: string;
  clientId: string | null;
  leadId: string | null;
  clientNameSnapshot: string;
  status: QuotationStatusType;
  subtotal: number;
  discountTotal: number;
  taxTotal: number;
  customCharges: number;
  grandTotal: number;
  assignedEmployeeId: string | null;
  assignedEmployeeName: string | null;
  createdAtUtc: string;
}

export interface QuotationItemDto {
  id: string;
  serviceId: string | null;
  servicePackageId: string | null;
  itemName: string;
  description: string | null;
  quantity: number;
  unitPrice: number;
  discountPercentage: number;
  discountAmount: number;
  gstPercentage: number;
  taxAmount: number;
  lineTotal: number;
  displayOrder: number;
}

export interface QuotationDetailDto {
  id: string;
  quotationNumber: string;
  quotationDate: string;
  expiryDate: string;
  clientId: string | null;
  leadId: string | null;
  clientNameSnapshot: string;
  clientAddressSnapshot: string | null;
  clientGstSnapshot: string | null;
  status: QuotationStatusType;
  subtotal: number;
  discountTotal: number;
  taxTotal: number;
  customCharges: number;
  grandTotal: number;
  paymentTerms: string | null;
  projectTimeline: string | null;
  additionalNotes: string | null;
  termsAndConditions: string | null;
  assignedEmployeeId: string | null;
  assignedEmployeeName: string | null;
  items: QuotationItemDto[];
  createdAtUtc: string;
  updatedAtUtc: string;
}

export interface SaveQuotationItemPayload {
  serviceId?: string | null;
  servicePackageId?: string | null;
  itemName: string;
  description?: string | null;
  quantity: number;
  unitPrice: number;
  discountPercentage: number;
  gstPercentage: number;
}

export interface SaveQuotationPayload {
  quotationDate: string;
  expiryDate: string;
  clientId?: string | null;
  leadId?: string | null;
  clientNameOverride?: string | null;
  clientAddressOverride?: string | null;
  clientGstOverride?: string | null;
  customCharges: number;
  paymentTerms?: string | null;
  projectTimeline?: string | null;
  additionalNotes?: string | null;
  termsAndConditions?: string | null;
  saveAsDraft: boolean;
  items: SaveQuotationItemPayload[];
}

export interface InvoiceSummaryDto {
  id: string;
  invoiceNumber: string;
  invoiceDate: string;
  dueDate: string;
  clientId: string;
  clientNameSnapshot: string;
  status: InvoiceStatusType;
  totalAmount: number;
  amountPaid: number;
  balanceDue: number;
  isInterState: boolean;
  createdAtUtc: string;
}

export interface InvoiceItemDto {
  id: string;
  serviceId: string | null;
  itemName: string;
  description: string | null;
  hsnSacCode: string | null;
  quantity: number;
  unitPrice: number;
  discountAmount: number;
  taxableAmount: number;
  gstPercentage: number;
  cgstAmount: number;
  sgstAmount: number;
  igstAmount: number;
  lineTotal: number;
  displayOrder: number;
}

export interface PaymentDto {
  id: string;
  paymentReference: string;
  paymentDateUtc: string;
  amount: number;
  paymentMethod: PaymentMethodType;
  transactionId: string | null;
  notes: string | null;
  recordedByEmployeeName: string;
}

export interface InvoiceDetailDto {
  id: string;
  invoiceNumber: string;
  invoiceDate: string;
  dueDate: string;
  clientId: string;
  quotationId: string | null;
  clientNameSnapshot: string;
  billingAddressSnapshot: string | null;
  clientGstSnapshot: string | null;
  placeOfSupplyStateCode: string | null;
  isInterState: boolean;
  status: InvoiceStatusType;
  subtotal: number;
  discountTotal: number;
  taxableAmount: number;
  cgstTotal: number;
  sgstTotal: number;
  igstTotal: number;
  totalAmount: number;
  amountPaid: number;
  balanceDue: number;
  paymentInstructions: string | null;
  bankDetailsSnapshot: string | null;
  upiIdSnapshot: string | null;
  notes: string | null;
  termsAndConditions: string | null;
  issuedAtUtc: string | null;
  cancelledAtUtc: string | null;
  cancellationReason: string | null;
  supersededByInvoiceId: string | null;
  items: InvoiceItemDto[];
  payments: PaymentDto[];
  createdAtUtc: string;
  updatedAtUtc: string;
}

export interface SaveInvoiceItemPayload {
  serviceId?: string | null;
  itemName: string;
  description?: string | null;
  hsnSacCode?: string | null;
  quantity: number;
  unitPrice: number;
  discountAmount: number;
  gstPercentage: number;
}

export interface SaveInvoicePayload {
  invoiceDate: string;
  dueDate: string;
  clientId: string;
  quotationId?: string | null;
  placeOfSupplyStateCode?: string | null;
  isInterStateOverride?: boolean | null;
  paymentInstructions?: string | null;
  notes?: string | null;
  termsAndConditions?: string | null;
  items: SaveInvoiceItemPayload[];
}
