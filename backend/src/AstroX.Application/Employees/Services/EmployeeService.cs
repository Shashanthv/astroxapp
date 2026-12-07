using AstroX.Application.Common;
using AstroX.Application.Common.Interfaces;
using AstroX.Application.Employees.Contracts;
using AstroX.Domain.Entities.Identity;
using AstroX.Domain.Enums;
using AstroX.Domain.Security;

namespace AstroX.Application.Employees.Services;

public sealed class EmployeeService(
    IEmployeeRepository employeeRepository,
    IPasswordHasher passwordHasher,
    IPermissionCacheService permissionCacheService,
    ICurrentUserService currentUserService,
    IAuditLogger auditLogger) : IEmployeeService
{
    public async Task<Result<PagedResult<EmployeeSummaryDto>>> ListAsync(
        EmployeeListQuery query,
        CancellationToken cancellationToken)
    {
        var userId = currentUserService.UserId;
        if (!userId.HasValue)
            return Result<PagedResult<EmployeeSummaryDto>>.Failure("auth.unauthorized", "User is not authenticated.", 401);

        var permissions = await permissionCacheService.GetEffectivePermissionsAsync(userId.Value, cancellationToken);
        var includeAccountStatus = permissions.Contains(PermissionCodes.EmployeesManage);

        var page = Math.Max(1, query.Page);
        var pageSize = Math.Clamp(query.PageSize, 1, 100);
        var normalizedQuery = query with { Page = page, PageSize = pageSize };

        var paged = await employeeRepository.SearchAsync(normalizedQuery, includeAccountStatus, cancellationToken);
        return Result<PagedResult<EmployeeSummaryDto>>.Success(paged);
    }

    public async Task<Result<EmployeeDetailDto>> GetByIdAsync(Guid employeeId, CancellationToken cancellationToken)
    {
        var userId = currentUserService.UserId;
        if (!userId.HasValue)
            return Result<EmployeeDetailDto>.Failure("auth.unauthorized", "User is not authenticated.", 401);

        var permissions = await permissionCacheService.GetEffectivePermissionsAsync(userId.Value, cancellationToken);
        var isManager = permissions.Contains(PermissionCodes.EmployeesManage);
        var isSelf = currentUserService.EmployeeId == employeeId;

        var detail = await employeeRepository.GetDetailByIdAsync(
            employeeId,
            includeConfidentialDetails: isManager || isSelf,
            cancellationToken);

        return detail is null
            ? Result<EmployeeDetailDto>.Failure("employees.not_found", "Employee not found.", 404)
            : Result<EmployeeDetailDto>.Success(detail);
    }

    public async Task<Result<EmployeeDetailDto>> CreateAsync(
        CreateEmployeeRequest request,
        CancellationToken cancellationToken)
    {
        var actorId = currentUserService.UserId;
        if (!actorId.HasValue)
            return Result<EmployeeDetailDto>.Failure("auth.unauthorized", "User is not authenticated.", 401);

        var normalizedEmail = request.Email.Trim().ToUpperInvariant();
        if (await employeeRepository.EmailExistsAsync(normalizedEmail, cancellationToken))
            return Result<EmployeeDetailDto>.Failure("employees.duplicate_email", "An employee with this email already exists.", 409);

        var role = await employeeRepository.GetRoleByNameAsync(request.RoleName.Trim().ToUpperInvariant(), cancellationToken);
        if (role is null)
            return Result<EmployeeDetailDto>.Failure("employees.invalid_role", $"Role '{request.RoleName}' does not exist.", 400);

        if (request.ReportingManagerId.HasValue &&
            !await employeeRepository.EmployeeExistsAsync(request.ReportingManagerId.Value, cancellationToken))
        {
            return Result<EmployeeDetailDto>.Failure("employees.invalid_manager", "Reporting manager was not found.", 400);
        }

        var employeeCode = await employeeRepository.GenerateNextEmployeeCodeAsync(cancellationToken);
        var passwordHash = passwordHasher.Hash(request.InitialPassword);
        var accountStatus = request.ActivateImmediately ? AccountStatus.Active : AccountStatus.PendingApproval;

        var user = User.Create(
            request.Email,
            passwordHash,
            accountStatus,
            emailVerified: true,
            createdBy: actorId.Value);

        var userRole = new UserRole
        {
            UserId = user.Id,
            RoleId = role.Id,
            CreatedBy = actorId.Value,
            UpdatedBy = actorId.Value
        };

        var employee = Employee.Create(
            user.Id,
            employeeCode,
            request.FullName,
            request.Email,
            request.MobileNumber,
            request.Designation,
            request.Department,
            request.JoiningDate,
            request.ReportingManagerId,
            request.ProfilePhotoUrl,
            actorId.Value);

        await employeeRepository.AddEmployeeAsync(user, userRole, employee, cancellationToken);
        await employeeRepository.SaveChangesAsync(cancellationToken);
        await permissionCacheService.CacheSecurityStampAsync(user.Id, user.SecurityStamp, cancellationToken);

        await auditLogger.LogAsync(
            "Employees.Created",
            "Employee",
            employee.Id,
            $"Created employee '{employee.FullName}' ({employee.EmployeeCode}) with role '{role.Name}'.",
            metadata: new { employee.EmployeeCode, employee.Email, Role = role.Name, AccountStatus = accountStatus.ToString() },
            userId: actorId,
            employeeId: currentUserService.EmployeeId,
            cancellationToken: cancellationToken);

        var created = await employeeRepository.GetDetailByIdAsync(employee.Id, true, cancellationToken);
        return Result<EmployeeDetailDto>.Success(created!);
    }

    public async Task<Result<EmployeeDetailDto>> UpdateAsync(
        Guid employeeId,
        UpdateEmployeeRequest request,
        CancellationToken cancellationToken)
    {
        var actorId = currentUserService.UserId;
        if (!actorId.HasValue)
            return Result<EmployeeDetailDto>.Failure("auth.unauthorized", "User is not authenticated.", 401);

        var employee = await employeeRepository.GetTrackedEmployeeWithUserAsync(employeeId, cancellationToken);
        if (employee is null)
            return Result<EmployeeDetailDto>.Failure("employees.not_found", "Employee not found.", 404);

        if (request.ReportingManagerId == employeeId)
            return Result<EmployeeDetailDto>.Failure("employees.self_manager", "An employee cannot report to themselves.", 400);

        if (request.ReportingManagerId.HasValue &&
            !await employeeRepository.EmployeeExistsAsync(request.ReportingManagerId.Value, cancellationToken))
        {
            return Result<EmployeeDetailDto>.Failure("employees.invalid_manager", "Reporting manager was not found.", 400);
        }

        var role = await employeeRepository.GetRoleByNameAsync(request.RoleName.Trim().ToUpperInvariant(), cancellationToken);
        if (role is null)
            return Result<EmployeeDetailDto>.Failure("employees.invalid_role", $"Role '{request.RoleName}' does not exist.", 400);

        // Guard against accidentally removing the last active Admin
        var currentlyAdmin = employee.User.UserRoles.Any(ur =>
            string.Equals(ur.Role.Name, RoleNames.Admin, StringComparison.OrdinalIgnoreCase));
        if (currentlyAdmin && !string.Equals(role.Name, RoleNames.Admin, StringComparison.OrdinalIgnoreCase))
        {
            if (employee.UserId == actorId.Value)
                return Result<EmployeeDetailDto>.Failure("employees.cannot_demote_self", "You cannot remove your own Admin role.", 400);
        }

        employee.UpdateProfile(
            request.FullName,
            request.MobileNumber,
            request.Designation,
            request.Department,
            request.ReportingManagerId,
            request.ProfilePhotoUrl,
            actorId.Value);

        employee.ChangeStatus(request.EmployeeStatus, actorId.Value);
        await employeeRepository.ReplaceUserRoleAsync(employee.UserId, role.Id, actorId.Value, cancellationToken);

        if (request.EmployeeStatus == EmployeeStatus.Deactivated)
        {
            employee.User.ChangeStatus(AccountStatus.Deactivated, actorId.Value);
            await employeeRepository.RevokeAllUserSessionsAsync(employee.UserId, "Employee deactivated", actorId.Value, cancellationToken);
        }

        await employeeRepository.SaveChangesAsync(cancellationToken);
        await permissionCacheService.InvalidateUserAsync(employee.UserId, cancellationToken);
        await permissionCacheService.CacheSecurityStampAsync(employee.UserId, employee.User.SecurityStamp, cancellationToken);

        await auditLogger.LogAsync(
            "Employees.Updated",
            "Employee",
            employee.Id,
            $"Updated employee '{employee.FullName}' ({employee.EmployeeCode}).",
            metadata: new { employee.Designation, employee.Department, Role = role.Name, Status = request.EmployeeStatus.ToString() },
            userId: actorId,
            employeeId: currentUserService.EmployeeId,
            cancellationToken: cancellationToken);

        var updated = await employeeRepository.GetDetailByIdAsync(employee.Id, true, cancellationToken);
        return Result<EmployeeDetailDto>.Success(updated!);
    }

    public async Task<Result<EmployeeDetailDto>> ChangeStatusAsync(
        Guid employeeId,
        ChangeEmployeeStatusRequest request,
        CancellationToken cancellationToken)
    {
        var actorId = currentUserService.UserId;
        if (!actorId.HasValue)
            return Result<EmployeeDetailDto>.Failure("auth.unauthorized", "User is not authenticated.", 401);

        var employee = await employeeRepository.GetTrackedEmployeeWithUserAsync(employeeId, cancellationToken);
        if (employee is null)
            return Result<EmployeeDetailDto>.Failure("employees.not_found", "Employee not found.", 404);

        if (employee.UserId == actorId.Value && request.AccountStatus != AccountStatus.Active)
            return Result<EmployeeDetailDto>.Failure("employees.cannot_suspend_self", "Administrators cannot suspend or deactivate their own active account.", 400);

        employee.User.ChangeStatus(request.AccountStatus, actorId.Value);
        employee.ChangeStatus(request.EmployeeStatus, actorId.Value);

        if (request.AccountStatus is AccountStatus.Suspended or AccountStatus.Deactivated)
        {
            await employeeRepository.RevokeAllUserSessionsAsync(
                employee.UserId,
                string.IsNullOrWhiteSpace(request.Reason) ? $"Account {request.AccountStatus}" : request.Reason!,
                actorId.Value,
                cancellationToken);
        }

        await employeeRepository.SaveChangesAsync(cancellationToken);
        await permissionCacheService.InvalidateUserAsync(employee.UserId, cancellationToken);
        await permissionCacheService.CacheSecurityStampAsync(employee.UserId, employee.User.SecurityStamp, cancellationToken);

        await auditLogger.LogAsync(
            "Employees.StatusChanged",
            "Employee",
            employee.Id,
            $"Changed status for '{employee.FullName}' to Account={request.AccountStatus}, Employee={request.EmployeeStatus}.",
            metadata: new { request.AccountStatus, request.EmployeeStatus, request.Reason },
            userId: actorId,
            employeeId: currentUserService.EmployeeId,
            cancellationToken: cancellationToken);

        var detail = await employeeRepository.GetDetailByIdAsync(employee.Id, true, cancellationToken);
        return Result<EmployeeDetailDto>.Success(detail!);
    }

    public async Task<Result> ResetAccessAsync(
        Guid employeeId,
        ResetEmployeeAccessRequest request,
        CancellationToken cancellationToken)
    {
        var actorId = currentUserService.UserId;
        if (!actorId.HasValue)
            return Result.Failure("auth.unauthorized", "User is not authenticated.", 401);

        var employee = await employeeRepository.GetTrackedEmployeeWithUserAsync(employeeId, cancellationToken);
        if (employee is null)
            return Result.Failure("employees.not_found", "Employee not found.", 404);

        employee.User.SetPasswordHash(passwordHasher.Hash(request.NewTemporaryPassword), actorId.Value);

        if (request.RevokeActiveSessions)
        {
            await employeeRepository.RevokeAllUserSessionsAsync(
                employee.UserId,
                "Administrator reset access credentials",
                actorId.Value,
                cancellationToken);
        }

        await employeeRepository.SaveChangesAsync(cancellationToken);
        await permissionCacheService.CacheSecurityStampAsync(employee.UserId, employee.User.SecurityStamp, cancellationToken);

        await auditLogger.LogAsync(
            "Employees.AccessReset",
            "Employee",
            employee.Id,
            $"Administrator reset credentials for '{employee.FullName}' ({employee.EmployeeCode}).",
            userId: actorId,
            employeeId: currentUserService.EmployeeId,
            cancellationToken: cancellationToken);

        return Result.Success();
    }

    public async Task<Result<EmployeeActivityDashboardDto>> GetActivityDashboardAsync(
        Guid employeeId,
        CancellationToken cancellationToken)
    {
        var actorId = currentUserService.UserId;
        if (!actorId.HasValue)
            return Result<EmployeeActivityDashboardDto>.Failure("auth.unauthorized", "User is not authenticated.", 401);

        var permissions = await permissionCacheService.GetEffectivePermissionsAsync(actorId.Value, cancellationToken);
        var isManager = permissions.Contains(PermissionCodes.EmployeesManage) ||
                        permissions.Contains(PermissionCodes.ReportsViewPerformance);
        var isSelf = currentUserService.EmployeeId == employeeId;

        if (!isManager && !isSelf)
        {
            return Result<EmployeeActivityDashboardDto>.Failure(
                "employees.activity_forbidden",
                "You are only permitted to view your own activity dashboard unless authorized by an administrator.",
                403);
        }

        var includeAuditLogs = isManager && permissions.Contains(PermissionCodes.ActivityLogsView);
        var activity = await employeeRepository.GetActivityDashboardAsync(
            employeeId,
            includeAuditLogs,
            cancellationToken);

        return activity is null
            ? Result<EmployeeActivityDashboardDto>.Failure("employees.not_found", "Employee not found.", 404)
            : Result<EmployeeActivityDashboardDto>.Success(activity);
    }
}
