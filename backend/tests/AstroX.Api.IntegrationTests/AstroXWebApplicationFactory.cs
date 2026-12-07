using System.Collections.Concurrent;
using AstroX.Application.Common;
using AstroX.Application.Common.Interfaces;
using AstroX.Application.Documents.Contracts;
using AstroX.Domain.Entities.Identity;
using AstroX.Domain.Enums;
using AstroX.Domain.Security;
using AstroX.Infrastructure.Persistence;
using AstroX.Infrastructure.Persistence.Seed;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;

namespace AstroX.Api.IntegrationTests;

public sealed class StubGoogleAuthValidator : IGoogleAuthValidator
{
    public Task<VerifiedGoogleUser?> ValidateIdTokenAsync(string idToken, CancellationToken cancellationToken)
    {
        if (idToken == "valid-employee-google-token")
        {
            return Task.FromResult<VerifiedGoogleUser?>(new VerifiedGoogleUser(
                "google-sub-emp-1",
                "employee@astroxdigital.com",
                true,
                "Test Employee",
                null));
        }

        if (idToken == "unregistered-google-token")
        {
            return Task.FromResult<VerifiedGoogleUser?>(new VerifiedGoogleUser(
                "google-sub-unknown",
                "outsider@example.com",
                true,
                "Outsider",
                null));
        }

        return Task.FromResult<VerifiedGoogleUser?>(null);
    }
}

public sealed class StubGoogleDriveClient : IGoogleDriveClient
{
    private readonly ConcurrentDictionary<string, (byte[] Bytes, string MimeType, string FileName)> _files = new();

    public async Task<Result<GoogleDriveUploadResult>> UploadAsync(
        Stream contentStream,
        string fileName,
        string mimeType,
        DocumentFolderCategory folderCategory,
        string? entityType,
        Guid? entityId,
        CancellationToken cancellationToken)
    {
        using var ms = new MemoryStream();
        await contentStream.CopyToAsync(ms, cancellationToken);
        var driveFileId = $"stub-drive-file-{Guid.NewGuid():N}";
        var folderId = $"stub-folder-{folderCategory}";
        _files[driveFileId] = (ms.ToArray(), mimeType, fileName);

        return Result<GoogleDriveUploadResult>.Success(new GoogleDriveUploadResult(
            driveFileId,
            folderId,
            $"https://drive.google.com/file/d/{driveFileId}/view"));
    }

    public Task<Result<DocumentStreamResult>> DownloadAsync(
        string googleDriveFileId,
        string fallbackMimeType,
        string fileName,
        CancellationToken cancellationToken)
    {
        if (!_files.TryGetValue(googleDriveFileId, out var entry))
            return Task.FromResult(Result<DocumentStreamResult>.Failure("documents.not_found", "Drive object missing.", 404));

        var ms = new MemoryStream(entry.Bytes);
        return Task.FromResult(Result<DocumentStreamResult>.Success(new DocumentStreamResult(
            ms,
            entry.MimeType,
            entry.FileName,
            entry.Bytes.LongLength)));
    }

    public Task<Result> RenameAsync(string googleDriveFileId, string newFileName, CancellationToken cancellationToken)
    {
        if (_files.TryGetValue(googleDriveFileId, out var entry))
            _files[googleDriveFileId] = (entry.Bytes, entry.MimeType, newFileName);
        return Task.FromResult(Result.Success());
    }

    public Task<Result> DeleteAsync(string googleDriveFileId, CancellationToken cancellationToken)
    {
        _files.TryRemove(googleDriveFileId, out _);
        return Task.FromResult(Result.Success());
    }
}

public sealed class AstroXWebApplicationFactory : WebApplicationFactory<Program>, IAsyncLifetime
{
    public const string AdminEmail = "admin@astroxdigital.com";
    public const string AdminPassword = "Admin@AstroX2026!Strong";
    public const string EmployeeEmail = "employee@astroxdigital.com";
    public const string EmployeePassword = "Emp@AstroX2026!Strong";

    public Guid EmployeeUserId { get; private set; }

    protected override void ConfigureWebHost(IWebHostBuilder builder)
    {
        builder.UseEnvironment("Testing");
        builder.UseSetting("ConnectionStrings:PostgreSQL", "Host=localhost;Port=5432;Database=astrox_business_suite_test;Username=postgres");
        builder.UseSetting("ConnectionStrings:Redis", "localhost:6379,abortConnect=false");
        builder.UseSetting("Jwt:Issuer", "AstroX.Test.Api");
        builder.UseSetting("Jwt:Audience", "AstroX.Test.Mobile");
        builder.UseSetting("Jwt:SigningKey", "AstroX_Integration_Test_Signing_Key_Minimum_64_Chars_Long_1234567890");
        builder.UseSetting("Jwt:AccessTokenMinutes", "15");
        builder.UseSetting("Jwt:RefreshTokenDays", "14");
        builder.UseSetting("BootstrapAdmin:Enabled", "true");
        builder.UseSetting("BootstrapAdmin:Email", AdminEmail);
        builder.UseSetting("BootstrapAdmin:FullName", "AstroX Admin");
        builder.UseSetting("BootstrapAdmin:Password", AdminPassword);
        builder.UseSetting("Database:AutoMigrateAndSeed", "false");
        builder.UseSetting("RateLimiting:AuthPermitLimit", "200");
        builder.UseSetting("RateLimiting:ApiPermitLimit", "500");

        builder.ConfigureServices(services =>
        {
            services.RemoveAll<IGoogleAuthValidator>();
            services.AddScoped<IGoogleAuthValidator, StubGoogleAuthValidator>();
            services.RemoveAll<IGoogleDriveClient>();
            services.AddSingleton<IGoogleDriveClient, StubGoogleDriveClient>();
        });
    }

    public async Task InitializeAsync()
    {
        using var scope = Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<AstroXDbContext>();
        await db.Database.EnsureDeletedAsync();
        await db.Database.MigrateAsync();

        var seeder = scope.ServiceProvider.GetRequiredService<DatabaseSeeder>();
        await seeder.SeedAsync();

        var hasher = scope.ServiceProvider.GetRequiredService<IPasswordHasher>();
        var employeeRole = await db.Roles.FirstAsync(r => r.NormalizedName == RoleNames.Employee.ToUpperInvariant());

        var empUser = User.Create(EmployeeEmail, hasher.Hash(EmployeePassword), AccountStatus.Active, emailVerified: true);
        await db.Users.AddAsync(empUser);
        await db.UserRoles.AddAsync(new UserRole { UserId = empUser.Id, RoleId = employeeRole.Id });
        await db.Employees.AddAsync(Employee.Create(
            empUser.Id,
            "AX-EMP-0002",
            "Test Employee",
            EmployeeEmail,
            "+919999999999",
            "Growth Strategist",
            "Marketing",
            DateOnly.FromDateTime(DateTime.UtcNow)));
        await db.SaveChangesAsync();

        EmployeeUserId = empUser.Id;
    }

    public new async Task DisposeAsync()
    {
        await base.DisposeAsync();
    }
}
