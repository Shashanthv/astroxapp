using AstroX.Application.Common.Interfaces;
using AstroX.Application.Employees.Contracts;
using AstroX.Application.Employees.Services;
using AstroX.Domain.Entities.Identity;
using AstroX.Domain.Enums;
using AstroX.Domain.Security;
using NSubstitute;

namespace AstroX.Application.Tests;

public sealed class EmployeeServiceTests
{
    private readonly IEmployeeRepository _repo = Substitute.For<IEmployeeRepository>();
    private readonly IPasswordHasher _hasher = Substitute.For<IPasswordHasher>();
    private readonly IPermissionCacheService _cache = Substitute.For<IPermissionCacheService>();
    private readonly ICurrentUserService _currentUser = Substitute.For<ICurrentUserService>();
    private readonly IAuditLogger _audit = Substitute.For<IAuditLogger>();
    private readonly EmployeeService _sut;

    public EmployeeServiceTests()
    {
        _sut = new EmployeeService(_repo, _hasher, _cache, _currentUser, _audit);
    }

    [Fact]
    public async Task CreateAsync_Should_Reject_Duplicate_Email()
    {
        _currentUser.UserId.Returns(Guid.NewGuid());
        _repo.EmailExistsAsync("DUP@ASTROXDIGITAL.COM", Arg.Any<CancellationToken>()).Returns(true);

        var result = await _sut.CreateAsync(
            new CreateEmployeeRequest(
                "Dup User",
                "dup@astroxdigital.com",
                "+919876543210",
                "SEO Specialist",
                "Marketing",
                new DateOnly(2026, 12, 1),
                RoleNames.Employee,
                "Strong@Pass123"),
            CancellationToken.None);

        Assert.False(result.IsSuccess);
        Assert.Equal("employees.duplicate_email", result.Error!.Code);
        Assert.Equal(409, result.Error.StatusCode);
    }

    [Fact]
    public async Task ChangeStatusAsync_Should_Prevent_Admin_Self_Suspension()
    {
        var adminUserId = Guid.NewGuid();
        var adminUser = User.Create("admin@astroxdigital.com", "hash", AccountStatus.Active);
        typeof(User).GetProperty("Id")!.SetValue(adminUser, adminUserId);

        var adminEmp = Employee.Create(
            adminUserId,
            "AX-EMP-0001",
            "Admin",
            "admin@astroxdigital.com",
            "9999999999",
            "Admin",
            "Exec",
            new DateOnly(2026, 1, 1));
        typeof(Employee).GetProperty("User")!.SetValue(adminEmp, adminUser);

        _currentUser.UserId.Returns(adminUserId);
        _repo.GetTrackedEmployeeWithUserAsync(adminEmp.Id, Arg.Any<CancellationToken>()).Returns(adminEmp);

        var result = await _sut.ChangeStatusAsync(
            adminEmp.Id,
            new ChangeEmployeeStatusRequest(AccountStatus.Suspended, EmployeeStatus.Deactivated),
            CancellationToken.None);

        Assert.False(result.IsSuccess);
        Assert.Equal("employees.cannot_suspend_self", result.Error!.Code);
    }
}
