using AstroX.Application.Common;
using AstroX.Domain.Enums;

namespace AstroX.Application.Services.Contracts;

public sealed record ServicePackageDto(
    Guid Id,
    string PackageName,
    string? Description,
    decimal Price,
    decimal DiscountPercentage,
    string BillingFrequency,
    string? Duration,
    string? Deliverables,
    bool IsActive,
    int DisplayOrder);

public sealed record ServiceDto(
    Guid Id,
    string Name,
    string Category,
    string ShortDescription,
    string? FullDescription,
    string PricingModel,
    decimal BasePrice,
    decimal DiscountPercentage,
    decimal GstPercentage,
    string BillingFrequency,
    string? ServiceDuration,
    string? Deliverables,
    string? TermsAndConditions,
    string? ImageUrl,
    bool IsActive,
    IReadOnlyList<ServicePackageDto> Packages,
    DateTime CreatedAtUtc);

public sealed record SaveServicePackageRequest(
    string PackageName,
    string? Description,
    decimal Price,
    decimal DiscountPercentage,
    BillingFrequency BillingFrequency,
    string? Duration,
    string? Deliverables,
    bool IsActive = true,
    int DisplayOrder = 0);

public sealed record SaveServiceRequest(
    string Name,
    string Category,
    string ShortDescription,
    string? FullDescription,
    PricingModel PricingModel,
    decimal BasePrice,
    decimal DiscountPercentage,
    decimal GstPercentage,
    BillingFrequency BillingFrequency,
    string? ServiceDuration,
    string? Deliverables,
    string? TermsAndConditions,
    string? ImageUrl,
    bool IsActive = true,
    IReadOnlyList<SaveServicePackageRequest>? Packages = null);

public interface IServiceCatalogueRepository
{
    Task<IReadOnlyList<ServiceDto>> ListAsync(
        string? search,
        string? category,
        bool activeOnly,
        CancellationToken cancellationToken);

    Task<ServiceDto?> GetByIdAsync(Guid serviceId, CancellationToken cancellationToken);
    Task<Domain.Entities.Commercial.Service?> GetTrackedByIdAsync(Guid serviceId, CancellationToken cancellationToken);
    Task AddAsync(Domain.Entities.Commercial.Service service, CancellationToken cancellationToken);
    Task ReplacePackagesAsync(Guid serviceId, IReadOnlyList<Domain.Entities.Commercial.ServicePackage> packages, CancellationToken cancellationToken);
    Task SaveChangesAsync(CancellationToken cancellationToken);
}

public interface IServiceCatalogueService
{
    Task<Result<IReadOnlyList<ServiceDto>>> ListAsync(string? search, string? category, bool activeOnly, CancellationToken cancellationToken);
    Task<Result<ServiceDto>> GetByIdAsync(Guid serviceId, CancellationToken cancellationToken);
    Task<Result<ServiceDto>> CreateAsync(SaveServiceRequest request, CancellationToken cancellationToken);
    Task<Result<ServiceDto>> UpdateAsync(Guid serviceId, SaveServiceRequest request, CancellationToken cancellationToken);
    Task<Result<ServiceDto>> SetActiveStatusAsync(Guid serviceId, bool isActive, CancellationToken cancellationToken);
}
