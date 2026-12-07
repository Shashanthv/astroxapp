using AstroX.Application.Common;
using AstroX.Application.Documents.Contracts;
using AstroX.Application.Documents.Services;
using AstroX.Domain.Entities.Operations;
using AstroX.Domain.Enums;
using Microsoft.EntityFrameworkCore;

namespace AstroX.Infrastructure.Persistence.Repositories;

public sealed class DocumentRepository(AstroXDbContext dbContext) : IDocumentRepository
{
    public async Task<PagedResult<DocumentDto>> SearchAsync(
        DocumentListQuery query,
        bool canViewCompany,
        Guid? employeeId,
        CancellationToken cancellationToken)
    {
        var docs = ApplyScope(dbContext.Documents.AsNoTracking().AsQueryable(), canViewCompany, employeeId);

        if (query.FolderCategory.HasValue)
            docs = docs.Where(d => d.FolderCategory == query.FolderCategory.Value);

        if (!string.IsNullOrWhiteSpace(query.EntityType))
            docs = docs.Where(d => d.EntityType == query.EntityType);

        if (query.EntityId.HasValue)
            docs = docs.Where(d => d.EntityId == query.EntityId.Value);

        if (!string.IsNullOrWhiteSpace(query.Search))
        {
            var term = query.Search.Trim();
            docs = docs.Where(d =>
                EF.Functions.ILike(d.FileName, $"%{term}%") ||
                EF.Functions.ILike(d.OriginalFileName, $"%{term}%") ||
                (d.Description != null && EF.Functions.ILike(d.Description, $"%{term}%")));
        }

        var totalCount = await docs.CountAsync(cancellationToken);

        var rawItems = await docs
            .OrderByDescending(d => d.CreatedAt)
            .Skip((query.Page - 1) * query.PageSize)
            .Take(query.PageSize)
            .Select(d => new
            {
                d.Id,
                d.FileName,
                d.OriginalFileName,
                d.MimeType,
                d.FileSizeBytes,
                FolderCategory = d.FolderCategory.ToString(),
                d.EntityType,
                d.EntityId,
                d.Description,
                d.Version,
                d.UploadedByEmployeeId,
                UploadedByEmployeeName = d.UploadedByEmployee.FullName,
                d.CreatedAt,
                d.UpdatedAt
            })
            .ToListAsync(cancellationToken);

        var items = rawItems
            .Select(d => new DocumentDto(
                d.Id,
                d.FileName,
                d.OriginalFileName,
                d.MimeType,
                d.FileSizeBytes,
                d.FolderCategory,
                d.EntityType,
                d.EntityId,
                d.Description,
                d.Version,
                d.UploadedByEmployeeId,
                d.UploadedByEmployeeName,
                DocumentService.IsPreviewableMimeType(d.MimeType),
                d.CreatedAt,
                d.UpdatedAt))
            .ToList();

        return new PagedResult<DocumentDto>(items, query.Page, query.PageSize, totalCount);
    }

    public async Task<IReadOnlyList<DocumentDto>> GetUploadHistoryAsync(
        bool canViewCompany,
        Guid? employeeId,
        int limit,
        CancellationToken cancellationToken)
    {
        var docs = ApplyScope(dbContext.Documents.AsNoTracking().AsQueryable(), canViewCompany, employeeId);

        var rawItems = await docs
            .OrderByDescending(d => d.CreatedAt)
            .Take(limit)
            .Select(d => new
            {
                d.Id,
                d.FileName,
                d.OriginalFileName,
                d.MimeType,
                d.FileSizeBytes,
                FolderCategory = d.FolderCategory.ToString(),
                d.EntityType,
                d.EntityId,
                d.Description,
                d.Version,
                d.UploadedByEmployeeId,
                UploadedByEmployeeName = d.UploadedByEmployee.FullName,
                d.CreatedAt,
                d.UpdatedAt
            })
            .ToListAsync(cancellationToken);

        return rawItems
            .Select(d => new DocumentDto(
                d.Id,
                d.FileName,
                d.OriginalFileName,
                d.MimeType,
                d.FileSizeBytes,
                d.FolderCategory,
                d.EntityType,
                d.EntityId,
                d.Description,
                d.Version,
                d.UploadedByEmployeeId,
                d.UploadedByEmployeeName,
                DocumentService.IsPreviewableMimeType(d.MimeType),
                d.CreatedAt,
                d.UpdatedAt))
            .ToList();
    }

    public Task<Document?> GetByIdAsync(Guid documentId, CancellationToken cancellationToken) =>
        dbContext.Documents.FirstOrDefaultAsync(d => d.Id == documentId, cancellationToken);

    public async Task<DocumentDto?> GetDtoByIdAsync(Guid documentId, CancellationToken cancellationToken)
    {
        var raw = await dbContext.Documents.AsNoTracking()
            .Where(d => d.Id == documentId)
            .Select(d => new
            {
                d.Id,
                d.FileName,
                d.OriginalFileName,
                d.MimeType,
                d.FileSizeBytes,
                FolderCategory = d.FolderCategory.ToString(),
                d.EntityType,
                d.EntityId,
                d.Description,
                d.Version,
                d.UploadedByEmployeeId,
                UploadedByEmployeeName = d.UploadedByEmployee.FullName,
                d.CreatedAt,
                d.UpdatedAt
            })
            .FirstOrDefaultAsync(cancellationToken);

        return raw is null
            ? null
            : new DocumentDto(
                raw.Id,
                raw.FileName,
                raw.OriginalFileName,
                raw.MimeType,
                raw.FileSizeBytes,
                raw.FolderCategory,
                raw.EntityType,
                raw.EntityId,
                raw.Description,
                raw.Version,
                raw.UploadedByEmployeeId,
                raw.UploadedByEmployeeName,
                DocumentService.IsPreviewableMimeType(raw.MimeType),
                raw.CreatedAt,
                raw.UpdatedAt);
    }

    public async Task<int> GetNextVersionNumberAsync(
        DocumentFolderCategory category,
        string originalFileName,
        string? entityType,
        Guid? entityId,
        CancellationToken cancellationToken)
    {
        var latestVersion = await dbContext.Documents.AsNoTracking()
            .Where(d =>
                d.FolderCategory == category &&
                d.OriginalFileName == originalFileName &&
                d.EntityType == entityType &&
                d.EntityId == entityId)
            .MaxAsync(d => (int?)d.Version, cancellationToken);

        return (latestVersion ?? 0) + 1;
    }

    public async Task<bool> CanEmployeeAccessDocumentAsync(
        Document document,
        Guid employeeId,
        CancellationToken cancellationToken)
    {
        if (document.UploadedByEmployeeId == employeeId)
            return true;

        if (!document.EntityId.HasValue || string.IsNullOrWhiteSpace(document.EntityType))
            return false;

        return document.EntityType switch
        {
            "Lead" => await dbContext.Leads.AsNoTracking().AnyAsync(
                l => l.Id == document.EntityId.Value && l.AssignedEmployeeId == employeeId, cancellationToken),
            "Client" => await dbContext.Clients.AsNoTracking().AnyAsync(
                c => c.Id == document.EntityId.Value && c.AssignedAccountManagerId == employeeId, cancellationToken),
            "Meeting" => await dbContext.Meetings.AsNoTracking().AnyAsync(
                m => m.Id == document.EntityId.Value &&
                     (m.AssignedEmployeeId == employeeId || m.Participants.Any(p => p.EmployeeId == employeeId)),
                cancellationToken),
            "Quotation" => await dbContext.Quotations.AsNoTracking().AnyAsync(
                q => q.Id == document.EntityId.Value && q.AssignedEmployeeId == employeeId, cancellationToken),
            "Invoice" => await dbContext.Invoices.AsNoTracking().AnyAsync(
                i => i.Id == document.EntityId.Value && i.Client.AssignedAccountManagerId == employeeId, cancellationToken),
            "Project" => await dbContext.Projects.AsNoTracking().AnyAsync(
                p => p.Id == document.EntityId.Value && p.OwnerEmployeeId == employeeId, cancellationToken),
            _ => false
        };
    }

    public Task<bool> TargetEntityExistsAsync(string entityType, Guid entityId, CancellationToken cancellationToken) =>
        entityType switch
        {
            "Client" => dbContext.Clients.AsNoTracking().AnyAsync(x => x.Id == entityId, cancellationToken),
            "Lead" => dbContext.Leads.AsNoTracking().AnyAsync(x => x.Id == entityId, cancellationToken),
            "Meeting" => dbContext.Meetings.AsNoTracking().AnyAsync(x => x.Id == entityId, cancellationToken),
            "Quotation" => dbContext.Quotations.AsNoTracking().AnyAsync(x => x.Id == entityId, cancellationToken),
            "Invoice" => dbContext.Invoices.AsNoTracking().AnyAsync(x => x.Id == entityId, cancellationToken),
            "Employee" => dbContext.Employees.AsNoTracking().AnyAsync(x => x.Id == entityId, cancellationToken),
            "Project" => dbContext.Projects.AsNoTracking().AnyAsync(x => x.Id == entityId, cancellationToken),
            _ => Task.FromResult(false)
        };

    public async Task AddAsync(Document document, CancellationToken cancellationToken) =>
        await dbContext.Documents.AddAsync(document, cancellationToken);

    public Task SaveChangesAsync(CancellationToken cancellationToken) =>
        dbContext.SaveChangesAsync(cancellationToken);

    private IQueryable<Document> ApplyScope(
        IQueryable<Document> docs,
        bool canViewCompany,
        Guid? employeeId)
    {
        if (canViewCompany)
            return docs;

        if (!employeeId.HasValue)
            return docs.Where(_ => false);

        var empId = employeeId.Value;
        return docs.Where(d =>
            d.UploadedByEmployeeId == empId ||
            (d.EntityType == "Lead" && d.EntityId.HasValue && dbContext.Leads.Any(l => l.Id == d.EntityId.Value && l.AssignedEmployeeId == empId)) ||
            (d.EntityType == "Client" && d.EntityId.HasValue && dbContext.Clients.Any(c => c.Id == d.EntityId.Value && c.AssignedAccountManagerId == empId)) ||
            (d.EntityType == "Meeting" && d.EntityId.HasValue && dbContext.Meetings.Any(m => m.Id == d.EntityId.Value && (m.AssignedEmployeeId == empId || m.Participants.Any(p => p.EmployeeId == empId)))) ||
            (d.EntityType == "Quotation" && d.EntityId.HasValue && dbContext.Quotations.Any(q => q.Id == d.EntityId.Value && q.AssignedEmployeeId == empId)) ||
            (d.EntityType == "Invoice" && d.EntityId.HasValue && dbContext.Invoices.Any(i => i.Id == d.EntityId.Value && i.Client.AssignedAccountManagerId == empId)) ||
            (d.EntityType == "Project" && d.EntityId.HasValue && dbContext.Projects.Any(p => p.Id == d.EntityId.Value && p.OwnerEmployeeId == empId)));
    }
}
