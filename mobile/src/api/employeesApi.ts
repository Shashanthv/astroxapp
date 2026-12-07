import { apiClient } from './client';
import {
  AccountStatusType,
  CreateEmployeeRequest,
  EmployeeActivityDashboardDto,
  EmployeeDetailDto,
  EmployeeStatusType,
  EmployeeSummaryDto,
  PagedResult,
  PermissionDto,
  PermissionOverrideDto,
  UpdateEmployeeRequest,
  UserEffectivePermissionsDto,
} from '../types/employees';

export const employeesApi = {
  async list(params: {
    search?: string;
    status?: EmployeeStatusType;
    page?: number;
    pageSize?: number;
  }): Promise<PagedResult<EmployeeSummaryDto>> {
    const { data } = await apiClient.get<PagedResult<EmployeeSummaryDto>>('/employees', {
      params: {
        ...(params.search ? { search: params.search } : {}),
        ...(params.status ? { status: params.status } : {}),
        page: params.page ?? 1,
        pageSize: params.pageSize ?? 25,
      },
    });
    return data;
  },

  async getById(employeeId: string): Promise<EmployeeDetailDto> {
    const { data } = await apiClient.get<EmployeeDetailDto>(`/employees/${employeeId}`);
    return data;
  },

  async create(payload: CreateEmployeeRequest): Promise<EmployeeDetailDto> {
    const { data } = await apiClient.post<EmployeeDetailDto>('/employees', payload);
    return data;
  },

  async update(employeeId: string, payload: UpdateEmployeeRequest): Promise<EmployeeDetailDto> {
    const { data } = await apiClient.put<EmployeeDetailDto>(`/employees/${employeeId}`, payload);
    return data;
  },

  async changeStatus(
    employeeId: string,
    payload: { accountStatus: AccountStatusType; employeeStatus: EmployeeStatusType; reason?: string }
  ): Promise<EmployeeDetailDto> {
    const { data } = await apiClient.patch<EmployeeDetailDto>(
      `/employees/${employeeId}/status`,
      payload
    );
    return data;
  },

  async resetAccess(
    employeeId: string,
    newTemporaryPassword: string,
    revokeActiveSessions = true
  ): Promise<void> {
    await apiClient.post(`/employees/${employeeId}/reset-access`, {
      newTemporaryPassword,
      revokeActiveSessions,
    });
  },

  async getActivity(employeeId: string): Promise<EmployeeActivityDashboardDto> {
    const { data } = await apiClient.get<EmployeeActivityDashboardDto>(
      `/employees/${employeeId}/activity`
    );
    return data;
  },

  async getPermissionsCatalog(): Promise<PermissionDto[]> {
    const { data } = await apiClient.get<PermissionDto[]>('/rbac/permissions');
    return data;
  },

  async getUserPermissions(userId: string): Promise<UserEffectivePermissionsDto> {
    const { data } = await apiClient.get<UserEffectivePermissionsDto>(
      `/rbac/users/${userId}/permissions`
    );
    return data;
  },

  async updateUserPermissions(
    userId: string,
    overrides: PermissionOverrideDto[]
  ): Promise<UserEffectivePermissionsDto> {
    const { data } = await apiClient.put<UserEffectivePermissionsDto>(
      `/rbac/users/${userId}/permissions`,
      { overrides }
    );
    return data;
  },
};
