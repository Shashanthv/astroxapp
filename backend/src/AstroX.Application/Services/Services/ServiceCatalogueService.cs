using AstroX.Application.Common;
using AstroX.Application.Common.Interfaces;
using AstroX.Application.Services.Contracts;
using AstroX.Domain.Entities.Commercial;

namespace AstroX.Application.Services.Services;

public sealed class ServiceCatalogueService(
    IServiceCatalogueRepository repository,
    ICurrentUserService currentUserService,
    IDateTimeProvider dateTimeProvider,
    IAuditLogger auditLogger) : IServiceCatalogueService
{
    public async Task<Result<IReadOnlyList<ServiceDto>>> ListAsync(
        string? search,
        string? category,
        bool activeOnly,
        CancellationToken cancellationToken) =>
        Result<IReadOnlyList<ServiceDto>>.Success(
            await repository.ListAsync(search, category, activeOnly, cancellationToken));

    public async Task<Result<ServiceDto>> GetByIdAsync(Guid serviceId, CancellationToken cancellationToken)
    {
        var dto = await repository.GetByIdAsync(serviceId, cancellationToken);
        return dto is null
            ? Result<ServiceDto>.Failure("services.not_found", "Service not found.", 404)
            : Result<ServiceDto>.Success(dto);
    }

    public async Task<Result<ServiceDto>> CreateAsync(SaveServiceRequest request, CancellationToken cancellationToken)
    {
        var userId = currentUserService.UserId;
        if (!userId.HasValue)
            return Result<ServiceDto>.Failure("auth.unauthorized", "User is not authenticated.", 401);

        var now = dateTimeProvider.UtcNow;
        var service = new Service
        {
            Name = request.Name.Trim(),
            Category = request.Category.Trim(),
            ShortDescription = request.ShortDescription.Trim(),
            FullDescription = string.IsNullOrWhiteSpace(request.FullDescription) ? null : request.FullDescription.Trim(),
            PricingModel = request.PricingModel,
            BasePrice = request.BasePrice,
            DiscountPercentage = request.DiscountPercentage,
            GstPercentage = request.GstPercentage,
            BillingFrequency = request.BillingFrequency,
            ServiceDuration = string.IsNullOrWhiteSpace(request.ServiceDuration) ? null : request.ServiceDuration.Trim(),
            Deliverables = string.IsNullOrWhiteSpace(request.Deliverables) ? null : request.Deliverables.Trim(),
            TermsAndConditions = string.IsNullOrWhiteSpace(request.TermsAndConditions) ? null : request.TermsAndConditions.Trim(),
            ImageUrl = string.IsNullOrWhiteSpace(request.ImageUrl) ? null : request.ImageUrl.Trim(),
            IsActive = request.IsActive,
            CreatedAt = now,
            UpdatedAt = now,
            CreatedBy = userId.Value,
            UpdatedBy = userId.Value
        };

        if (request.Packages is { Count: > 0 })
        {
            var idx = 0;
            foreach (var p in request.Packages)
            {
                service.Packages.Add(new ServicePackage
                {
                    ServiceId = service.Id,
                    PackageName = p.PackageName.Trim(),
                    Description = string.IsNullOrWhiteSpace(p.Description) ? null : p.Description.Trim(),
                    Price = p.Price,
                    DiscountPercentage = p.DiscountPercentage,
                    BillingFrequency = p.BillingFrequency,
                    Duration = string.IsNullOrWhiteSpace(p.Duration) ? null : p.Duration.Trim(),
                    Deliverables = string.IsNullOrWhiteSpace(p.Deliverables) ? null : p.Deliverables.Trim(),
                    IsActive = p.IsActive,
                    DisplayOrder = p.DisplayOrder > 0 ? p.DisplayOrder : ++idx,
                    CreatedAt = now,
                    UpdatedAt = now,
                    CreatedBy = userId.Value,
                    UpdatedBy = userId.Value
                });
            }
        }

        await repository.AddAsync(service, cancellationToken);
        await repository.SaveChangesAsync(cancellationToken);

        await auditLogger.LogAsync(
            "Services.Created",
            "Service",
            service.Id,
            $"Created service '{service.Name}' ({service.Category}) with {service.Packages.Count} packages.",
            cancellationToken: cancellationToken);

        return Result<ServiceDto>.Success((await repository.GetByIdAsync(service.Id, cancellationToken))!);
    }

    public async Task<Result<ServiceDto>> UpdateAsync(
        Guid serviceId,
        SaveServiceRequest request,
        CancellationToken cancellationToken)
    {
        var service = await repository.GetTrackedByIdAsync(serviceId, cancellationToken);
        if (service is null)
            return Result<ServiceDto>.Failure("services.not_found", "Service not found.", 404);

        var userId = currentUserService.UserId!.Value;
        var now = dateTimeProvider.UtcNow;

        service.Name = request.Name.Trim();
        service.Category = request.Category.Trim();
        service.ShortDescription = request.ShortDescription.Trim();
        service.FullDescription = string.IsNullOrWhiteSpace(request.FullDescription) ? null : request.FullDescription.Trim();
        service.PricingModel = request.PricingModel;
        service.BasePrice = request.BasePrice;
        service.DiscountPercentage = request.DiscountPercentage;
        service.GstPercentage = request.GstPercentage;
        service.BillingFrequency = request.BillingFrequency;
        service.ServiceDuration = string.IsNullOrWhiteSpace(request.ServiceDuration) ? null : request.ServiceDuration.Trim();
        service.Deliverables = string.IsNullOrWhiteSpace(request.Deliverables) ? null : request.Deliverables.Trim();
        service.TermsAndConditions = string.IsNullOrWhiteSpace(request.TermsAndConditions) ? null : request.TermsAndConditions.Trim();
        service.ImageUrl = string.IsNullOrWhiteSpace(request.ImageUrl) ? null : request.ImageUrl.Trim();
        service.IsActive = request.IsActive;
        service.UpdatedAt = now;
        service.UpdatedBy = userId;

        if (request.Packages is not null)
        {
            var idx = 0;
            var newPackages = request.Packages.Select(p => new ServicePackage
            {
                ServiceId = service.Id,
                PackageName = p.PackageName.Trim(),
                Description = string.IsNullOrWhiteSpace(p.Description) ? null : p.Description.Trim(),
                Price = p.Price,
                DiscountPercentage = p.DiscountPercentage,
                BillingFrequency = p.BillingFrequency,
                Duration = string.IsNullOrWhiteSpace(p.Duration) ? null : p.Duration.Trim(),
                Deliverables = string.IsNullOrWhiteSpace(p.Deliverables) ? null : p.Deliverables.Trim(),
                IsActive = p.IsActive,
                DisplayOrder = p.DisplayOrder > 0 ? p.DisplayOrder : ++idx,
                CreatedAt = now,
                UpdatedAt = now,
                CreatedBy = userId,
                UpdatedBy = userId
            }).ToList();

            await repository.ReplacePackagesAsync(service.Id, newPackages, cancellationToken);
        }

        await repository.SaveChangesAsync(cancellationToken);

        await auditLogger.LogAsync(
            "Services.Updated",
            "Service",
            service.Id,
            $"Updated service '{service.Name}'.",
            cancellationToken: cancellationToken);

        return Result<ServiceDto>.Success((await repository.GetByIdAsync(service.Id, cancellationToken))!);
    }

    public async Task<Result<ServiceDto>> SetActiveStatusAsync(
        Guid serviceId,
        bool isActive,
        CancellationToken cancellationToken)
    {
        var service = await repository.GetTrackedByIdAsync(serviceId, cancellationToken);
        if (service is null)
            return Result<ServiceDto>.Failure("services.not_found", "Service not found.", 404);

        service.IsActive = isActive;
        service.UpdatedAt = dateTimeProvider.UtcNow;
        service.UpdatedBy = currentUserService.UserId;
        await repository.SaveChangesAsync(cancellationToken);

        await auditLogger.LogAsync(
            isActive ? "Services.Activated" : "Services.Deactivated",
            "Service",
            service.Id,
            $"{(isActive ? "Activated" : "Deactivated")} service '{service.Name}'.",
            cancellationToken: cancellationToken);

        return Result<ServiceDto>.Success((await repository.GetByIdAsync(service.Id, cancellationToken))!);
    }
}
