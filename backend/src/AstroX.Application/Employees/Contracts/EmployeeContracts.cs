using AstroX.Application.Common;
using AstroX.Domain.Enums;

namespace AstroX.Application.Employees.Contracts;

public sealed record EmployeeListQuery(
    string? Search = null,
    EmployeeStatus? Status = null,
    string? Department = null,
    int Page = 1,
    int PageSize = 20);

public sealed record EmployeeSummaryDto(
    Guid Id,
    Guid UserId,
    string EmployeeCode,
    string FullName,
    string Email,
    string MobileNumber,
    string Designation,
    string Department,
    DateOnly JoiningDate,
    string EmployeeStatus,
    string AccountStatus,
    string? ProfilePhotoUrl,
    Guid? ReportingManagerId,
    string? ReportingManagerName,
    IReadOnlyCollection<string> Roles);

public sealed record EmployeeDetailDto(
    Guid Id,
    Guid UserId,
    string EmployeeCode,
    string FullName,
    string Email,
    string MobileNumber,
    string Designation,
    string Department,
    DateOnly JoiningDate,
    string EmployeeStatus,
    string AccountStatus,
    string? ProfilePhotoUrl,
    Guid? ReportingManagerId,
    string? ReportingManagerName,
    DateTime? LastLoginAtUtc,
    IReadOnlyCollection<string> Roles,
    IReadOnlyCollection<string> EffectivePermissions,
    DateTime CreatedAtUtc);

public sealed record CreateEmployeeRequest(
    string FullName,
    string Email,
    string MobileNumber,
    string Designation,
    string Department,
    DateOnly JoiningDate,
    string RoleName,
    string InitialPassword,
    Guid? ReportingManagerId = null,
    string? ProfilePhotoUrl = null,
    bool ActivateImmediately = true);

public sealed record UpdateEmployeeRequest(
    string FullName,
    string MobileNumber,
    string Designation,
    string Department,
    DateOnly JoiningDate,
    string RoleName,
    EmployeeStatus EmployeeStatus,
    Guid? ReportingManagerId = null,
    string? ProfilePhotoUrl = null);

public sealed record ChangeEmployeeStatusRequest(
    AccountStatus AccountStatus,
    EmployeeStatus EmployeeStatus,
    string? Reason = null);

public sealed record ResetEmployeeAccessRequest(
    string NewTemporaryPassword,
    bool RevokeActiveSessions = true);

public sealed record EmployeeLeadItemDto(
    Guid Id,
    string LeadCode,
    string BusinessName,
    string Status,
    string Priority,
    decimal? EstimatedBudget,
    DateTime? NextFollowUpAt);

public sealed record EmployeeClientItemDto(
    Guid Id,
    string ClientCode,
    string BusinessName,
    string Status,
    DateOnly ClientSince);

public sealed record EmployeeTaskItemDto(
    Guid Id,
    string Title,
    string Priority,
    string Status,
    DateTime? DueDate,
    DateTime? CompletedAt);

public sealed record EmployeeMeetingItemDto(
    Guid Id,
    string Title,
    string MeetingType,
    string Status,
    DateOnly MeetingDate,
    TimeOnly StartTime,
    TimeOnly EndTime);

public sealed record EmployeeAuditItemDto(
    Guid Id,
    string Action,
    string EntityType,
    string Summary,
    DateTime OccurredAtUtc);

public sealed record EmployeeActivityDashboardDto(
    Guid EmployeeId,
    string EmployeeCode,
    string FullName,
    int AssignedLeadsCount,
    int ConvertedLeadsCount,
    int AssignedClientsCount,
    int CompletedTasksCount,
    int PendingTasksCount,
    int MeetingsCount,
    IReadOnlyList<EmployeeLeadItemDto> AssignedLeads,
    IReadOnlyList<EmployeeClientItemDto> AssignedClients,
    IReadOnlyList<EmployeeTaskItemDto> Tasks,
    IReadOnlyList<EmployeeMeetingItemDto> Meetings,
    IReadOnlyList<EmployeeAuditItemDto> RecentActivities);

public interface IEmployeeRepository
{
    Task<PagedResult<EmployeeSummaryDto>> SearchAsync(
        EmployeeListQuery query,
        bool includeAccountStatus,
        CancellationToken cancellationToken);

    Task<EmployeeDetailDto?> GetDetailByIdAsync(
        Guid employeeId,
        bool includeConfidentialDetails,
        CancellationToken cancellationToken);

    Task<Domain.Entities.Identity.Employee?> GetTrackedEmployeeWithUserAsync(
        Guid employeeId,
        CancellationToken cancellationToken);

    Task<bool> EmailExistsAsync(string normalizedEmail, CancellationToken cancellationToken);
    Task<bool> EmployeeExistsAsync(Guid employeeId, CancellationToken cancellationToken);
    Task<Domain.Entities.Identity.Role?> GetRoleByNameAsync(string normalizedRoleName, CancellationToken cancellationToken);
    Task<string> GenerateNextEmployeeCodeAsync(CancellationToken cancellationToken);

    Task AddEmployeeAsync(
        Domain.Entities.Identity.User user,
        Domain.Entities.Identity.UserRole userRole,
        Domain.Entities.Identity.Employee employee,
        CancellationToken cancellationToken);

    Task ReplaceUserRoleAsync(Guid userId, Guid roleId, Guid actorUserId, CancellationToken cancellationToken);
    Task RevokeAllUserSessionsAsync(Guid userId, string reason, Guid actorUserId, CancellationToken cancellationToken);

    Task<EmployeeActivityDashboardDto?> GetActivityDashboardAsync(
        Guid employeeId,
        bool includeConfidentialAuditLogs,
        CancellationToken cancellationToken);

    Task SaveChangesAsync(CancellationToken cancellationToken);
}

public interface IEmployeeService
{
    Task<Result<PagedResult<EmployeeSummaryDto>>> ListAsync(EmployeeListQuery query, CancellationToken cancellationToken);
    Task<Result<EmployeeDetailDto>> GetByIdAsync(Guid employeeId, CancellationToken cancellationToken);
    Task<Result<EmployeeDetailDto>> CreateAsync(CreateEmployeeRequest request, CancellationToken cancellationToken);
    Task<Result<EmployeeDetailDto>> UpdateAsync(Guid employeeId, UpdateEmployeeRequest request, CancellationToken cancellationToken);
    Task<Result<EmployeeDetailDto>> ChangeStatusAsync(Guid employeeId, ChangeEmployeeStatusRequest request, CancellationToken cancellationToken);
    Task<Result> ResetAccessAsync(Guid employeeId, ResetEmployeeAccessRequest request, CancellationToken cancellationToken);
    Task<Result<EmployeeActivityDashboardDto>> GetActivityDashboardAsync(Guid employeeId, CancellationToken cancellationToken);
}
