using AstroX.Application.Clients.Contracts;
using AstroX.Application.Common;
using AstroX.Application.Common.Interfaces;
using AstroX.Domain.Entities.Crm;
using AstroX.Domain.Security;

namespace AstroX.Application.Clients.Services;

public sealed class ClientService(
    IClientRepository clientRepository,
    ICurrentUserService currentUserService,
    IPermissionCacheService permissionCacheService,
    IDateTimeProvider dateTimeProvider,
    IAuditLogger auditLogger) : IClientService
{
    public async Task<Result<PagedResult<ClientSummaryDto>>> ListAsync(
        ClientListQuery query,
        CancellationToken cancellationToken)
    {
        var userId = currentUserService.UserId;
        if (!userId.HasValue)
            return Result<PagedResult<ClientSummaryDto>>.Failure("auth.unauthorized", "User is not authenticated.", 401);

        var perms = await permissionCacheService.GetEffectivePermissionsAsync(userId.Value, cancellationToken);
        var canViewAll = perms.Contains(PermissionCodes.ClientsViewAll);
        var canViewPermitted = perms.Contains(PermissionCodes.ClientsViewPermitted);

        if (!canViewAll && !canViewPermitted)
            return Result<PagedResult<ClientSummaryDto>>.Failure("clients.forbidden", "You do not have permission to view clients.", 403);

        var normalized = query with
        {
            Page = Math.Max(1, query.Page),
            PageSize = Math.Clamp(query.PageSize, 1, 100)
        };

        return Result<PagedResult<ClientSummaryDto>>.Success(
            await clientRepository.SearchAsync(normalized, canViewAll, currentUserService.EmployeeId, cancellationToken));
    }

    public async Task<Result<ClientDetailDto>> GetByIdAsync(Guid clientId, CancellationToken cancellationToken)
    {
        var auth = await AuthorizeClientReadAsync(clientId, cancellationToken);
        if (!auth.IsSuccess)
            return Result<ClientDetailDto>.Failure(auth.Error!);

        var detail = await clientRepository.GetDetailByIdAsync(clientId, cancellationToken);
        return detail is null
            ? Result<ClientDetailDto>.Failure("clients.not_found", "Client not found.", 404)
            : Result<ClientDetailDto>.Success(detail);
    }

    public async Task<Result<IReadOnlyList<ClientTimelineEntryDto>>> GetTimelineAsync(
        Guid clientId,
        CancellationToken cancellationToken)
    {
        var auth = await AuthorizeClientReadAsync(clientId, cancellationToken);
        if (!auth.IsSuccess)
            return Result<IReadOnlyList<ClientTimelineEntryDto>>.Failure(auth.Error!);

        var timeline = await clientRepository.GetTimelineAsync(clientId, cancellationToken);
        return Result<IReadOnlyList<ClientTimelineEntryDto>>.Success(timeline);
    }

    public async Task<Result<ClientDetailDto>> CreateAsync(
        CreateClientRequest request,
        CancellationToken cancellationToken)
    {
        var userId = currentUserService.UserId;
        if (!userId.HasValue)
            return Result<ClientDetailDto>.Failure("auth.unauthorized", "User is not authenticated.", 401);

        var managerId = request.AssignedAccountManagerId ?? currentUserService.EmployeeId;
        if (managerId.HasValue && !await clientRepository.EmployeeExistsAsync(managerId.Value, cancellationToken))
            return Result<ClientDetailDto>.Failure("clients.invalid_manager", "Assigned account manager was not found.", 400);

        var now = dateTimeProvider.UtcNow;
        var clientCode = await clientRepository.GenerateNextClientCodeAsync(cancellationToken);

        var client = new Client
        {
            ClientCode = clientCode,
            BusinessName = request.BusinessName.Trim(),
            ContactPerson = request.ContactPerson.Trim(),
            MobileNumber = request.MobileNumber.Trim(),
            WhatsAppNumber = string.IsNullOrWhiteSpace(request.WhatsAppNumber) ? null : request.WhatsAppNumber.Trim(),
            Email = string.IsNullOrWhiteSpace(request.Email) ? null : request.Email.Trim().ToLowerInvariant(),
            Website = string.IsNullOrWhiteSpace(request.Website) ? null : request.Website.Trim(),
            BusinessAddress = string.IsNullOrWhiteSpace(request.BusinessAddress) ? null : request.BusinessAddress.Trim(),
            GstNumber = string.IsNullOrWhiteSpace(request.GstNumber) ? null : request.GstNumber.Trim().ToUpperInvariant(),
            Industry = string.IsNullOrWhiteSpace(request.Industry) ? null : request.Industry.Trim(),
            AssignedAccountManagerId = managerId,
            ClientSince = request.ClientSince ?? DateOnly.FromDateTime(now),
            Status = request.Status,
            Notes = string.IsNullOrWhiteSpace(request.Notes) ? null : request.Notes.Trim(),
            CreatedAt = now,
            UpdatedAt = now,
            CreatedBy = userId.Value,
            UpdatedBy = userId.Value
        };

        var primaryContact = new ClientContact
        {
            ClientId = client.Id,
            FullName = client.ContactPerson,
            Email = client.Email,
            PhoneNumber = client.MobileNumber,
            WhatsAppNumber = client.WhatsAppNumber,
            IsPrimary = true,
            CreatedAt = now,
            UpdatedAt = now,
            CreatedBy = userId.Value,
            UpdatedBy = userId.Value
        };

        await clientRepository.AddClientAsync(client, primaryContact, cancellationToken);
        await clientRepository.SaveChangesAsync(cancellationToken);

        await auditLogger.LogAsync(
            "Clients.Created",
            "Client",
            client.Id,
            $"Created client '{client.BusinessName}' ({client.ClientCode}).",
            cancellationToken: cancellationToken);

        return Result<ClientDetailDto>.Success((await clientRepository.GetDetailByIdAsync(client.Id, cancellationToken))!);
    }

    public async Task<Result<ClientDetailDto>> UpdateAsync(
        Guid clientId,
        UpdateClientRequest request,
        CancellationToken cancellationToken)
    {
        var auth = await AuthorizeClientReadAsync(clientId, cancellationToken);
        if (!auth.IsSuccess)
            return Result<ClientDetailDto>.Failure(auth.Error!);

        var client = auth.Value!;
        if (request.AssignedAccountManagerId.HasValue &&
            !await clientRepository.EmployeeExistsAsync(request.AssignedAccountManagerId.Value, cancellationToken))
        {
            return Result<ClientDetailDto>.Failure("clients.invalid_manager", "Assigned account manager was not found.", 400);
        }

        client.BusinessName = request.BusinessName.Trim();
        client.ContactPerson = request.ContactPerson.Trim();
        client.MobileNumber = request.MobileNumber.Trim();
        client.WhatsAppNumber = string.IsNullOrWhiteSpace(request.WhatsAppNumber) ? null : request.WhatsAppNumber.Trim();
        client.Email = string.IsNullOrWhiteSpace(request.Email) ? null : request.Email.Trim().ToLowerInvariant();
        client.Website = string.IsNullOrWhiteSpace(request.Website) ? null : request.Website.Trim();
        client.BusinessAddress = string.IsNullOrWhiteSpace(request.BusinessAddress) ? null : request.BusinessAddress.Trim();
        client.GstNumber = string.IsNullOrWhiteSpace(request.GstNumber) ? null : request.GstNumber.Trim().ToUpperInvariant();
        client.Industry = string.IsNullOrWhiteSpace(request.Industry) ? null : request.Industry.Trim();
        client.AssignedAccountManagerId = request.AssignedAccountManagerId;
        client.Status = request.Status;
        client.Notes = string.IsNullOrWhiteSpace(request.Notes) ? null : request.Notes.Trim();
        client.UpdatedAt = dateTimeProvider.UtcNow;
        client.UpdatedBy = currentUserService.UserId;

        await clientRepository.SaveChangesAsync(cancellationToken);

        await auditLogger.LogAsync(
            "Clients.Updated",
            "Client",
            client.Id,
            $"Updated client '{client.BusinessName}' ({client.ClientCode}).",
            cancellationToken: cancellationToken);

        return Result<ClientDetailDto>.Success((await clientRepository.GetDetailByIdAsync(client.Id, cancellationToken))!);
    }

    public async Task<Result<ClientContactDto>> AddContactAsync(
        Guid clientId,
        AddClientContactRequest request,
        CancellationToken cancellationToken)
    {
        var auth = await AuthorizeClientReadAsync(clientId, cancellationToken);
        if (!auth.IsSuccess)
            return Result<ClientContactDto>.Failure(auth.Error!);

        var now = dateTimeProvider.UtcNow;
        var contact = new ClientContact
        {
            ClientId = clientId,
            FullName = request.FullName.Trim(),
            Designation = string.IsNullOrWhiteSpace(request.Designation) ? null : request.Designation.Trim(),
            Email = string.IsNullOrWhiteSpace(request.Email) ? null : request.Email.Trim().ToLowerInvariant(),
            PhoneNumber = request.PhoneNumber.Trim(),
            WhatsAppNumber = string.IsNullOrWhiteSpace(request.WhatsAppNumber) ? null : request.WhatsAppNumber.Trim(),
            IsPrimary = request.IsPrimary,
            CreatedAt = now,
            UpdatedAt = now,
            CreatedBy = currentUserService.UserId,
            UpdatedBy = currentUserService.UserId
        };

        await clientRepository.AddContactAsync(contact, cancellationToken);
        await clientRepository.SaveChangesAsync(cancellationToken);

        return Result<ClientContactDto>.Success(new ClientContactDto(
            contact.Id,
            contact.FullName,
            contact.Designation,
            contact.Email,
            contact.PhoneNumber,
            contact.WhatsAppNumber,
            contact.IsPrimary));
    }

    public async Task<Result> DeleteContactAsync(Guid clientId, Guid contactId, CancellationToken cancellationToken)
    {
        var auth = await AuthorizeClientReadAsync(clientId, cancellationToken);
        if (!auth.IsSuccess)
            return Result.Failure(auth.Error!);

        var contact = await clientRepository.GetContactAsync(clientId, contactId, cancellationToken);
        if (contact is null)
            return Result.Failure("clients.contact_not_found", "Client contact not found.", 404);

        contact.SoftDelete(currentUserService.UserId);
        await clientRepository.SaveChangesAsync(cancellationToken);
        return Result.Success();
    }

    public async Task<Result> AddNoteAsync(
        Guid clientId,
        AddClientNoteRequest request,
        CancellationToken cancellationToken)
    {
        var auth = await AuthorizeClientReadAsync(clientId, cancellationToken);
        if (!auth.IsSuccess)
            return Result.Failure(auth.Error!);

        await auditLogger.LogAsync(
            "Clients.NoteAdded",
            "Client",
            clientId,
            $"{request.Title.Trim()}: {request.Note.Trim()}",
            metadata: new { Title = request.Title.Trim(), Note = request.Note.Trim() },
            cancellationToken: cancellationToken);

        return Result.Success();
    }

    public async Task<Result> DeleteAsync(Guid clientId, CancellationToken cancellationToken)
    {
        var client = await clientRepository.GetTrackedByIdAsync(clientId, cancellationToken);
        if (client is null)
            return Result.Failure("clients.not_found", "Client not found.", 404);

        client.SoftDelete(currentUserService.UserId);
        await clientRepository.SaveChangesAsync(cancellationToken);

        await auditLogger.LogAsync(
            "Clients.Deleted",
            "Client",
            client.Id,
            $"Soft-deleted client '{client.BusinessName}' ({client.ClientCode}).",
            cancellationToken: cancellationToken);

        return Result.Success();
    }

    private async Task<Result<Client>> AuthorizeClientReadAsync(Guid clientId, CancellationToken cancellationToken)
    {
        var userId = currentUserService.UserId;
        if (!userId.HasValue)
            return Result<Client>.Failure("auth.unauthorized", "User is not authenticated.", 401);

        var client = await clientRepository.GetTrackedByIdAsync(clientId, cancellationToken);
        if (client is null)
            return Result<Client>.Failure("clients.not_found", "Client not found.", 404);

        var perms = await permissionCacheService.GetEffectivePermissionsAsync(userId.Value, cancellationToken);
        if (perms.Contains(PermissionCodes.ClientsViewAll))
            return Result<Client>.Success(client);

        if (perms.Contains(PermissionCodes.ClientsViewPermitted) &&
            client.AssignedAccountManagerId == currentUserService.EmployeeId)
            return Result<Client>.Success(client);

        return Result<Client>.Failure("clients.forbidden", "You are not authorized to access this client record.", 403);
    }
}
