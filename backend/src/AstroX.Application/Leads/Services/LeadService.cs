using AstroX.Application.Common;
using AstroX.Application.Common.Interfaces;
using AstroX.Application.Leads.Contracts;
using AstroX.Domain.Entities.Crm;
using AstroX.Domain.Entities.Operations;
using AstroX.Domain.Enums;
using AstroX.Domain.Security;

namespace AstroX.Application.Leads.Services;

public sealed class LeadService(
    ILeadRepository leadRepository,
    ICurrentUserService currentUserService,
    IPermissionCacheService permissionCacheService,
    IDateTimeProvider dateTimeProvider,
    IAuditLogger auditLogger) : ILeadService
{
    public async Task<Result<IReadOnlyList<LeadSourceDto>>> GetLeadSourcesAsync(CancellationToken cancellationToken) =>
        Result<IReadOnlyList<LeadSourceDto>>.Success(await leadRepository.GetLeadSourcesAsync(cancellationToken));

    public async Task<Result<PagedResult<LeadSummaryDto>>> ListAsync(
        LeadListQuery query,
        CancellationToken cancellationToken)
    {
        var userId = currentUserService.UserId;
        if (!userId.HasValue)
            return Result<PagedResult<LeadSummaryDto>>.Failure("auth.unauthorized", "User is not authenticated.", 401);

        var perms = await permissionCacheService.GetEffectivePermissionsAsync(userId.Value, cancellationToken);
        var canViewAll = perms.Contains(PermissionCodes.LeadsViewAll);
        var canViewAssigned = perms.Contains(PermissionCodes.LeadsViewAssigned);

        if (!canViewAll && !canViewAssigned)
            return Result<PagedResult<LeadSummaryDto>>.Failure("leads.forbidden", "You do not have permission to view leads.", 403);

        var normalized = query with
        {
            Page = Math.Max(1, query.Page),
            PageSize = Math.Clamp(query.PageSize, 1, 100)
        };

        var result = await leadRepository.SearchAsync(normalized, canViewAll, currentUserService.EmployeeId, cancellationToken);
        return Result<PagedResult<LeadSummaryDto>>.Success(result);
    }

    public async Task<Result<IReadOnlyList<DuplicateLeadMatchDto>>> CheckDuplicatesAsync(
        string? phoneNumber,
        string? whatsAppNumber,
        string? email,
        string? businessName,
        Guid? excludeLeadId,
        CancellationToken cancellationToken)
    {
        var matches = await leadRepository.FindDuplicatesAsync(
            phoneNumber,
            whatsAppNumber,
            email,
            businessName,
            excludeLeadId,
            cancellationToken);

        return Result<IReadOnlyList<DuplicateLeadMatchDto>>.Success(matches);
    }

    public async Task<Result<LeadDetailDto>> GetByIdAsync(Guid leadId, CancellationToken cancellationToken)
    {
        var authCheck = await AuthorizeLeadReadAsync(leadId, cancellationToken);
        if (!authCheck.IsSuccess)
            return Result<LeadDetailDto>.Failure(authCheck.Error!);

        var detail = await leadRepository.GetDetailByIdAsync(leadId, cancellationToken);
        return detail is null
            ? Result<LeadDetailDto>.Failure("leads.not_found", "Lead not found.", 404)
            : Result<LeadDetailDto>.Success(detail);
    }

    public async Task<Result<LeadDetailDto>> CreateAsync(CreateLeadRequest request, CancellationToken cancellationToken)
    {
        var userId = currentUserService.UserId;
        if (!userId.HasValue)
            return Result<LeadDetailDto>.Failure("auth.unauthorized", "User is not authenticated.", 401);

        if (!await leadRepository.LeadSourceExistsAsync(request.LeadSourceId, cancellationToken))
            return Result<LeadDetailDto>.Failure("leads.invalid_source", "Selected lead source was not found.", 400);

        if (!request.IgnoreDuplicateWarning)
        {
            var duplicates = await leadRepository.FindDuplicatesAsync(
                request.PhoneNumber,
                request.WhatsAppNumber,
                request.Email,
                request.BusinessName,
                null,
                cancellationToken);

            if (duplicates.Count > 0)
            {
                var first = duplicates[0];
                return Result<LeadDetailDto>.Failure(
                    "leads.duplicate_detected",
                    $"Potential duplicate found: '{first.BusinessName}' ({first.LeadCode}, matched by {first.MatchReason}). Confirm override to proceed.",
                    409);
            }
        }

        var perms = await permissionCacheService.GetEffectivePermissionsAsync(userId.Value, cancellationToken);
        var assignedEmployeeId = request.AssignedEmployeeId;
        if (assignedEmployeeId.HasValue && assignedEmployeeId != currentUserService.EmployeeId &&
            !perms.Contains(PermissionCodes.LeadsAssign))
        {
            return Result<LeadDetailDto>.Failure("leads.assign_forbidden", "You do not have permission to assign leads to other employees.", 403);
        }

        assignedEmployeeId ??= currentUserService.EmployeeId;
        if (assignedEmployeeId.HasValue && !await leadRepository.EmployeeExistsAsync(assignedEmployeeId.Value, cancellationToken))
            return Result<LeadDetailDto>.Failure("leads.invalid_assignee", "Assigned employee was not found.", 400);

        var now = dateTimeProvider.UtcNow;
        var leadCode = await leadRepository.GenerateNextLeadCodeAsync(cancellationToken);

        var lead = new Lead
        {
            LeadCode = leadCode,
            BusinessName = request.BusinessName.Trim(),
            ContactPerson = request.ContactPerson.Trim(),
            PhoneNumber = request.PhoneNumber.Trim(),
            WhatsAppNumber = string.IsNullOrWhiteSpace(request.WhatsAppNumber) ? null : request.WhatsAppNumber.Trim(),
            Email = string.IsNullOrWhiteSpace(request.Email) ? null : request.Email.Trim().ToLowerInvariant(),
            BusinessCategory = string.IsNullOrWhiteSpace(request.BusinessCategory) ? null : request.BusinessCategory.Trim(),
            Website = string.IsNullOrWhiteSpace(request.Website) ? null : request.Website.Trim(),
            BusinessAddress = string.IsNullOrWhiteSpace(request.BusinessAddress) ? null : request.BusinessAddress.Trim(),
            City = string.IsNullOrWhiteSpace(request.City) ? null : request.City.Trim(),
            LeadSourceId = request.LeadSourceId,
            EstimatedBudget = request.EstimatedBudget,
            Priority = request.Priority,
            Status = request.Status,
            AssignedEmployeeId = assignedEmployeeId,
            NextFollowUpAt = request.NextFollowUpAt,
            AdditionalNotes = string.IsNullOrWhiteSpace(request.AdditionalNotes) ? null : request.AdditionalNotes.Trim(),
            CreatedAt = now,
            UpdatedAt = now,
            CreatedBy = userId.Value,
            UpdatedBy = userId.Value
        };

        await leadRepository.AddLeadAsync(lead, cancellationToken);
        if (request.InterestedServiceIds is { Count: > 0 })
        {
            await leadRepository.ReplaceInterestedServicesAsync(lead.Id, request.InterestedServiceIds, userId.Value, cancellationToken);
        }

        await leadRepository.AddActivityAsync(new LeadActivity
        {
            LeadId = lead.Id,
            ActivityType = LeadActivityType.Created,
            Title = $"Lead {leadCode} created",
            Description = $"Initial status: {lead.Status}",
            NewStatus = lead.Status,
            PerformedByEmployeeId = currentUserService.EmployeeId,
            OccurredAt = now
        }, cancellationToken);

        if (assignedEmployeeId.HasValue && assignedEmployeeId != currentUserService.EmployeeId)
        {
            var assigneeUserId = await leadRepository.GetUserIdByEmployeeIdAsync(assignedEmployeeId.Value, cancellationToken);
            if (assigneeUserId.HasValue)
            {
                await leadRepository.AddNotificationAsync(new Notification
                {
                    RecipientUserId = assigneeUserId.Value,
                    Type = NotificationType.NewLeadAssigned,
                    Title = "New Lead Assigned",
                    Message = $"{lead.BusinessName} ({lead.LeadCode}) was assigned to you.",
                    RelatedEntityType = "Lead",
                    RelatedEntityId = lead.Id
                }, cancellationToken);
            }
        }

        await leadRepository.SaveChangesAsync(cancellationToken);

        await auditLogger.LogAsync(
            "Leads.Created",
            "Lead",
            lead.Id,
            $"Created lead '{lead.BusinessName}' ({lead.LeadCode}).",
            userId: userId,
            employeeId: currentUserService.EmployeeId,
            cancellationToken: cancellationToken);

        var created = await leadRepository.GetDetailByIdAsync(lead.Id, cancellationToken);
        return Result<LeadDetailDto>.Success(created!);
    }

    public async Task<Result<LeadDetailDto>> UpdateAsync(Guid leadId, UpdateLeadRequest request, CancellationToken cancellationToken)
    {
        var authCheck = await AuthorizeLeadWriteAsync(leadId, cancellationToken);
        if (!authCheck.IsSuccess)
            return Result<LeadDetailDto>.Failure(authCheck.Error!);

        var lead = authCheck.Value!;
        if (!await leadRepository.LeadSourceExistsAsync(request.LeadSourceId, cancellationToken))
            return Result<LeadDetailDto>.Failure("leads.invalid_source", "Selected lead source was not found.", 400);

        var now = dateTimeProvider.UtcNow;
        var prevStatus = lead.Status;

        lead.BusinessName = request.BusinessName.Trim();
        lead.ContactPerson = request.ContactPerson.Trim();
        lead.PhoneNumber = request.PhoneNumber.Trim();
        lead.WhatsAppNumber = string.IsNullOrWhiteSpace(request.WhatsAppNumber) ? null : request.WhatsAppNumber.Trim();
        lead.Email = string.IsNullOrWhiteSpace(request.Email) ? null : request.Email.Trim().ToLowerInvariant();
        lead.BusinessCategory = string.IsNullOrWhiteSpace(request.BusinessCategory) ? null : request.BusinessCategory.Trim();
        lead.Website = string.IsNullOrWhiteSpace(request.Website) ? null : request.Website.Trim();
        lead.BusinessAddress = string.IsNullOrWhiteSpace(request.BusinessAddress) ? null : request.BusinessAddress.Trim();
        lead.City = string.IsNullOrWhiteSpace(request.City) ? null : request.City.Trim();
        lead.LeadSourceId = request.LeadSourceId;
        lead.EstimatedBudget = request.EstimatedBudget;
        lead.Priority = request.Priority;
        lead.Status = request.Status;
        lead.NextFollowUpAt = request.NextFollowUpAt;
        lead.AdditionalNotes = string.IsNullOrWhiteSpace(request.AdditionalNotes) ? null : request.AdditionalNotes.Trim();
        lead.UpdatedAt = now;
        lead.UpdatedBy = currentUserService.UserId;

        if (request.InterestedServiceIds is not null)
        {
            await leadRepository.ReplaceInterestedServicesAsync(lead.Id, request.InterestedServiceIds, currentUserService.UserId!.Value, cancellationToken);
        }

        if (prevStatus != request.Status)
        {
            await leadRepository.AddActivityAsync(new LeadActivity
            {
                LeadId = lead.Id,
                ActivityType = LeadActivityType.StatusChanged,
                Title = $"Status changed from {prevStatus} to {request.Status}",
                PreviousStatus = prevStatus,
                NewStatus = request.Status,
                PerformedByEmployeeId = currentUserService.EmployeeId,
                OccurredAt = now
            }, cancellationToken);
        }

        await leadRepository.SaveChangesAsync(cancellationToken);
        var updated = await leadRepository.GetDetailByIdAsync(lead.Id, cancellationToken);
        return Result<LeadDetailDto>.Success(updated!);
    }

    public async Task<Result<LeadDetailDto>> ChangeStatusAsync(
        Guid leadId,
        ChangeLeadStatusRequest request,
        CancellationToken cancellationToken)
    {
        var authCheck = await AuthorizeLeadWriteAsync(leadId, cancellationToken);
        if (!authCheck.IsSuccess)
            return Result<LeadDetailDto>.Failure(authCheck.Error!);

        var lead = authCheck.Value!;
        var now = dateTimeProvider.UtcNow;
        var prevStatus = lead.Status;

        if (prevStatus != request.Status)
        {
            lead.Status = request.Status;
            lead.UpdatedAt = now;
            lead.UpdatedBy = currentUserService.UserId;

            await leadRepository.AddActivityAsync(new LeadActivity
            {
                LeadId = lead.Id,
                ActivityType = LeadActivityType.StatusChanged,
                Title = $"Pipeline moved from {prevStatus} to {request.Status}",
                Description = string.IsNullOrWhiteSpace(request.Notes) ? null : request.Notes.Trim(),
                PreviousStatus = prevStatus,
                NewStatus = request.Status,
                PerformedByEmployeeId = currentUserService.EmployeeId,
                OccurredAt = now
            }, cancellationToken);

            await leadRepository.SaveChangesAsync(cancellationToken);
        }

        return Result<LeadDetailDto>.Success((await leadRepository.GetDetailByIdAsync(lead.Id, cancellationToken))!);
    }

    public async Task<Result<LeadDetailDto>> TransferAsync(
        Guid leadId,
        TransferLeadRequest request,
        CancellationToken cancellationToken)
    {
        var lead = await leadRepository.GetTrackedByIdAsync(leadId, cancellationToken);
        if (lead is null)
            return Result<LeadDetailDto>.Failure("leads.not_found", "Lead not found.", 404);

        if (!await leadRepository.EmployeeExistsAsync(request.TargetEmployeeId, cancellationToken))
            return Result<LeadDetailDto>.Failure("leads.invalid_assignee", "Target employee was not found.", 400);

        var now = dateTimeProvider.UtcNow;
        lead.AssignedEmployeeId = request.TargetEmployeeId;
        lead.UpdatedAt = now;
        lead.UpdatedBy = currentUserService.UserId;

        await leadRepository.AddActivityAsync(new LeadActivity
        {
            LeadId = lead.Id,
            ActivityType = LeadActivityType.Transferred,
            Title = "Lead ownership transferred",
            Description = string.IsNullOrWhiteSpace(request.Reason) ? null : request.Reason.Trim(),
            PerformedByEmployeeId = currentUserService.EmployeeId,
            OccurredAt = now
        }, cancellationToken);

        var targetUserId = await leadRepository.GetUserIdByEmployeeIdAsync(request.TargetEmployeeId, cancellationToken);
        if (targetUserId.HasValue)
        {
            await leadRepository.AddNotificationAsync(new Notification
            {
                RecipientUserId = targetUserId.Value,
                Type = NotificationType.NewLeadAssigned,
                Title = "Lead Transferred to You",
                Message = $"{lead.BusinessName} ({lead.LeadCode}) was transferred to you.",
                RelatedEntityType = "Lead",
                RelatedEntityId = lead.Id
            }, cancellationToken);
        }

        await leadRepository.SaveChangesAsync(cancellationToken);

        await auditLogger.LogAsync(
            "Leads.Transferred",
            "Lead",
            lead.Id,
            $"Transferred lead '{lead.LeadCode}' to employee '{request.TargetEmployeeId}'.",
            cancellationToken: cancellationToken);

        return Result<LeadDetailDto>.Success((await leadRepository.GetDetailByIdAsync(lead.Id, cancellationToken))!);
    }

    public async Task<Result<LeadDetailDto>> AddFollowUpAsync(
        Guid leadId,
        AddLeadFollowUpRequest request,
        CancellationToken cancellationToken)
    {
        var authCheck = await AuthorizeLeadWriteAsync(leadId, cancellationToken);
        if (!authCheck.IsSuccess)
            return Result<LeadDetailDto>.Failure(authCheck.Error!);

        var lead = authCheck.Value!;
        var now = dateTimeProvider.UtcNow;

        if (request.NextFollowUpAt.HasValue)
        {
            lead.NextFollowUpAt = request.NextFollowUpAt;
        }
        lead.UpdatedAt = now;
        lead.UpdatedBy = currentUserService.UserId;

        await leadRepository.AddActivityAsync(new LeadActivity
        {
            LeadId = lead.Id,
            ActivityType = request.NextFollowUpAt.HasValue ? LeadActivityType.FollowUpScheduled : LeadActivityType.NoteAdded,
            Title = request.Title.Trim(),
            Description = string.IsNullOrWhiteSpace(request.Description) ? null : request.Description.Trim(),
            PerformedByEmployeeId = currentUserService.EmployeeId,
            OccurredAt = now
        }, cancellationToken);

        await leadRepository.SaveChangesAsync(cancellationToken);
        return Result<LeadDetailDto>.Success((await leadRepository.GetDetailByIdAsync(lead.Id, cancellationToken))!);
    }

    public async Task<Result<Guid>> ConvertToClientAsync(
        Guid leadId,
        ConvertLeadToClientRequest request,
        CancellationToken cancellationToken)
    {
        var authCheck = await AuthorizeLeadWriteAsync(leadId, cancellationToken);
        if (!authCheck.IsSuccess)
            return Result<Guid>.Failure(authCheck.Error!);

        var lead = authCheck.Value!;
        if (lead.ConvertedClientId.HasValue)
            return Result<Guid>.Failure("leads.already_converted", "This lead has already been converted into a client.", 409);

        var now = dateTimeProvider.UtcNow;
        var userId = currentUserService.UserId!.Value;
        var clientCode = await leadRepository.GenerateNextClientCodeAsync(cancellationToken);

        var managerId = request.AssignedAccountManagerId ?? lead.AssignedEmployeeId ?? currentUserService.EmployeeId;

        var client = new Client
        {
            ClientCode = clientCode,
            BusinessName = lead.BusinessName,
            ContactPerson = lead.ContactPerson,
            MobileNumber = lead.PhoneNumber,
            WhatsAppNumber = lead.WhatsAppNumber,
            Email = lead.Email,
            Website = lead.Website,
            BusinessAddress = lead.BusinessAddress,
            GstNumber = string.IsNullOrWhiteSpace(request.GstNumber) ? null : request.GstNumber.Trim().ToUpperInvariant(),
            Industry = string.IsNullOrWhiteSpace(request.Industry) ? lead.BusinessCategory : request.Industry.Trim(),
            AssignedAccountManagerId = managerId,
            ClientSince = DateOnly.FromDateTime(now),
            Status = ClientStatus.Active,
            Notes = string.IsNullOrWhiteSpace(request.Notes) ? lead.AdditionalNotes : request.Notes.Trim(),
            OriginLeadId = lead.Id,
            CreatedAt = now,
            UpdatedAt = now,
            CreatedBy = userId,
            UpdatedBy = userId
        };

        var primaryContact = new ClientContact
        {
            ClientId = client.Id,
            FullName = lead.ContactPerson,
            Email = lead.Email,
            PhoneNumber = lead.PhoneNumber,
            WhatsAppNumber = lead.WhatsAppNumber,
            IsPrimary = true,
            CreatedAt = now,
            UpdatedAt = now,
            CreatedBy = userId,
            UpdatedBy = userId
        };

        var prevStatus = lead.Status;
        lead.Status = LeadStatus.Won;
        lead.ConvertedClientId = client.Id;
        lead.ConvertedAt = now;
        lead.UpdatedAt = now;
        lead.UpdatedBy = userId;

        await leadRepository.AddClientFromConversionAsync(client, primaryContact, cancellationToken);
        await leadRepository.AddActivityAsync(new LeadActivity
        {
            LeadId = lead.Id,
            ActivityType = LeadActivityType.Converted,
            Title = $"Converted to Client {clientCode}",
            PreviousStatus = prevStatus,
            NewStatus = LeadStatus.Won,
            PerformedByEmployeeId = currentUserService.EmployeeId,
            OccurredAt = now
        }, cancellationToken);

        await leadRepository.SaveChangesAsync(cancellationToken);

        await auditLogger.LogAsync(
            "Leads.ConvertedToClient",
            "Lead",
            lead.Id,
            $"Converted lead '{lead.LeadCode}' into client '{client.ClientCode}'.",
            metadata: new { ClientId = client.Id, ClientCode = client.ClientCode },
            userId: userId,
            employeeId: currentUserService.EmployeeId,
            cancellationToken: cancellationToken);

        return Result<Guid>.Success(client.Id);
    }

    public async Task<Result> DeleteAsync(Guid leadId, CancellationToken cancellationToken)
    {
        var lead = await leadRepository.GetTrackedByIdAsync(leadId, cancellationToken);
        if (lead is null)
            return Result.Failure("leads.not_found", "Lead not found.", 404);

        lead.SoftDelete(currentUserService.UserId);
        await leadRepository.SaveChangesAsync(cancellationToken);

        await auditLogger.LogAsync(
            "Leads.Deleted",
            "Lead",
            lead.Id,
            $"Soft-deleted lead '{lead.BusinessName}' ({lead.LeadCode}).",
            cancellationToken: cancellationToken);

        return Result.Success();
    }

    private async Task<Result<Lead>> AuthorizeLeadReadAsync(Guid leadId, CancellationToken cancellationToken)
    {
        var userId = currentUserService.UserId;
        if (!userId.HasValue)
            return Result<Lead>.Failure("auth.unauthorized", "User is not authenticated.", 401);

        var lead = await leadRepository.GetTrackedByIdAsync(leadId, cancellationToken);
        if (lead is null)
            return Result<Lead>.Failure("leads.not_found", "Lead not found.", 404);

        var perms = await permissionCacheService.GetEffectivePermissionsAsync(userId.Value, cancellationToken);
        if (perms.Contains(PermissionCodes.LeadsViewAll))
            return Result<Lead>.Success(lead);

        if (perms.Contains(PermissionCodes.LeadsViewAssigned) &&
            lead.AssignedEmployeeId == currentUserService.EmployeeId)
            return Result<Lead>.Success(lead);

        return Result<Lead>.Failure("leads.forbidden", "You are not authorized to access this lead.", 403);
    }

    private async Task<Result<Lead>> AuthorizeLeadWriteAsync(Guid leadId, CancellationToken cancellationToken)
    {
        var userId = currentUserService.UserId;
        if (!userId.HasValue)
            return Result<Lead>.Failure("auth.unauthorized", "User is not authenticated.", 401);

        var lead = await leadRepository.GetTrackedByIdAsync(leadId, cancellationToken);
        if (lead is null)
            return Result<Lead>.Failure("leads.not_found", "Lead not found.", 404);

        var perms = await permissionCacheService.GetEffectivePermissionsAsync(userId.Value, cancellationToken);
        if (perms.Contains(PermissionCodes.LeadsUpdateAll))
            return Result<Lead>.Success(lead);

        if (perms.Contains(PermissionCodes.LeadsUpdateAssigned) &&
            lead.AssignedEmployeeId == currentUserService.EmployeeId)
            return Result<Lead>.Success(lead);

        return Result<Lead>.Failure("leads.forbidden", "You are not authorized to modify this lead.", 403);
    }
}
