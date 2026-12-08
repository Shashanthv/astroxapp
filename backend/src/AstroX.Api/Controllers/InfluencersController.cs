using AstroX.Application.Common.Interfaces;
using AstroX.Domain.Entities.Operations;
using AstroX.Infrastructure.Persistence;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace AstroX.Api.Controllers;

[Route("api/v1/influencers")]
[Authorize]
public sealed class InfluencersController(
    AstroXDbContext db,
    ICurrentUserService currentUserService) : ApiControllerBase
{
    public sealed record SaveInfluencerRequest(
        string Name,
        string Handle,
        string Platform,
        string? Niche,
        int FollowersCount,
        decimal EngagementRate,
        string? PhoneNumber,
        string? Email,
        string? City,
        decimal RatePerDeliverable,
        string Status,
        Guid? ClientId,
        Guid? AssignedEmployeeId,
        string? Notes);

    public sealed record SaveInfluencerTaskRequest(
        string Title,
        string DeliverableType,
        string? Description,
        DateOnly? DueDate,
        decimal Fee,
        string? ContentUrl);

    public sealed record UpdateInfluencerTaskStatusRequest(string Status, string? ContentUrl);

    [HttpGet]
    public async Task<IActionResult> List(
        [FromQuery] string? search = null,
        [FromQuery] string? platform = null,
        [FromQuery] string? status = null,
        CancellationToken cancellationToken = default)
    {
        var query = db.Influencers.AsNoTracking().AsQueryable();

        if (!string.IsNullOrWhiteSpace(search))
        {
            var term = search.Trim().ToLower();
            query = query.Where(x =>
                x.Name.ToLower().Contains(term) ||
                x.Handle.ToLower().Contains(term) ||
                (x.Niche != null && x.Niche.ToLower().Contains(term)));
        }

        if (!string.IsNullOrWhiteSpace(platform))
            query = query.Where(x => x.Platform == platform);

        if (!string.IsNullOrWhiteSpace(status))
            query = query.Where(x => x.Status == status);

        var items = await query
            .OrderByDescending(x => x.UpdatedAt)
            .Select(x => new
            {
                x.Id,
                x.Name,
                x.Handle,
                x.Platform,
                x.Niche,
                x.FollowersCount,
                x.EngagementRate,
                x.PhoneNumber,
                x.Email,
                x.City,
                x.RatePerDeliverable,
                x.Status,
                x.ClientId,
                x.AssignedEmployeeId,
                x.Notes,
                TotalTasks = x.Tasks.Count,
                PendingTasks = x.Tasks.Count(t => t.Status != "Approved" && t.Status != "Paid"),
                x.CreatedAt,
            })
            .ToListAsync(cancellationToken);

        return Ok(items);
    }

    [HttpGet("{id:guid}")]
    public async Task<IActionResult> GetById(Guid id, CancellationToken cancellationToken)
    {
        var item = await db.Influencers
            .AsNoTracking()
            .Where(x => x.Id == id)
            .Select(x => new
            {
                x.Id,
                x.Name,
                x.Handle,
                x.Platform,
                x.Niche,
                x.FollowersCount,
                x.EngagementRate,
                x.PhoneNumber,
                x.Email,
                x.City,
                x.RatePerDeliverable,
                x.Status,
                x.ClientId,
                x.AssignedEmployeeId,
                x.Notes,
                Tasks = x.Tasks
                    .OrderBy(t => t.DueDate)
                    .ThenByDescending(t => t.CreatedAt)
                    .Select(t => new
                    {
                        t.Id,
                        t.InfluencerId,
                        t.Title,
                        t.DeliverableType,
                        t.Description,
                        t.DueDate,
                        t.Fee,
                        t.Status,
                        t.ContentUrl,
                        t.CreatedAt,
                    })
                    .ToList(),
                x.CreatedAt,
            })
            .FirstOrDefaultAsync(cancellationToken);

        return item is null ? NotFound() : Ok(item);
    }

    [HttpPost]
    public async Task<IActionResult> Create([FromBody] SaveInfluencerRequest request, CancellationToken cancellationToken)
    {
        if (string.IsNullOrWhiteSpace(request.Name) || string.IsNullOrWhiteSpace(request.Handle))
            return BadRequest(new ProblemDetails { Title = "Validation Failed", Detail = "Name and Handle are required." });

        var entity = new Influencer
        {
            Name = request.Name.Trim(),
            Handle = request.Handle.Trim(),
            Platform = string.IsNullOrWhiteSpace(request.Platform) ? "Instagram" : request.Platform.Trim(),
            Niche = string.IsNullOrWhiteSpace(request.Niche) ? null : request.Niche.Trim(),
            FollowersCount = Math.Max(0, request.FollowersCount),
            EngagementRate = Math.Max(0, request.EngagementRate),
            PhoneNumber = string.IsNullOrWhiteSpace(request.PhoneNumber) ? null : request.PhoneNumber.Trim(),
            Email = string.IsNullOrWhiteSpace(request.Email) ? null : request.Email.Trim(),
            City = string.IsNullOrWhiteSpace(request.City) ? null : request.City.Trim(),
            RatePerDeliverable = Math.Max(0, request.RatePerDeliverable),
            Status = string.IsNullOrWhiteSpace(request.Status) ? "Active" : request.Status.Trim(),
            ClientId = request.ClientId,
            AssignedEmployeeId = request.AssignedEmployeeId ?? currentUserService.EmployeeId,
            Notes = string.IsNullOrWhiteSpace(request.Notes) ? null : request.Notes.Trim(),
        };

        db.Influencers.Add(entity);
        await db.SaveChangesAsync(cancellationToken);

        return CreatedAtAction(nameof(GetById), new { id = entity.Id }, new { entity.Id, entity.Name, entity.Handle });
    }

    [HttpPut("{id:guid}")]
    public async Task<IActionResult> Update(Guid id, [FromBody] SaveInfluencerRequest request, CancellationToken cancellationToken)
    {
        var entity = await db.Influencers.FirstOrDefaultAsync(x => x.Id == id, cancellationToken);
        if (entity is null) return NotFound();

        entity.Name = request.Name.Trim();
        entity.Handle = request.Handle.Trim();
        entity.Platform = string.IsNullOrWhiteSpace(request.Platform) ? entity.Platform : request.Platform.Trim();
        entity.Niche = string.IsNullOrWhiteSpace(request.Niche) ? null : request.Niche.Trim();
        entity.FollowersCount = Math.Max(0, request.FollowersCount);
        entity.EngagementRate = Math.Max(0, request.EngagementRate);
        entity.PhoneNumber = string.IsNullOrWhiteSpace(request.PhoneNumber) ? null : request.PhoneNumber.Trim();
        entity.Email = string.IsNullOrWhiteSpace(request.Email) ? null : request.Email.Trim();
        entity.City = string.IsNullOrWhiteSpace(request.City) ? null : request.City.Trim();
        entity.RatePerDeliverable = Math.Max(0, request.RatePerDeliverable);
        entity.Status = string.IsNullOrWhiteSpace(request.Status) ? entity.Status : request.Status.Trim();
        entity.ClientId = request.ClientId;
        entity.AssignedEmployeeId = request.AssignedEmployeeId;
        entity.Notes = string.IsNullOrWhiteSpace(request.Notes) ? null : request.Notes.Trim();

        await db.SaveChangesAsync(cancellationToken);
        return Ok(new { entity.Id, entity.Name, entity.Handle });
    }

    [HttpDelete("{id:guid}")]
    public async Task<IActionResult> Delete(Guid id, CancellationToken cancellationToken)
    {
        var entity = await db.Influencers.FirstOrDefaultAsync(x => x.Id == id, cancellationToken);
        if (entity is null) return NotFound();

        db.Influencers.Remove(entity);
        await db.SaveChangesAsync(cancellationToken);
        return NoContent();
    }

    [HttpPost("{id:guid}/tasks")]
    public async Task<IActionResult> AddTask(Guid id, [FromBody] SaveInfluencerTaskRequest request, CancellationToken cancellationToken)
    {
        var exists = await db.Influencers.AnyAsync(x => x.Id == id, cancellationToken);
        if (!exists) return NotFound();
        if (string.IsNullOrWhiteSpace(request.Title))
            return BadRequest(new ProblemDetails { Title = "Validation Failed", Detail = "Deliverable title is required." });

        var task = new InfluencerTask
        {
            InfluencerId = id,
            Title = request.Title.Trim(),
            DeliverableType = string.IsNullOrWhiteSpace(request.DeliverableType) ? "Reel" : request.DeliverableType.Trim(),
            Description = string.IsNullOrWhiteSpace(request.Description) ? null : request.Description.Trim(),
            DueDate = request.DueDate,
            Fee = Math.Max(0, request.Fee),
            Status = "Pending",
            ContentUrl = string.IsNullOrWhiteSpace(request.ContentUrl) ? null : request.ContentUrl.Trim(),
        };

        db.InfluencerTasks.Add(task);
        await db.SaveChangesAsync(cancellationToken);
        return StatusCode(StatusCodes.Status201Created, new { task.Id, task.Title, task.Status });
    }

    [HttpPatch("{id:guid}/tasks/{taskId:guid}/status")]
    public async Task<IActionResult> UpdateTaskStatus(
        Guid id,
        Guid taskId,
        [FromBody] UpdateInfluencerTaskStatusRequest request,
        CancellationToken cancellationToken)
    {
        var task = await db.InfluencerTasks.FirstOrDefaultAsync(t => t.Id == taskId && t.InfluencerId == id, cancellationToken);
        if (task is null) return NotFound();

        task.Status = string.IsNullOrWhiteSpace(request.Status) ? task.Status : request.Status.Trim();
        if (request.ContentUrl is not null)
            task.ContentUrl = string.IsNullOrWhiteSpace(request.ContentUrl) ? null : request.ContentUrl.Trim();

        await db.SaveChangesAsync(cancellationToken);
        return Ok(new { task.Id, task.Status, task.ContentUrl });
    }

    [HttpDelete("{id:guid}/tasks/{taskId:guid}")]
    public async Task<IActionResult> DeleteTask(Guid id, Guid taskId, CancellationToken cancellationToken)
    {
        var task = await db.InfluencerTasks.FirstOrDefaultAsync(t => t.Id == taskId && t.InfluencerId == id, cancellationToken);
        if (task is null) return NotFound();

        db.InfluencerTasks.Remove(task);
        await db.SaveChangesAsync(cancellationToken);
        return NoContent();
    }
}
