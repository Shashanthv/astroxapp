using AstroX.Application.Services.Contracts;
using AstroX.Domain.Entities.Commercial;
using Microsoft.EntityFrameworkCore;

namespace AstroX.Infrastructure.Persistence.Repositories;

public sealed class ServiceCatalogueRepository(AstroXDbContext db) : IServiceCatalogueRepository
{
    public async Task<IReadOnlyList<ServiceDto>> ListAsync(
        string? search,
        string? category,
        bool activeOnly,
        CancellationToken cancellationToken)
    {
        var q = db.Services
            .AsNoTracking()
            .Include(s => s.Packages)
            .AsQueryable();

        if (activeOnly)
            q = q.Where(s => s.IsActive);

        if (!string.IsNullOrWhiteSpace(category))
            q = q.Where(s => EF.Functions.ILike(s.Category, category.Trim()));

        if (!string.IsNullOrWhiteSpace(search))
        {
            var term = $"%{search.Trim()}%";
            q = q.Where(s =>
                EF.Functions.ILike(s.Name, term) ||
                EF.Functions.ILike(s.Category, term) ||
                EF.Functions.ILike(s.ShortDescription, term));
        }

        var list = await q
            .OrderBy(s => s.Category)
            .ThenBy(s => s.Name)
            .ToListAsync(cancellationToken);

        return list.Select(MapToDto).ToList();
    }

    public async Task<ServiceDto?> GetByIdAsync(Guid serviceId, CancellationToken cancellationToken)
    {
        var entity = await db.Services
            .AsNoTracking()
            .Include(s => s.Packages)
            .FirstOrDefaultAsync(s => s.Id == serviceId, cancellationToken);

        return entity is null ? null : MapToDto(entity);
    }

    public Task<Service?> GetTrackedByIdAsync(Guid serviceId, CancellationToken cancellationToken) =>
        db.Services
            .Include(s => s.Packages)
            .FirstOrDefaultAsync(s => s.Id == serviceId, cancellationToken);

    public async Task AddAsync(Service service, CancellationToken cancellationToken) =>
        await db.Services.AddAsync(service, cancellationToken);

    public async Task ReplacePackagesAsync(
        Guid serviceId,
        IReadOnlyList<ServicePackage> packages,
        CancellationToken cancellationToken)
    {
        var existing = await db.ServicePackages
            .Where(p => p.ServiceId == serviceId)
            .ToListAsync(cancellationToken);
        db.ServicePackages.RemoveRange(existing);
        await db.ServicePackages.AddRangeAsync(packages, cancellationToken);
    }

    public Task SaveChangesAsync(CancellationToken cancellationToken) =>
        db.SaveChangesAsync(cancellationToken);

    private static ServiceDto MapToDto(Service s) =>
        new(
            s.Id,
            s.Name,
            s.Category,
            s.ShortDescription,
            s.FullDescription,
            s.PricingModel.ToString(),
            s.BasePrice,
            s.DiscountPercentage,
            s.GstPercentage,
            s.BillingFrequency.ToString(),
            s.ServiceDuration,
            s.Deliverables,
            s.TermsAndConditions,
            s.ImageUrl,
            s.IsActive,
            s.Packages
                .OrderBy(p => p.DisplayOrder)
                .ThenBy(p => p.Price)
                .Select(p => new ServicePackageDto(
                    p.Id,
                    p.PackageName,
                    p.Description,
                    p.Price,
                    p.DiscountPercentage,
                    p.BillingFrequency.ToString(),
                    p.Duration,
                    p.Deliverables,
                    p.IsActive,
                    p.DisplayOrder))
                .ToList(),
            s.CreatedAt);
}
