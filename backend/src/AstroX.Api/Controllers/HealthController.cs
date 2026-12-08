using AstroX.Infrastructure.Persistence;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using StackExchange.Redis;

namespace AstroX.Api.Controllers;

[Route("api/v1/health")]
[AllowAnonymous]
public sealed class HealthController(
    AstroXDbContext db,
    IConnectionMultiplexer redis) : ApiControllerBase
{
    [HttpGet]
    [HttpHead]
    public async Task<IActionResult> Check(CancellationToken cancellationToken)
    {
        var pgHealthy = await db.Database.CanConnectAsync(cancellationToken);
        var redisHealthy = false;
        try
        {
            if (redis.IsConnected)
            {
                await redis.GetDatabase().PingAsync();
                redisHealthy = true;
            }
        }
        catch
        {
            redisHealthy = false;
        }

        var statusCode = pgHealthy ? StatusCodes.Status200OK : StatusCodes.Status503ServiceUnavailable;
        return StatusCode(statusCode, new
        {
            status = pgHealthy && redisHealthy ? "Healthy" : pgHealthy ? "Degraded" : "Unhealthy",
            postgresql = pgHealthy ? "Up" : "Down",
            redis = redisHealthy ? "Up" : "Down",
            timestampUtc = DateTime.UtcNow
        });
    }
}
