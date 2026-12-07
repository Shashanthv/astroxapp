using AstroX.Domain.Common;
using AstroX.Domain.Enums;

namespace AstroX.Domain.Entities.Identity;

public sealed class User : AggregateRoot
{
    public string Email { get; private set; } = string.Empty;
    public string NormalizedEmail { get; private set; } = string.Empty;
    public string? PasswordHash { get; private set; }
    public string? GoogleSubjectId { get; private set; }
    public AccountStatus AccountStatus { get; private set; } = AccountStatus.PendingApproval;
    public bool EmailVerified { get; private set; }
    public DateTime? LastLoginAt { get; private set; }
    public int FailedLoginCount { get; private set; }
    public DateTime? LockoutEndAt { get; private set; }
    public string SecurityStamp { get; private set; } = Guid.NewGuid().ToString("N");

    public Employee? Employee { get; private set; }
    public ICollection<UserRole> UserRoles { get; private set; } = [];
    public ICollection<UserPermission> UserPermissions { get; private set; } = [];
    public ICollection<RefreshToken> RefreshTokens { get; private set; } = [];
    public ICollection<PasswordResetToken> PasswordResetTokens { get; private set; } = [];

    private User() { }

    public static User Create(
        string email,
        string? passwordHash,
        AccountStatus status = AccountStatus.PendingApproval,
        string? googleSubjectId = null,
        bool emailVerified = false,
        Guid? createdBy = null)
    {
        if (string.IsNullOrWhiteSpace(email))
            throw new DomainException("user.invalid_email", "Email address is required.");

        var normalized = email.Trim().ToUpperInvariant();
        return new User
        {
            Email = email.Trim().ToLowerInvariant(),
            NormalizedEmail = normalized,
            PasswordHash = passwordHash,
            GoogleSubjectId = string.IsNullOrWhiteSpace(googleSubjectId) ? null : googleSubjectId.Trim(),
            AccountStatus = status,
            EmailVerified = emailVerified,
            CreatedBy = createdBy,
            UpdatedBy = createdBy
        };
    }

    public bool IsLockedOut(DateTime utcNow) => LockoutEndAt.HasValue && LockoutEndAt.Value > utcNow;

    public bool CanAuthenticate() => !IsDeleted && AccountStatus == AccountStatus.Active;

    public void RecordSuccessfulLogin(DateTime utcNow)
    {
        FailedLoginCount = 0;
        LockoutEndAt = null;
        LastLoginAt = utcNow;
        UpdatedAt = utcNow;
    }

    public void RecordFailedLogin(DateTime utcNow, int maxAttempts = 5, int lockoutMinutes = 15)
    {
        FailedLoginCount++;
        if (FailedLoginCount >= maxAttempts)
        {
            LockoutEndAt = utcNow.AddMinutes(lockoutMinutes);
        }
        UpdatedAt = utcNow;
    }

    public void LinkGoogleSubject(string googleSubjectId, Guid? actorUserId = null)
    {
        if (string.IsNullOrWhiteSpace(googleSubjectId))
            throw new DomainException("user.invalid_google_subject", "Google subject ID cannot be empty.");

        GoogleSubjectId = googleSubjectId.Trim();
        EmailVerified = true;
        UpdatedAt = DateTime.UtcNow;
        UpdatedBy = actorUserId;
    }

    public void SetPasswordHash(string passwordHash, Guid? actorUserId = null)
    {
        if (string.IsNullOrWhiteSpace(passwordHash))
            throw new DomainException("user.invalid_password_hash", "Password hash cannot be empty.");

        PasswordHash = passwordHash;
        SecurityStamp = Guid.NewGuid().ToString("N");
        FailedLoginCount = 0;
        LockoutEndAt = null;
        UpdatedAt = DateTime.UtcNow;
        UpdatedBy = actorUserId;
    }

    public void ChangeStatus(AccountStatus newStatus, Guid? actorUserId = null)
    {
        AccountStatus = newStatus;
        if (newStatus is AccountStatus.Suspended or AccountStatus.Deactivated)
        {
            SecurityStamp = Guid.NewGuid().ToString("N");
        }
        UpdatedAt = DateTime.UtcNow;
        UpdatedBy = actorUserId;
    }
}

public sealed class Employee : AggregateRoot
{
    public Guid UserId { get; private set; }
    public string EmployeeCode { get; private set; } = string.Empty;
    public string FullName { get; private set; } = string.Empty;
    public string? ProfilePhotoUrl { get; private set; }
    public string Email { get; private set; } = string.Empty;
    public string MobileNumber { get; private set; } = string.Empty;
    public string Designation { get; private set; } = string.Empty;
    public string Department { get; private set; } = string.Empty;
    public DateOnly JoiningDate { get; private set; }
    public EmployeeStatus Status { get; private set; } = EmployeeStatus.Active;
    public Guid? ReportingManagerId { get; private set; }

    public User User { get; private set; } = null!;
    public Employee? ReportingManager { get; private set; }
    public ICollection<Employee> DirectReports { get; private set; } = [];

    private Employee() { }

    public static Employee Create(
        Guid userId,
        string employeeCode,
        string fullName,
        string email,
        string mobileNumber,
        string designation,
        string department,
        DateOnly joiningDate,
        Guid? reportingManagerId = null,
        string? profilePhotoUrl = null,
        Guid? createdBy = null)
    {
        if (string.IsNullOrWhiteSpace(fullName))
            throw new DomainException("employee.invalid_name", "Employee full name is required.");
        if (string.IsNullOrWhiteSpace(employeeCode))
            throw new DomainException("employee.invalid_code", "Employee code is required.");

        return new Employee
        {
            UserId = userId,
            EmployeeCode = employeeCode.Trim().ToUpperInvariant(),
            FullName = fullName.Trim(),
            Email = email.Trim().ToLowerInvariant(),
            MobileNumber = mobileNumber.Trim(),
            Designation = designation.Trim(),
            Department = department.Trim(),
            JoiningDate = joiningDate,
            Status = EmployeeStatus.Active,
            ReportingManagerId = reportingManagerId,
            ProfilePhotoUrl = string.IsNullOrWhiteSpace(profilePhotoUrl) ? null : profilePhotoUrl.Trim(),
            CreatedBy = createdBy,
            UpdatedBy = createdBy
        };
    }

    public void UpdateProfile(
        string fullName,
        string mobileNumber,
        string designation,
        string department,
        Guid? reportingManagerId,
        string? profilePhotoUrl,
        Guid? updatedBy)
    {
        if (string.IsNullOrWhiteSpace(fullName))
            throw new DomainException("employee.invalid_name", "Employee full name is required.");

        FullName = fullName.Trim();
        MobileNumber = mobileNumber.Trim();
        Designation = designation.Trim();
        Department = department.Trim();
        ReportingManagerId = reportingManagerId;
        ProfilePhotoUrl = string.IsNullOrWhiteSpace(profilePhotoUrl) ? null : profilePhotoUrl.Trim();
        UpdatedAt = DateTime.UtcNow;
        UpdatedBy = updatedBy;
    }

    public void ChangeStatus(EmployeeStatus status, Guid? updatedBy)
    {
        Status = status;
        UpdatedAt = DateTime.UtcNow;
        UpdatedBy = updatedBy;
    }
}

public sealed class Role : BaseEntity
{
    public string Name { get; set; } = string.Empty;
    public string NormalizedName { get; set; } = string.Empty;
    public string Description { get; set; } = string.Empty;
    public bool IsSystemRole { get; set; }

    public ICollection<UserRole> UserRoles { get; set; } = [];
    public ICollection<RolePermission> RolePermissions { get; set; } = [];
}

public sealed class Permission : BaseEntity
{
    public string Code { get; set; } = string.Empty;
    public string Module { get; set; } = string.Empty;
    public string Name { get; set; } = string.Empty;
    public string Description { get; set; } = string.Empty;

    public ICollection<RolePermission> RolePermissions { get; set; } = [];
    public ICollection<UserPermission> UserPermissions { get; set; } = [];
}

public sealed class UserRole : BaseEntity
{
    public Guid UserId { get; set; }
    public Guid RoleId { get; set; }

    public User User { get; set; } = null!;
    public Role Role { get; set; } = null!;
}

public sealed class RolePermission : BaseEntity
{
    public Guid RoleId { get; set; }
    public Guid PermissionId { get; set; }

    public Role Role { get; set; } = null!;
    public Permission Permission { get; set; } = null!;
}

public sealed class UserPermission : BaseEntity
{
    public Guid UserId { get; set; }
    public Guid PermissionId { get; set; }
    public bool IsGranted { get; set; }

    public User User { get; set; } = null!;
    public Permission Permission { get; set; } = null!;
}

public sealed class RefreshToken : BaseEntity
{
    public Guid UserId { get; set; }
    public string TokenHash { get; private set; } = string.Empty;
    public Guid TokenFamilyId { get; private set; }
    public DateTime ExpiresAt { get; private set; }
    public DateTime? RevokedAt { get; private set; }
    public Guid? ReplacedByTokenId { get; private set; }
    public string? CreatedByIp { get; private set; }
    public string? UserAgent { get; private set; }
    public string? DeviceId { get; private set; }
    public string? RevocationReason { get; private set; }

    public User User { get; private set; } = null!;

    private RefreshToken() { }

    public static RefreshToken Issue(
        Guid userId,
        string tokenHash,
        Guid tokenFamilyId,
        DateTime expiresAt,
        string? ipAddress,
        string? userAgent,
        string? deviceId)
    {
        return new RefreshToken
        {
            UserId = userId,
            TokenHash = tokenHash,
            TokenFamilyId = tokenFamilyId,
            ExpiresAt = expiresAt,
            CreatedByIp = ipAddress,
            UserAgent = userAgent,
            DeviceId = deviceId,
            CreatedBy = userId,
            UpdatedBy = userId
        };
    }

    public bool IsRevoked => RevokedAt.HasValue;
    public bool IsExpired(DateTime utcNow) => ExpiresAt <= utcNow;
    public bool IsActive(DateTime utcNow) => !IsRevoked && !IsExpired(utcNow);

    public void Revoke(string reason, Guid? replacedByTokenId = null, Guid? actorUserId = null)
    {
        if (RevokedAt.HasValue) return;

        RevokedAt = DateTime.UtcNow;
        RevocationReason = reason;
        ReplacedByTokenId = replacedByTokenId;
        UpdatedAt = DateTime.UtcNow;
        UpdatedBy = actorUserId;
    }
}

public sealed class PasswordResetToken : BaseEntity
{
    public Guid UserId { get; set; }
    public string TokenHash { get; set; } = string.Empty;
    public DateTime ExpiresAt { get; set; }
    public DateTime? UsedAt { get; set; }

    public User User { get; set; } = null!;

    public bool IsValid(DateTime utcNow) => !UsedAt.HasValue && ExpiresAt > utcNow;
}
