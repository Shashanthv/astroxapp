using AstroX.Api.Security;
using AstroX.Application.Clients.Contracts;
using AstroX.Application.Common;
using AstroX.Domain.Enums;
using AstroX.Domain.Security;
using FluentValidation;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace AstroX.Api.Controllers;

[Route("api/v1/clients")]
[Authorize]
public sealed class ClientsController(IClientService clientService) : ApiControllerBase
{
    [HttpGet]
    [ProducesResponseType(typeof(PagedResult<ClientSummaryDto>), StatusCodes.Status200OK)]
    public async Task<IActionResult> List(
        [FromQuery] string? search = null,
        [FromQuery] ClientStatus? status = null,
        [FromQuery] Guid? assignedAccountManagerId = null,
        [FromQuery] int page = 1,
        [FromQuery] int pageSize = 20,
        CancellationToken cancellationToken = default)
    {
        return ToActionResult(await clientService.ListAsync(
            new ClientListQuery(search, status, assignedAccountManagerId, page, pageSize),
            cancellationToken));
    }

    [HttpGet("{clientId:guid}")]
    [ProducesResponseType(typeof(ClientDetailDto), StatusCodes.Status200OK)]
    public async Task<IActionResult> GetById(Guid clientId, CancellationToken cancellationToken) =>
        ToActionResult(await clientService.GetByIdAsync(clientId, cancellationToken));

    [HttpGet("{clientId:guid}/timeline")]
    [ProducesResponseType(typeof(IReadOnlyList<ClientTimelineEntryDto>), StatusCodes.Status200OK)]
    public async Task<IActionResult> GetTimeline(Guid clientId, CancellationToken cancellationToken) =>
        ToActionResult(await clientService.GetTimelineAsync(clientId, cancellationToken));

    [HttpPost]
    [RequirePermission(PermissionCodes.ClientsCreate)]
    [ProducesResponseType(typeof(ClientDetailDto), StatusCodes.Status201Created)]
    public async Task<IActionResult> Create(
        [FromBody] CreateClientRequest request,
        [FromServices] IValidator<CreateClientRequest> validator,
        CancellationToken cancellationToken)
    {
        await ValidateAsync(validator, request, cancellationToken);
        var result = await clientService.CreateAsync(request, cancellationToken);
        if (!result.IsSuccess) return ToActionResult(result);

        return CreatedAtAction(nameof(GetById), new { clientId = result.Value!.Id }, result.Value);
    }

    [HttpPut("{clientId:guid}")]
    [RequirePermission(PermissionCodes.ClientsUpdate)]
    [ProducesResponseType(typeof(ClientDetailDto), StatusCodes.Status200OK)]
    public async Task<IActionResult> Update(
        Guid clientId,
        [FromBody] UpdateClientRequest request,
        [FromServices] IValidator<UpdateClientRequest> validator,
        CancellationToken cancellationToken)
    {
        await ValidateAsync(validator, request, cancellationToken);
        return ToActionResult(await clientService.UpdateAsync(clientId, request, cancellationToken));
    }

    [HttpPost("{clientId:guid}/contacts")]
    [RequirePermission(PermissionCodes.ClientsUpdate)]
    [ProducesResponseType(typeof(ClientContactDto), StatusCodes.Status201Created)]
    public async Task<IActionResult> AddContact(
        Guid clientId,
        [FromBody] AddClientContactRequest request,
        [FromServices] IValidator<AddClientContactRequest> validator,
        CancellationToken cancellationToken)
    {
        await ValidateAsync(validator, request, cancellationToken);
        var result = await clientService.AddContactAsync(clientId, request, cancellationToken);
        return result.IsSuccess ? StatusCode(StatusCodes.Status201Created, result.Value) : ToActionResult(result);
    }

    [HttpDelete("{clientId:guid}/contacts/{contactId:guid}")]
    [RequirePermission(PermissionCodes.ClientsUpdate)]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    public async Task<IActionResult> DeleteContact(
        Guid clientId,
        Guid contactId,
        CancellationToken cancellationToken) =>
        ToActionResult(await clientService.DeleteContactAsync(clientId, contactId, cancellationToken));

    [HttpPost("{clientId:guid}/notes")]
    [RequirePermission(PermissionCodes.ClientsUpdate)]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    public async Task<IActionResult> AddNote(
        Guid clientId,
        [FromBody] AddClientNoteRequest request,
        [FromServices] IValidator<AddClientNoteRequest> validator,
        CancellationToken cancellationToken)
    {
        await ValidateAsync(validator, request, cancellationToken);
        return ToActionResult(await clientService.AddNoteAsync(clientId, request, cancellationToken));
    }

    [HttpDelete("{clientId:guid}")]
    [RequirePermission(PermissionCodes.ClientsDelete)]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    public async Task<IActionResult> Delete(Guid clientId, CancellationToken cancellationToken) =>
        ToActionResult(await clientService.DeleteAsync(clientId, cancellationToken));
}
