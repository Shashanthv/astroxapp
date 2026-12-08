using AstroX.Application.Common;
using AstroX.Application.Common.Interfaces;
using AstroX.Application.Invoices.Contracts;
using AstroX.Application.Quotations.Contracts;
using AstroX.Domain.Entities.Commercial;
using AstroX.Domain.Entities.Operations;
using AstroX.Domain.Enums;
using AstroX.Domain.Security;

namespace AstroX.Application.Invoices.Services;

public sealed class InvoiceService(
    IInvoiceRepository repository,
    IInvoicePdfGenerator pdfGenerator,
    ICurrentUserService currentUserService,
    IPermissionCacheService permissionCacheService,
    IDateTimeProvider dateTimeProvider,
    IAuditLogger auditLogger) : IInvoiceService
{
    public async Task<Result<PagedResult<InvoiceSummaryDto>>> ListAsync(
        InvoiceListQuery query,
        CancellationToken cancellationToken)
    {
        var userId = currentUserService.UserId;
        if (!userId.HasValue)
            return Result<PagedResult<InvoiceSummaryDto>>.Failure("auth.unauthorized", "User is not authenticated.", 401);

        var perms = await permissionCacheService.GetEffectivePermissionsAsync(userId.Value, cancellationToken);
        var canViewAll = perms.Contains(PermissionCodes.InvoicesViewAll);
        var canViewAssigned = perms.Contains(PermissionCodes.InvoicesViewAssigned);

        if (!canViewAll && !canViewAssigned)
            return Result<PagedResult<InvoiceSummaryDto>>.Failure("invoices.forbidden", "You do not have permission to view invoices.", 403);

        var normalized = query with
        {
            Page = Math.Max(1, query.Page),
            PageSize = Math.Clamp(query.PageSize, 1, 100)
        };

        return Result<PagedResult<InvoiceSummaryDto>>.Success(
            await repository.SearchAsync(normalized, canViewAll, currentUserService.EmployeeId, cancellationToken));
    }

    public async Task<Result<InvoiceDetailDto>> GetByIdAsync(Guid invoiceId, CancellationToken cancellationToken)
    {
        var auth = await AuthorizeReadAsync(invoiceId, cancellationToken);
        if (!auth.IsSuccess)
            return Result<InvoiceDetailDto>.Failure(auth.Error!);

        var detail = await repository.GetDetailByIdAsync(invoiceId, cancellationToken);
        return detail is null
            ? Result<InvoiceDetailDto>.Failure("invoices.not_found", "Invoice not found.", 404)
            : Result<InvoiceDetailDto>.Success(detail);
    }

    public async Task<Result<InvoiceDetailDto>> CreateDraftAsync(
        SaveInvoiceRequest request,
        CancellationToken cancellationToken)
    {
        var userId = currentUserService.UserId;
        if (!userId.HasValue)
            return Result<InvoiceDetailDto>.Failure("auth.unauthorized", "User is not authenticated.", 401);

        var client = await repository.GetClientAsync(request.ClientId, cancellationToken);
        if (client is null)
            return Result<InvoiceDetailDto>.Failure("invoices.client_not_found", "Client was not found.", 400);

        var company = await repository.GetCompanyBillingProfileAsync(cancellationToken);
        var isInterState = ResolveIsInterState(request, client.GstNumber, company?.StateCode);

        var now = dateTimeProvider.UtcNow;
        var number = await repository.GenerateNextInvoiceNumberAsync(cancellationToken);
        var bankSnapshot = BuildBankDetailsSnapshot(company);

        var invoice = new Invoice
        {
            InvoiceNumber = number,
            InvoiceDate = request.InvoiceDate,
            DueDate = request.DueDate,
            ClientId = client.Id,
            QuotationId = request.QuotationId,
            ClientNameSnapshot = client.BusinessName,
            BillingAddressSnapshot = client.BusinessAddress,
            ClientGstSnapshot = client.GstNumber,
            PlaceOfSupplyStateCode = request.PlaceOfSupplyStateCode ?? ExtractStateCode(client.GstNumber) ?? company?.StateCode,
            IsInterState = isInterState,
            PaymentInstructions = string.IsNullOrWhiteSpace(request.PaymentInstructions) ? "Pay via Bank Transfer or UPI" : request.PaymentInstructions.Trim(),
            BankDetailsSnapshot = bankSnapshot,
            UpiIdSnapshot = company?.UpiId,
            Notes = string.IsNullOrWhiteSpace(request.Notes) ? null : request.Notes.Trim(),
            TermsAndConditions = string.IsNullOrWhiteSpace(request.TermsAndConditions) ? company?.DefaultInvoiceTerms : request.TermsAndConditions.Trim(),
            CreatedAt = now,
            UpdatedAt = now,
            CreatedBy = userId.Value,
            UpdatedBy = userId.Value
        };

        var items = BuildCalculatedItems(invoice.Id, request.Items, isInterState, now, userId.Value);
        foreach (var item in items)
            invoice.Items.Add(item);

        invoice.RecalculateTotals();

        await repository.AddAsync(invoice, cancellationToken);
        await repository.SaveChangesAsync(cancellationToken);

        await auditLogger.LogAsync(
            "Invoices.DraftCreated",
            "Invoice",
            invoice.Id,
            $"Created draft invoice '{invoice.InvoiceNumber}' for '{invoice.ClientNameSnapshot}' (Total: ₹{invoice.TotalAmount:N2}).",
            cancellationToken: cancellationToken);

        return Result<InvoiceDetailDto>.Success((await repository.GetDetailByIdAsync(invoice.Id, cancellationToken))!);
    }

    public async Task<Result<InvoiceDetailDto>> CreateDraftFromQuotationAsync(
        Guid quotationId,
        CancellationToken cancellationToken)
    {
        var quotation = await repository.GetQuotationWithItemsAsync(quotationId, cancellationToken);
        if (quotation is null)
            return Result<InvoiceDetailDto>.Failure("invoices.quotation_not_found", "Quotation was not found.", 404);

        if (!quotation.ClientId.HasValue)
            return Result<InvoiceDetailDto>.Failure("invoices.quotation_missing_client", "Convert the lead to a Client before generating an invoice from this quotation.", 400);

        var today = DateOnly.FromDateTime(dateTimeProvider.UtcNow);
        var items = quotation.Items
            .OrderBy(i => i.DisplayOrder)
            .Select(i => new SaveInvoiceItemRequest(
                i.ServiceId,
                i.ItemName,
                i.Description,
                "998361",
                i.Quantity,
                i.UnitPrice,
                i.DiscountAmount,
                i.GstPercentage))
            .ToList();

        return await CreateDraftAsync(
            new SaveInvoiceRequest(
                today,
                today.AddDays(15),
                quotation.ClientId.Value,
                quotation.Id,
                null,
                null,
                null,
                quotation.AdditionalNotes,
                quotation.TermsAndConditions,
                items),
            cancellationToken);
    }

    public async Task<Result<InvoiceDetailDto>> UpdateDraftAsync(
        Guid invoiceId,
        SaveInvoiceRequest request,
        CancellationToken cancellationToken)
    {
        if (!currentUserService.Roles.Contains("Admin", StringComparer.OrdinalIgnoreCase))
            return Result<InvoiceDetailDto>.Failure("invoices.admin_only", "Only administrators can edit invoices.", 403);

        var auth = await AuthorizeReadAsync(invoiceId, cancellationToken);
        if (!auth.IsSuccess)
            return Result<InvoiceDetailDto>.Failure(auth.Error!);

        var invoice = auth.Value!;
        if (invoice.Status == Domain.Enums.InvoiceStatus.Cancelled)
            return Result<InvoiceDetailDto>.Failure("invoices.cancelled", "Cancelled invoices cannot be edited.", 400);

        var client = await repository.GetClientAsync(request.ClientId, cancellationToken);
        if (client is null)
            return Result<InvoiceDetailDto>.Failure("invoices.client_not_found", "Client was not found.", 400);

        var company = await repository.GetCompanyBillingProfileAsync(cancellationToken);
        var isInterState = ResolveIsInterState(request, client.GstNumber, company?.StateCode);
        var now = dateTimeProvider.UtcNow;
        var userId = currentUserService.UserId!.Value;

        invoice.InvoiceDate = request.InvoiceDate;
        invoice.DueDate = request.DueDate;
        invoice.ClientId = client.Id;
        invoice.ClientNameSnapshot = client.BusinessName;
        invoice.BillingAddressSnapshot = client.BusinessAddress;
        invoice.ClientGstSnapshot = client.GstNumber;
        invoice.PlaceOfSupplyStateCode = request.PlaceOfSupplyStateCode ?? ExtractStateCode(client.GstNumber) ?? company?.StateCode;
        invoice.IsInterState = isInterState;
        invoice.PaymentInstructions = string.IsNullOrWhiteSpace(request.PaymentInstructions) ? invoice.PaymentInstructions : request.PaymentInstructions.Trim();
        invoice.Notes = string.IsNullOrWhiteSpace(request.Notes) ? null : request.Notes.Trim();
        invoice.TermsAndConditions = string.IsNullOrWhiteSpace(request.TermsAndConditions) ? invoice.TermsAndConditions : request.TermsAndConditions.Trim();
        invoice.UpdatedAt = now;
        invoice.UpdatedBy = userId;

        var newItems = BuildCalculatedItems(invoice.Id, request.Items, isInterState, now, userId);
        await repository.ReplaceItemsAsync(invoice.Id, newItems, cancellationToken);
        invoice.Items.Clear();
        foreach (var item in newItems)
            invoice.Items.Add(item);

        invoice.RecalculateTotals();
        await repository.SaveChangesAsync(cancellationToken);

        await auditLogger.LogAsync(
            "Invoices.DraftUpdated",
            "Invoice",
            invoice.Id,
            $"Updated draft invoice '{invoice.InvoiceNumber}' (Total: ₹{invoice.TotalAmount:N2}).",
            cancellationToken: cancellationToken);

        return Result<InvoiceDetailDto>.Success((await repository.GetDetailByIdAsync(invoice.Id, cancellationToken))!);
    }

    public async Task<Result<InvoiceDetailDto>> IssueAsync(Guid invoiceId, CancellationToken cancellationToken)
    {
        var auth = await AuthorizeReadAsync(invoiceId, cancellationToken);
        if (!auth.IsSuccess)
            return Result<InvoiceDetailDto>.Failure(auth.Error!);

        var invoice = auth.Value!;
        var userId = currentUserService.UserId!.Value;
        invoice.Issue(userId);

        if (invoice.Client.AssignedAccountManagerId.HasValue)
        {
            var managerUserId = await repository.GetUserIdByEmployeeIdAsync(
                invoice.Client.AssignedAccountManagerId.Value,
                cancellationToken);
            if (managerUserId.HasValue)
            {
                await repository.AddNotificationAsync(new Notification
                {
                    RecipientUserId = managerUserId.Value,
                    Type = NotificationType.InvoiceGenerated,
                    Title = "Invoice Issued",
                    Message = $"Invoice {invoice.InvoiceNumber} for {invoice.ClientNameSnapshot} (₹{invoice.TotalAmount:N2}) was issued.",
                    RelatedEntityType = "Invoice",
                    RelatedEntityId = invoice.Id
                }, cancellationToken);
            }
        }

        await repository.SaveChangesAsync(cancellationToken);

        await auditLogger.LogAsync(
            "Invoices.Issued",
            "Invoice",
            invoice.Id,
            $"Issued GST invoice '{invoice.InvoiceNumber}' for ₹{invoice.TotalAmount:N2}.",
            cancellationToken: cancellationToken);

        return Result<InvoiceDetailDto>.Success((await repository.GetDetailByIdAsync(invoice.Id, cancellationToken))!);
    }

    public async Task<Result<InvoiceDetailDto>> RecordPaymentAsync(
        Guid invoiceId,
        RecordPaymentRequest request,
        CancellationToken cancellationToken)
    {
        var auth = await AuthorizeReadAsync(invoiceId, cancellationToken);
        if (!auth.IsSuccess)
            return Result<InvoiceDetailDto>.Failure(auth.Error!);

        var invoice = auth.Value!;
        var userId = currentUserService.UserId!.Value;
        var empId = currentUserService.EmployeeId;
        if (!empId.HasValue)
            return Result<InvoiceDetailDto>.Failure("invoices.employee_required", "Only linked employee profiles can record payments.", 403);

        invoice.ApplyPayment(request.Amount, userId);

        var payRef = await repository.GenerateNextPaymentReferenceAsync(cancellationToken);
        var now = dateTimeProvider.UtcNow;

        var payment = new Payment
        {
            InvoiceId = invoice.Id,
            ClientId = invoice.ClientId,
            PaymentReference = payRef,
            PaymentDate = request.PaymentDateUtc ?? now,
            Amount = Math.Round(request.Amount, 2, MidpointRounding.AwayFromZero),
            PaymentMethod = request.PaymentMethod,
            TransactionId = string.IsNullOrWhiteSpace(request.TransactionId) ? null : request.TransactionId.Trim(),
            Notes = string.IsNullOrWhiteSpace(request.Notes) ? null : request.Notes.Trim(),
            RecordedByEmployeeId = empId.Value,
            CreatedAt = now,
            UpdatedAt = now,
            CreatedBy = userId,
            UpdatedBy = userId
        };

        await repository.AddPaymentAsync(payment, cancellationToken);

        var adminIds = await repository.GetAdminUserIdsAsync(cancellationToken);
        foreach (var adminUserId in adminIds)
        {
            await repository.AddNotificationAsync(new Notification
            {
                RecipientUserId = adminUserId,
                Type = NotificationType.PaymentReceived,
                Title = "Payment Received",
                Message = $"₹{payment.Amount:N2} received against {invoice.InvoiceNumber} ({invoice.ClientNameSnapshot}). Balance: ₹{invoice.BalanceDue:N2}.",
                RelatedEntityType = "Invoice",
                RelatedEntityId = invoice.Id
            }, cancellationToken);
        }

        await repository.SaveChangesAsync(cancellationToken);

        await auditLogger.LogAsync(
            "Invoices.PaymentRecorded",
            "Payment",
            payment.Id,
            $"Recorded payment {payRef} of ₹{payment.Amount:N2} against invoice '{invoice.InvoiceNumber}'. Remaining balance: ₹{invoice.BalanceDue:N2}.",
            metadata: new { invoice.InvoiceNumber, payment.Amount, payment.PaymentMethod, payment.TransactionId },
            cancellationToken: cancellationToken);

        return Result<InvoiceDetailDto>.Success((await repository.GetDetailByIdAsync(invoice.Id, cancellationToken))!);
    }

    public async Task<Result<InvoiceDetailDto>> CancelAsync(
        Guid invoiceId,
        CancelInvoiceRequest request,
        CancellationToken cancellationToken)
    {
        var auth = await AuthorizeReadAsync(invoiceId, cancellationToken);
        if (!auth.IsSuccess)
            return Result<InvoiceDetailDto>.Failure(auth.Error!);

        var invoice = auth.Value!;
        invoice.Cancel(request.Reason, currentUserService.UserId!.Value);
        await repository.SaveChangesAsync(cancellationToken);

        await auditLogger.LogAsync(
            "Invoices.Cancelled",
            "Invoice",
            invoice.Id,
            $"Cancelled invoice '{invoice.InvoiceNumber}'. Reason: {invoice.CancellationReason}",
            cancellationToken: cancellationToken);

        return Result<InvoiceDetailDto>.Success((await repository.GetDetailByIdAsync(invoice.Id, cancellationToken))!);
    }

    public async Task<Result<InvoiceDetailDto>> SupersedeAsync(
        Guid invoiceId,
        SupersedeInvoiceRequest request,
        CancellationToken cancellationToken)
    {
        var auth = await AuthorizeReadAsync(invoiceId, cancellationToken);
        if (!auth.IsSuccess)
            return Result<InvoiceDetailDto>.Failure(auth.Error!);

        var original = auth.Value!;
        var userId = currentUserService.UserId!.Value;
        var now = dateTimeProvider.UtcNow;

        original.Cancel($"Superseded: {request.Reason.Trim()}", userId);

        var replacementNumber = await repository.GenerateNextInvoiceNumberAsync(cancellationToken);
        var replacement = new Invoice
        {
            InvoiceNumber = replacementNumber,
            InvoiceDate = DateOnly.FromDateTime(now),
            DueDate = original.DueDate < DateOnly.FromDateTime(now) ? DateOnly.FromDateTime(now).AddDays(15) : original.DueDate,
            ClientId = original.ClientId,
            QuotationId = original.QuotationId,
            ClientNameSnapshot = original.ClientNameSnapshot,
            BillingAddressSnapshot = original.BillingAddressSnapshot,
            ClientGstSnapshot = original.ClientGstSnapshot,
            PlaceOfSupplyStateCode = original.PlaceOfSupplyStateCode,
            IsInterState = original.IsInterState,
            PaymentInstructions = original.PaymentInstructions,
            BankDetailsSnapshot = original.BankDetailsSnapshot,
            UpiIdSnapshot = original.UpiIdSnapshot,
            Notes = original.Notes,
            TermsAndConditions = original.TermsAndConditions,
            CreatedAt = now,
            UpdatedAt = now,
            CreatedBy = userId,
            UpdatedBy = userId
        };

        var idx = 0;
        foreach (var item in original.Items.OrderBy(i => i.DisplayOrder))
        {
            replacement.Items.Add(new InvoiceItem
            {
                InvoiceId = replacement.Id,
                ServiceId = item.ServiceId,
                ItemName = item.ItemName,
                Description = item.Description,
                HsnSacCode = item.HsnSacCode,
                Quantity = item.Quantity,
                UnitPrice = item.UnitPrice,
                DiscountAmount = item.DiscountAmount,
                TaxableAmount = item.TaxableAmount,
                GstPercentage = item.GstPercentage,
                CgstAmount = item.CgstAmount,
                SgstAmount = item.SgstAmount,
                IgstAmount = item.IgstAmount,
                LineTotal = item.LineTotal,
                DisplayOrder = ++idx,
                CreatedAt = now,
                UpdatedAt = now,
                CreatedBy = userId,
                UpdatedBy = userId
            });
        }

        replacement.RecalculateTotals();
        original.SupersededByInvoiceId = replacement.Id;

        await repository.AddAsync(replacement, cancellationToken);
        await repository.SaveChangesAsync(cancellationToken);

        await auditLogger.LogAsync(
            "Invoices.Superseded",
            "Invoice",
            original.Id,
            $"Cancelled invoice '{original.InvoiceNumber}' and created correction draft '{replacement.InvoiceNumber}'. Reason: {request.Reason}",
            metadata: new { OriginalInvoiceId = original.Id, ReplacementInvoiceId = replacement.Id },
            cancellationToken: cancellationToken);

        return Result<InvoiceDetailDto>.Success((await repository.GetDetailByIdAsync(replacement.Id, cancellationToken))!);
    }

    public async Task<Result<GeneratedPdfResult>> GeneratePdfAsync(Guid invoiceId, CancellationToken cancellationToken)
    {
        var auth = await AuthorizeReadAsync(invoiceId, cancellationToken);
        if (!auth.IsSuccess)
            return Result<GeneratedPdfResult>.Failure(auth.Error!);

        var detail = await repository.GetDetailByIdAsync(invoiceId, cancellationToken);
        if (detail is null)
            return Result<GeneratedPdfResult>.Failure("invoices.not_found", "Invoice not found.", 404);

        return Result<GeneratedPdfResult>.Success(await pdfGenerator.GenerateAsync(detail, cancellationToken));
    }

    public async Task<Result<IReadOnlyList<TaxSettingDto>>> GetTaxSettingsAsync(CancellationToken cancellationToken) =>
        Result<IReadOnlyList<TaxSettingDto>>.Success(await repository.GetTaxSettingsAsync(cancellationToken));

    public async Task<Result<CompanyBillingProfileDto?>> GetCompanyProfileAsync(CancellationToken cancellationToken) =>
        Result<CompanyBillingProfileDto?>.Success(await repository.GetCompanyBillingProfileAsync(cancellationToken));

    private static bool ResolveIsInterState(SaveInvoiceRequest request, string? clientGst, string? companyStateCode)
    {
        if (request.IsInterStateOverride.HasValue)
            return request.IsInterStateOverride.Value;

        var supplyState = request.PlaceOfSupplyStateCode ?? ExtractStateCode(clientGst);
        if (!string.IsNullOrWhiteSpace(supplyState) && !string.IsNullOrWhiteSpace(companyStateCode))
            return !string.Equals(supplyState.Trim(), companyStateCode.Trim(), StringComparison.OrdinalIgnoreCase);

        return false;
    }

    private static string? ExtractStateCode(string? gstNumber)
    {
        if (string.IsNullOrWhiteSpace(gstNumber) || gstNumber.Trim().Length < 2)
            return null;
        var prefix = gstNumber.Trim()[..2];
        return prefix.All(char.IsDigit) ? prefix : null;
    }

    private static string? BuildBankDetailsSnapshot(CompanyBillingProfileDto? company)
    {
        if (company is null || string.IsNullOrWhiteSpace(company.BankName))
            return null;
        return $"{company.BankName} | A/C: {company.BankAccountNumber} | IFSC: {company.IfscCode}";
    }

    private static List<InvoiceItem> BuildCalculatedItems(
        Guid invoiceId,
        IReadOnlyList<SaveInvoiceItemRequest> requests,
        bool isInterState,
        DateTime now,
        Guid userId)
    {
        var list = new List<InvoiceItem>(requests.Count);
        var idx = 0;

        foreach (var req in requests)
        {
            var gross = Math.Round(req.Quantity * req.UnitPrice, 2, MidpointRounding.AwayFromZero);
            var discount = Math.Min(gross, Math.Round(req.DiscountAmount, 2, MidpointRounding.AwayFromZero));
            var taxable = Math.Round(gross - discount, 2, MidpointRounding.AwayFromZero);
            var totalTax = Math.Round(taxable * (req.GstPercentage / 100m), 2, MidpointRounding.AwayFromZero);

            decimal cgst = 0m, sgst = 0m, igst = 0m;
            if (isInterState)
            {
                igst = totalTax;
            }
            else
            {
                cgst = Math.Round(totalTax / 2m, 2, MidpointRounding.AwayFromZero);
                sgst = Math.Round(totalTax - cgst, 2, MidpointRounding.AwayFromZero);
            }

            list.Add(new InvoiceItem
            {
                InvoiceId = invoiceId,
                ServiceId = req.ServiceId,
                ItemName = req.ItemName.Trim(),
                Description = string.IsNullOrWhiteSpace(req.Description) ? null : req.Description.Trim(),
                HsnSacCode = string.IsNullOrWhiteSpace(req.HsnSacCode) ? "998361" : req.HsnSacCode.Trim(),
                Quantity = req.Quantity,
                UnitPrice = req.UnitPrice,
                DiscountAmount = discount,
                TaxableAmount = taxable,
                GstPercentage = req.GstPercentage,
                CgstAmount = cgst,
                SgstAmount = sgst,
                IgstAmount = igst,
                LineTotal = Math.Round(taxable + cgst + sgst + igst, 2, MidpointRounding.AwayFromZero),
                DisplayOrder = ++idx,
                CreatedAt = now,
                UpdatedAt = now,
                CreatedBy = userId,
                UpdatedBy = userId
            });
        }

        return list;
    }

    private async Task<Result<Invoice>> AuthorizeReadAsync(Guid invoiceId, CancellationToken cancellationToken)
    {
        var userId = currentUserService.UserId;
        if (!userId.HasValue)
            return Result<Invoice>.Failure("auth.unauthorized", "User is not authenticated.", 401);

        var invoice = await repository.GetTrackedWithItemsAndClientAsync(invoiceId, cancellationToken);
        if (invoice is null)
            return Result<Invoice>.Failure("invoices.not_found", "Invoice not found.", 404);

        var perms = await permissionCacheService.GetEffectivePermissionsAsync(userId.Value, cancellationToken);
        if (perms.Contains(PermissionCodes.InvoicesViewAll))
            return Result<Invoice>.Success(invoice);

        if (perms.Contains(PermissionCodes.InvoicesViewAssigned) &&
            invoice.Client.AssignedAccountManagerId == currentUserService.EmployeeId)
            return Result<Invoice>.Success(invoice);

        return Result<Invoice>.Failure("invoices.forbidden", "You are not authorized to access this invoice.", 403);
    }
}
