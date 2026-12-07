export type EmployeeStatusType = 'Active' | 'OnLeave' | 'Deactivated';
export type AccountStatusType = 'PendingApproval' | 'Active' | 'Suspended' | 'Deactivated';

export interface PagedResult<T> {
  items: T[];
  page: number;
  pageSize: number;
  totalCount: number;
  totalPages: number;
}

export interface EmployeeSummaryDto {
  id: string;
  userId: string;
  employeeCode: string;
  fullName: string;
  email: string;
  mobileNumber: string;
  designation: string;
  department: string;
  joiningDate: string;
  employeeStatus: string;
  accountStatus: string;
  profilePhotoUrl: string | null;
  reportingManagerId: string | null;
  reportingManagerName: string | null;
  roles: string[];
}

export interface EmployeeDetailDto extends EmployeeSummaryDto {
  lastLoginAtUtc: string | null;
  effectivePermissions: string[];
  createdAtUtc: string;
}

export interface CreateEmployeeRequest {
  fullName: string;
  email: string;
  mobileNumber: string;
  designation: string;
  department: string;
  joiningDate: string;
  roleName: 'Admin' | 'Employee';
  initialPassword: string;
  reportingManagerId?: string | null;
  profilePhotoUrl?: string | null;
  activateImmediately: boolean;
}

export interface UpdateEmployeeRequest {
  fullName: string;
  mobileNumber: string;
  designation: string;
  department: string;
  joiningDate: string;
  roleName: 'Admin' | 'Employee';
  employeeStatus: EmployeeStatusType;
  reportingManagerId?: string | null;
  profilePhotoUrl?: string | null;
}

export interface EmployeeActivityDashboardDto {
  employeeId: string;
  employeeCode: string;
  fullName: string;
  assignedLeadsCount: number;
  convertedLeadsCount: number;
  assignedClientsCount: number;
  completedTasksCount: number;
  pendingTasksCount: number;
  meetingsCount: number;
  assignedLeads: {
    id: string;
    leadCode: string;
    businessName: string;
    status: string;
    priority: string;
    estimatedBudget: number | null;
    nextFollowUpAt: string | null;
  }[];
  assignedClients: {
    id: string;
    clientCode: string;
    businessName: string;
    status: string;
    clientSince: string;
  }[];
  tasks: {
    id: string;
    title: string;
    priority: string;
    status: string;
    dueDate: string | null;
    completedAt: string | null;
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
  recentActivities: {
    id: string;
    action: string;
    entityType: string;
    summary: string;
    occurredAtUtc: string;
  }[];
}

export interface PermissionDto {
  id: string;
  code: string;
  module: string;
  name: string;
  description: string;
}

export interface PermissionOverrideDto {
  permissionCode: string;
  isGranted: boolean;
}

export interface UserEffectivePermissionsDto {
  userId: string;
  email: string;
  roles: string[];
  rolePermissions: string[];
  userOverrides: PermissionOverrideDto[];
  effectivePermissions: string[];
}
