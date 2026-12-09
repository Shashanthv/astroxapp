using AstroX.Application.Common;
using AstroX.Application.Common.Interfaces;
using AstroX.Application.Quotations.Contracts;
using AstroX.Domain.Entities.Commercial;
using AstroX.Domain.Enums;
using AstroX.Domain.Security;

namespace AstroX.Application.Quotations.Services;

public sealed class QuotationService(
    IQuotationRepository repository,
    IQuotationPdfGenerator pdfGenerator,
    ICurrentUserService currentUserService,
    IPermissionCacheService permissionCacheService,
    IDateTimeProvider dateTimeProvider,
    IAuditLogger auditLogger) : IQuotationService
{
    public async Task<Result<PagedResult<QuotationSummaryDto>>> ListAsync(
        QuotationListQuery query,
        CancellationToken cancellationToken)
    {
        var userId = currentUserService.UserId;
        if (!userId.HasValue)
            return Result<PagedResult<QuotationSummaryDto>>.Failure("auth.unauthorized", "User is not authenticated.", 401);

        var perms = await permissionCacheService.GetEffectivePermissionsAsync(userId.Value, cancellationToken);
        var canViewAll = perms.Contains(PermissionCodes.QuotationsViewAll);
        var canViewAssigned = perms.Contains(PermissionCodes.QuotationsViewAssigned);

        if (!canViewAll && !canViewAssigned)
            return Result<PagedResult<QuotationSummaryDto>>.Failure("quotations.forbidden", "You do not have permission to view quotations.", 403);

        var normalized = query with
        {
            Page = Math.Max(1, query.Page),
            PageSize = Math.Clamp(query.PageSize, 1, 100)
        };

        return Result<PagedResult<QuotationSummaryDto>>.Success(
            await repository.SearchAsync(normalized, canViewAll, currentUserService.EmployeeId, cancellationToken));
    }

    public async Task<Result<QuotationDetailDto>> GetByIdAsync(Guid quotationId, CancellationToken cancellationToken)
    {
        var auth = await AuthorizeReadAsync(quotationId, cancellationToken);
        if (!auth.IsSuccess)
            return Result<QuotationDetailDto>.Failure(auth.Error!);

        var dto = await repository.GetDetailByIdAsync(quotationId, cancellationToken);
        return dto is null
            ? Result<QuotationDetailDto>.Failure("quotations.not_found", "Quotation not found.", 404)
            : Result<QuotationDetailDto>.Success(dto);
    }

    public async Task<Result<QuotationDetailDto>> CreateAsync(
        SaveQuotationRequest request,
        CancellationToken cancellationToken)
    {
        var userId = currentUserService.UserId;
        if (!userId.HasValue)
            return Result<QuotationDetailDto>.Failure("auth.unauthorized", "User is not authenticated.", 401);

        var snapshot = await ResolveRecipientSnapshotAsync(request, cancellationToken);
        if (!snapshot.IsSuccess)
            return Result<QuotationDetailDto>.Failure(snapshot.Error!);

        var now = dateTimeProvider.UtcNow;
        var number = await repository.GenerateNextQuotationNumberAsync(cancellationToken);

        var quotation = new Quotation
        {
            QuotationNumber = number,
            QuotationDate = request.QuotationDate,
            ExpiryDate = request.ExpiryDate,
            ClientId = request.ClientId,
            LeadId = request.LeadId,
            ClientNameSnapshot = snapshot.Value.Name,
            ClientAddressSnapshot = snapshot.Value.Address,
            ClientGstSnapshot = snapshot.Value.Gst,
            Status = request.SaveAsDraft ? QuotationStatus.Draft : QuotationStatus.Sent,
            CustomCharges = Math.Round(request.CustomCharges, 2, MidpointRounding.AwayFromZero),
            PaymentTerms = string.IsNullOrWhiteSpace(request.PaymentTerms) ? null : request.PaymentTerms.Trim(),
            ProjectTimeline = string.IsNullOrWhiteSpace(request.ProjectTimeline) ? null : request.ProjectTimeline.Trim(),
            AdditionalNotes = string.IsNullOrWhiteSpace(request.AdditionalNotes) ? null : request.AdditionalNotes.Trim(),
            TermsAndConditions = string.IsNullOrWhiteSpace(request.TermsAndConditions) ? null : request.TermsAndConditions.Trim(),
            AssignedEmployeeId = currentUserService.EmployeeId,
            CreatedAt = now,
            UpdatedAt = now,
            CreatedBy = userId.Value,
            UpdatedBy = userId.Value
        };

        var builtItems = BuildCalculatedItems(quotation.Id, request.Items, now, userId.Value);
        foreach (var item in builtItems)
            quotation.Items.Add(item);

        quotation.RecalculateTotals();

        await repository.AddAsync(quotation, cancellationToken);
        await repository.SaveChangesAsync(cancellationToken);

        await auditLogger.LogAsync(
            "Quotations.Created",
            "Quotation",
            quotation.Id,
            $"Created quotation '{quotation.QuotationNumber}' for '{quotation.ClientNameSnapshot}' (Total: ₹{quotation.GrandTotal:N2}).",
            cancellationToken: cancellationToken);

        return Result<QuotationDetailDto>.Success((await repository.GetDetailByIdAsync(quotation.Id, cancellationToken))!);
    }

    public async Task<Result<QuotationDetailDto>> UpdateAsync(
        Guid quotationId,
        SaveQuotationRequest request,
        CancellationToken cancellationToken)
    {
        var auth = await AuthorizeReadAsync(quotationId, cancellationToken);
        if (!auth.IsSuccess)
            return Result<QuotationDetailDto>.Failure(auth.Error!);

        var quotation = auth.Value!;
        if (quotation.Status == QuotationStatus.Accepted)
            return Result<QuotationDetailDto>.Failure("quotations.accepted_locked", "Accepted quotations cannot be edited directly. Duplicate to create a new revision.", 400);

        var snapshot = await ResolveRecipientSnapshotAsync(request, cancellationToken);
        if (!snapshot.IsSuccess)
            return Result<QuotationDetailDto>.Failure(snapshot.Error!);

        var userId = currentUserService.UserId!.Value;
        var now = dateTimeProvider.UtcNow;

        quotation.QuotationDate = request.QuotationDate;
        quotation.ExpiryDate = request.ExpiryDate;
        quotation.ClientId = request.ClientId;
        quotation.LeadId = request.LeadId;
        quotation.ClientNameSnapshot = snapshot.Value.Name;
        quotation.ClientAddressSnapshot = snapshot.Value.Address;
        quotation.ClientGstSnapshot = snapshot.Value.Gst;
        quotation.Status = request.SaveAsDraft ? QuotationStatus.Draft : QuotationStatus.Sent;
        quotation.CustomCharges = Math.Round(request.CustomCharges, 2, MidpointRounding.AwayFromZero);
        quotation.PaymentTerms = string.IsNullOrWhiteSpace(request.PaymentTerms) ? null : request.PaymentTerms.Trim();
        quotation.ProjectTimeline = string.IsNullOrWhiteSpace(request.ProjectTimeline) ? null : request.ProjectTimeline.Trim();
        quotation.AdditionalNotes = string.IsNullOrWhiteSpace(request.AdditionalNotes) ? null : request.AdditionalNotes.Trim();
        quotation.TermsAndConditions = string.IsNullOrWhiteSpace(request.TermsAndConditions) ? null : request.TermsAndConditions.Trim();
        quotation.UpdatedAt = now;
        quotation.UpdatedBy = userId;

        var newItems = BuildCalculatedItems(quotation.Id, request.Items, now, userId);
        await repository.ReplaceItemsAsync(quotation.Id, newItems, cancellationToken);
        quotation.Items.Clear();
        foreach (var item in newItems)
            quotation.Items.Add(item);

        quotation.RecalculateTotals();
        await repository.SaveChangesAsync(cancellationToken);

        await auditLogger.LogAsync(
            "Quotations.Updated",
            "Quotation",
            quotation.Id,
            $"Updated quotation '{quotation.QuotationNumber}' (Total: ₹{quotation.GrandTotal:N2}).",
            cancellationToken: cancellationToken);

        return Result<QuotationDetailDto>.Success((await repository.GetDetailByIdAsync(quotation.Id, cancellationToken))!);
    }

    public async Task<Result<QuotationDetailDto>> DuplicateAsync(Guid quotationId, CancellationToken cancellationToken)
    {
        var auth = await AuthorizeReadAsync(quotationId, cancellationToken);
        if (!auth.IsSuccess)
            return Result<QuotationDetailDto>.Failure(auth.Error!);

        var source = auth.Value!;
        var userId = currentUserService.UserId!.Value;
        var now = dateTimeProvider.UtcNow;
        var today = DateOnly.FromDateTime(now);
        var nextNumber = await repository.GenerateNextQuotationNumberAsync(cancellationToken);

        var copy = new Quotation
        {
            QuotationNumber = nextNumber,
            QuotationDate = today,
            ExpiryDate = today.AddDays(15),
            ClientId = source.ClientId,
            LeadId = source.LeadId,
            ClientNameSnapshot = source.ClientNameSnapshot,
            ClientAddressSnapshot = source.ClientAddressSnapshot,
            ClientGstSnapshot = source.ClientGstSnapshot,
            Status = QuotationStatus.Draft,
            CustomCharges = source.CustomCharges,
            PaymentTerms = source.PaymentTerms,
            ProjectTimeline = source.ProjectTimeline,
            AdditionalNotes = source.AdditionalNotes,
            TermsAndConditions = source.TermsAndConditions,
            AssignedEmployeeId = currentUserService.EmployeeId ?? source.AssignedEmployeeId,
            CreatedAt = now,
            UpdatedAt = now,
            CreatedBy = userId,
            UpdatedBy = userId
        };

        var idx = 0;
        foreach (var item in source.Items.OrderBy(i => i.DisplayOrder))
        {
            copy.Items.Add(new QuotationItem
            {
                QuotationId = copy.Id,
                ServiceId = item.ServiceId,
                ServicePackageId = item.ServicePackageId,
                ItemName = item.ItemName,
                Description = item.Description,
                Quantity = item.Quantity,
                UnitPrice = item.UnitPrice,
                DiscountPercentage = item.DiscountPercentage,
                DiscountAmount = item.DiscountAmount,
                GstPercentage = item.GstPercentage,
                TaxAmount = item.TaxAmount,
                LineTotal = item.LineTotal,
                DisplayOrder = ++idx,
                CreatedAt = now,
                UpdatedAt = now,
                CreatedBy = userId,
                UpdatedBy = userId
            });
        }

        copy.RecalculateTotals();
        await repository.AddAsync(copy, cancellationToken);
        await repository.SaveChangesAsync(cancellationToken);

        await auditLogger.LogAsync(
            "Quotations.Duplicated",
            "Quotation",
            copy.Id,
            $"Duplicated quotation '{source.QuotationNumber}' into '{copy.QuotationNumber}'.",
            cancellationToken: cancellationToken);

        return Result<QuotationDetailDto>.Success((await repository.GetDetailByIdAsync(copy.Id, cancellationToken))!);
    }

    public async Task<Result<QuotationDetailDto>> ChangeStatusAsync(
        Guid quotationId,
        QuotationStatus status,
        CancellationToken cancellationToken)
    {
        var auth = await AuthorizeReadAsync(quotationId, cancellationToken);
        if (!auth.IsSuccess)
            return Result<QuotationDetailDto>.Failure(auth.Error!);

        var quotation = auth.Value!;
        var prev = quotation.Status;
        quotation.Status = status;
        quotation.UpdatedAt = dateTimeProvider.UtcNow;
        quotation.UpdatedBy = currentUserService.UserId;
        await repository.SaveChangesAsync(cancellationToken);

        await auditLogger.LogAsync(
            "Quotations.StatusChanged",
            "Quotation",
            quotation.Id,
            $"Changed quotation '{quotation.QuotationNumber}' status from {prev} to {status}.",
            cancellationToken: cancellationToken);

        return Result<QuotationDetailDto>.Success((await repository.GetDetailByIdAsync(quotation.Id, cancellationToken))!);
    }

    public async Task<Result<GeneratedPdfResult>> GeneratePdfAsync(Guid quotationId, CancellationToken cancellationToken)
    {
        var auth = await AuthorizeReadAsync(quotationId, cancellationToken);
        if (!auth.IsSuccess)
            return Result<GeneratedPdfResult>.Failure(auth.Error!);

        var detail = await repository.GetDetailByIdAsync(quotationId, cancellationToken);
        if (detail is null)
            return Result<GeneratedPdfResult>.Failure("quotations.not_found", "Quotation not found.", 404);

        var pdf = await pdfGenerator.GenerateAsync(detail, cancellationToken);
        return Result<GeneratedPdfResult>.Success(pdf);
    }

    public async Task<Result> DeleteAsync(Guid quotationId, CancellationToken cancellationToken)
    {
        var auth = await AuthorizeReadAsync(quotationId, cancellationToken);
        if (!auth.IsSuccess)
            return Result.Failure(auth.Error!);

        var quotation = auth.Value!;
        var isAdmin = currentUserService.Roles.Contains("Admin", StringComparer.OrdinalIgnoreCase);
        if (!isAdmin && quotation.Status != QuotationStatus.Draft)
            return Result.Failure("quotations.delete_draft_only", "Only Draft quotations can be deleted.", 400);

        quotation.SoftDelete(currentUserService.UserId);
        await repository.SaveChangesAsync(cancellationToken);
        return Result.Success();
    }

    private async Task<Result<(string Name, string? Address, string? Gst)>> ResolveRecipientSnapshotAsync(
        SaveQuotationRequest request,
        CancellationToken cancellationToken)
    {
        if (request.ClientId.HasValue)
        {
            var clientSnap = await repository.GetClientSnapshotAsync(request.ClientId.Value, cancellationToken);
            if (!clientSnap.HasValue)
                return Result<(string, string?, string?)>.Failure("quotations.client_not_found", "Client was not found.", 400);

            return Result<(string, string?, string?)>.Success((
                string.IsNullOrWhiteSpace(request.ClientNameOverride) ? clientSnap.Value.Name : request.ClientNameOverride.Trim(),
                string.IsNullOrWhiteSpace(request.ClientAddressOverride) ? clientSnap.Value.Address : request.ClientAddressOverride.Trim(),
                string.IsNullOrWhiteSpace(request.ClientGstOverride) ? clientSnap.Value.Gst : request.ClientGstOverride.Trim()));
        }

        if (request.LeadId.HasValue)
        {
            var leadSnap = await repository.GetLeadSnapshotAsync(request.LeadId.Value, cancellationToken);
            if (!leadSnap.HasValue)
                return Result<(string, string?, string?)>.Failure("quotations.lead_not_found", "Lead was not found.", 400);

            return Result<(string, string?, string?)>.Success((
                string.IsNullOrWhiteSpace(request.ClientNameOverride) ? leadSnap.Value.Name : request.ClientNameOverride.Trim(),
                string.IsNullOrWhiteSpace(request.ClientAddressOverride) ? leadSnap.Value.Address : request.ClientAddressOverride.Trim(),
                string.IsNullOrWhiteSpace(request.ClientGstOverride) ? null : request.ClientGstOverride.Trim()));
        }

        if (string.IsNullOrWhiteSpace(request.ClientNameOverride))
            return Result<(string, string?, string?)>.Failure("quotations.recipient_required", "Select a Client, Lead, or enter Client Name.", 400);

        return Result<(string, string?, string?)>.Success((
            request.ClientNameOverride.Trim(),
            string.IsNullOrWhiteSpace(request.ClientAddressOverride) ? null : request.ClientAddressOverride.Trim(),
            string.IsNullOrWhiteSpace(request.ClientGstOverride) ? null : request.ClientGstOverride.Trim()));
    }

    private static List<QuotationItem> BuildCalculatedItems(
        Guid quotationId,
        IReadOnlyList<SaveQuotationItemRequest> requests,
        DateTime now,
        Guid userId)
    {
        var items = new List<QuotationItem>(requests.Count);
        var idx = 0;

        foreach (var req in requests)
        {
            var gross = Math.Round(req.Quantity * req.UnitPrice, 2, MidpointRounding.AwayFromZero);
            var discountAmt = Math.Round(gross * (req.DiscountPercentage / 100m), 2, MidpointRounding.AwayFromZero);
            var net = gross - discountAmt;
            var taxAmt = Math.Round(net * (req.GstPercentage / 100m), 2, MidpointRounding.AwayFromZero);
            var lineTotal = Math.Round(net + taxAmt, 2, MidpointRounding.AwayFromZero);

            items.Add(new QuotationItem
            {
                QuotationId = quotationId,
                ServiceId = req.ServiceId,
                ServicePackageId = req.ServicePackageId,
                ItemName = req.ItemName.Trim(),
                Description = string.IsNullOrWhiteSpace(req.Description) ? null : req.Description.Trim(),
                Quantity = req.Quantity,
                UnitPrice = req.UnitPrice,
                DiscountPercentage = req.DiscountPercentage,
                DiscountAmount = discountAmt,
                GstPercentage = req.GstPercentage,
                TaxAmount = taxAmt,
                LineTotal = lineTotal,
                DisplayOrder = ++idx,
                CreatedAt = now,
                UpdatedAt = now,
                CreatedBy = userId,
                UpdatedBy = userId
            });
        }

        return items;
    }

    private async Task<Result<Quotation>> AuthorizeReadAsync(Guid quotationId, CancellationToken cancellationToken)
    {
        var userId = currentUserService.UserId;
        if (!userId.HasValue)
            return Result<Quotation>.Failure("auth.unauthorized", "User is not authenticated.", 401);

        var quotation = await repository.GetTrackedWithItemsAsync(quotationId, cancellationToken);
        if (quotation is null)
            return Result<Quotation>.Failure("quotations.not_found", "Quotation not found.", 404);

        var perms = await permissionCacheService.GetEffectivePermissionsAsync(userId.Value, cancellationToken);
        if (perms.Contains(PermissionCodes.QuotationsViewAll))
            return Result<Quotation>.Success(quotation);

        if (perms.Contains(PermissionCodes.QuotationsViewAssigned) &&
            quotation.AssignedEmployeeId == currentUserService.EmployeeId)
            return Result<Quotation>.Success(quotation);

        return Result<Quotation>.Failure("quotations.forbidden", "You are not authorized to access this quotation.", 403);
    }
}
