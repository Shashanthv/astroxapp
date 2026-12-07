using AstroX.Application.Reports.Contracts;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace AstroX.Api.Controllers;

[Route("api/v1/reports")]
[Authorize]
public sealed class ReportsController(IReportService reportService) : ApiControllerBase
{
    [HttpGet("{reportType}")]
    [ProducesResponseType(typeof(ReportResponseDto), StatusCodes.Status200OK)]
    public async Task<IActionResult> GetReport(
        BusinessReportType reportType,
        [FromQuery] DateOnly? fromDate = null,
        [FromQuery] DateOnly? toDate = null,
        [FromQuery] Guid? employeeId = null,
        CancellationToken cancellationToken = default) =>
        ToActionResult(await reportService.GetReportAsync(
            reportType,
            new ReportFilterQuery(fromDate, toDate, employeeId),
            cancellationToken));

    [HttpGet("{reportType}/export")]
    public async Task<IActionResult> ExportReport(
        BusinessReportType reportType,
        [FromQuery] string format = "pdf",
        [FromQuery] DateOnly? fromDate = null,
        [FromQuery] DateOnly? toDate = null,
        [FromQuery] Guid? employeeId = null,
        CancellationToken cancellationToken = default)
    {
        var result = await reportService.ExportReportAsync(
            reportType,
            format,
            new ReportFilterQuery(fromDate, toDate, employeeId),
            cancellationToken);

        if (!result.IsSuccess)
            return ToActionResult(result);

        var file = result.Value!;
        return File(file.Bytes, file.ContentType, file.FileName);
    }
}
