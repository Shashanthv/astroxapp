using AstroX.Application.Common.Interfaces;
using AstroX.Application.Common.Options;
using AstroX.Domain.Entities.Crm;
using AstroX.Domain.Entities.Identity;
using AstroX.Domain.Entities.Operations;
using AstroX.Domain.Enums;
using AstroX.Domain.Security;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;

namespace AstroX.Infrastructure.Persistence.Seed;

public sealed class DatabaseSeeder(
    AstroXDbContext db,
    IPasswordHasher passwordHasher,
    IOptions<BootstrapAdminOptions> bootstrapOptions,
    ILogger<DatabaseSeeder> logger)
{
    public async Task SeedAsync(CancellationToken cancellationToken = default)
    {
        await SeedPermissionsAndRolesAsync(cancellationToken);
        await SeedLeadSourcesAsync(cancellationToken);
        await SeedDefaultsAsync(cancellationToken);
        await SeedBootstrapAdminIfConfiguredAsync(cancellationToken);
        await AstroXServiceCatalogueSeeder.SeedAsync(db, logger, cancellationToken);
    }

    private async Task SeedPermissionsAndRolesAsync(CancellationToken cancellationToken)
    {
        var existingPerms = await db.Permissions.ToListAsync(cancellationToken);
        var byCode = existingPerms.ToDictionary(p => p.Code, StringComparer.OrdinalIgnoreCase);

        var addedPerms = false;
        foreach (var (code, module, name, description) in PermissionCodes.All)
        {
            if (!byCode.ContainsKey(code))
            {
                var perm = new Permission
                {
                    Code = code,
                    Module = module,
                    Name = name,
                    Description = description
                };
                await db.Permissions.AddAsync(perm, cancellationToken);
                byCode[code] = perm;
                addedPerms = true;
            }
        }

        if (addedPerms)
            await db.SaveChangesAsync(cancellationToken);

        var adminRole = await db.Roles
            .Include(r => r.RolePermissions)
            .FirstOrDefaultAsync(r => r.NormalizedName == RoleNames.Admin.ToUpperInvariant(), cancellationToken);

        if (adminRole is null)
        {
            adminRole = new Role
            {
                Name = RoleNames.Admin,
                NormalizedName = RoleNames.Admin.ToUpperInvariant(),
                Description = "Full business-level administrator access",
                IsSystemRole = true
            };
            await db.Roles.AddAsync(adminRole, cancellationToken);
            await db.SaveChangesAsync(cancellationToken);
        }

        var adminPermIds = adminRole.RolePermissions.Select(rp => rp.PermissionId).ToHashSet();
        foreach (var perm in byCode.Values)
        {
            if (!adminPermIds.Contains(perm.Id))
            {
                await db.RolePermissions.AddAsync(new RolePermission
                {
                    RoleId = adminRole.Id,
                    PermissionId = perm.Id
                }, cancellationToken);
            }
        }

        var employeeRole = await db.Roles
            .Include(r => r.RolePermissions)
            .FirstOrDefaultAsync(r => r.NormalizedName == RoleNames.Employee.ToUpperInvariant(), cancellationToken);

        if (employeeRole is null)
        {
            employeeRole = new Role
            {
                Name = RoleNames.Employee,
                NormalizedName = RoleNames.Employee.ToUpperInvariant(),
                Description = "Standard employee role with customizable permissions",
                IsSystemRole = true
            };
            await db.Roles.AddAsync(employeeRole, cancellationToken);
            await db.SaveChangesAsync(cancellationToken);

            foreach (var code in PermissionCodes.DefaultEmployeePermissions)
            {
                if (byCode.TryGetValue(code, out var perm))
                {
                    await db.RolePermissions.AddAsync(new RolePermission
                    {
                        RoleId = employeeRole.Id,
                        PermissionId = perm.Id
                    }, cancellationToken);
                }
            }
        }

        await db.SaveChangesAsync(cancellationToken);
    }

    private async Task SeedLeadSourcesAsync(CancellationToken cancellationToken)
    {
        var existing = await db.LeadSources.Select(s => s.Code).ToListAsync(cancellationToken);
        var set = existing.ToHashSet(StringComparer.OrdinalIgnoreCase);

        (string Code, string Name, int Order)[] sources =
        [
            ("FIELD_MARKETING", "Field Marketing", 1),
            ("WEBSITE", "Website", 2),
            ("INSTAGRAM", "Instagram", 3),
            ("FACEBOOK", "Facebook", 4),
            ("GOOGLE_ADS", "Google Ads", 5),
            ("REFERRAL", "Referral", 6),
            ("WHATSAPP", "WhatsApp", 7),
            ("COLD_CALLING", "Cold Calling", 8),
            ("OTHER", "Other", 9)
        ];

        foreach (var (code, name, order) in sources)
        {
            if (!set.Contains(code))
            {
                await db.LeadSources.AddAsync(new LeadSource
                {
                    Code = code,
                    Name = name,
                    IsActive = true,
                    DisplayOrder = order
                }, cancellationToken);
            }
        }

        await db.SaveChangesAsync(cancellationToken);
    }

    private async Task SeedDefaultsAsync(CancellationToken cancellationToken)
    {
        if (!await db.CompanySettings.AnyAsync(cancellationToken))
        {
            await db.CompanySettings.AddAsync(new CompanySetting
            {
                CompanyName = "AstroX Digital Marketing",
                LegalName = "AstroX Digital Marketing",
                QuotationPrefix = "AX-QT",
                InvoicePrefix = "AX-INV",
                BrandPrimaryColor = "#6C47FF",
                BrandAccentColor = "#00D2FF"
            }, cancellationToken);
        }

        if (!await db.TaxSettings.AnyAsync(cancellationToken))
        {
            await db.TaxSettings.AddAsync(new TaxSetting
            {
                TaxName = "GST 18%",
                RatePercentage = 18m,
                CgstPercentage = 9m,
                SgstPercentage = 9m,
                IgstPercentage = 18m,
                HsnSacCode = "998361",
                IsDefault = true,
                IsActive = true
            }, cancellationToken);
        }

        await db.SaveChangesAsync(cancellationToken);
    }

    private async Task SeedBootstrapAdminIfConfiguredAsync(CancellationToken cancellationToken)
    {
        var cfg = bootstrapOptions.Value;
        if (!cfg.Enabled) return;

        var adminRole = await db.Roles.FirstAsync(
            r => r.NormalizedName == RoleNames.Admin.ToUpperInvariant(),
            cancellationToken);

        var hasAnyAdmin = await db.UserRoles.AnyAsync(ur => ur.RoleId == adminRole.Id, cancellationToken);
        if (hasAnyAdmin) return;

        if (string.IsNullOrWhiteSpace(cfg.Email) ||
            string.IsNullOrWhiteSpace(cfg.Password) ||
            cfg.Password.Contains("REPLACE_WITH", StringComparison.OrdinalIgnoreCase))
        {
            logger.LogWarning(
                "BootstrapAdmin is enabled but no valid Email/Password is configured. Skipping initial admin creation.");
            return;
        }

        var passwordHash = passwordHasher.Hash(cfg.Password);
        var adminUser = User.Create(
            cfg.Email,
            passwordHash,
            AccountStatus.Active,
            emailVerified: true);

        await db.Users.AddAsync(adminUser, cancellationToken);
        await db.UserRoles.AddAsync(new UserRole
        {
            UserId = adminUser.Id,
            RoleId = adminRole.Id
        }, cancellationToken);

        var employee = Employee.Create(
            adminUser.Id,
            "AX-EMP-0001",
            string.IsNullOrWhiteSpace(cfg.FullName) ? "AstroX Administrator" : cfg.FullName,
            adminUser.Email,
            "N/A",
            "Administrator",
            "Executive",
            DateOnly.FromDateTime(DateTime.UtcNow),
            createdBy: adminUser.Id);

        await db.Employees.AddAsync(employee, cancellationToken);
        await db.SaveChangesAsync(cancellationToken);

        logger.LogInformation("Bootstrapped initial Admin user {Email}.", adminUser.Email);
    }
}
