export type DocumentFolderCategoryEnum =
  | 'Employees'
  | 'Leads'
  | 'Clients'
  | 'Quotations'
  | 'Invoices'
  | 'Meetings'
  | 'Projects'
  | 'CompanyDocuments';

export const DOCUMENT_FOLDERS: DocumentFolderCategoryEnum[] = [
  'CompanyDocuments',
  'Clients',
  'Leads',
  'Quotations',
  'Invoices',
  'Meetings',
  'Projects',
  'Employees',
];

export interface DocumentDto {
  id: string;
  fileName: string;
  originalFileName: string;
  mimeType: string;
  fileSizeBytes: number;
  folderCategory: DocumentFolderCategoryEnum;
  entityType: string | null;
  entityId: string | null;
  description: string | null;
  version: number;
  uploadedByEmployeeId: string;
  uploadedByEmployeeName: string;
  isPreviewable: boolean;
  createdAtUtc: string;
  updatedAtUtc: string;
}
