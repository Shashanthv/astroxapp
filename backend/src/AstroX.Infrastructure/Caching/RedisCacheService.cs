using System.Text.Json;
using AstroX.Application.Common.Interfaces;
using Microsoft.Extensions.Logging;
using StackExchange.Redis;

namespace AstroX.Infrastructure.Caching;

public sealed class RedisCacheService(
    IConnectionMultiplexer? redis,
    ILogger<RedisCacheService> logger) : IRedisCacheService
{
    private static readonly JsonSerializerOptions JsonOptions = new(JsonSerializerDefaults.Web);

    private IDatabase? TryGetDb() => redis is { IsConnected: true } ? redis.GetDatabase() : null;

    public async Task<T?> GetAsync<T>(string key, CancellationToken cancellationToken = default)
    {
        var db = TryGetDb();
        if (db is null) return default;

        try
        {
            var value = await db.StringGetAsync(key);
            if (!value.HasValue) return default;
            return JsonSerializer.Deserialize<T>(value.ToString(), JsonOptions);
        }
        catch (Exception ex)
        {
            logger.LogWarning(ex, "Redis GET failed for key {Key}", key);
            return default;
        }
    }

    public async Task SetAsync<T>(string key, T value, TimeSpan ttl, CancellationToken cancellationToken = default)
    {
        var db = TryGetDb();
        if (db is null) return;

        try
        {
            var json = JsonSerializer.Serialize(value, JsonOptions);
            await db.StringSetAsync(key, json, ttl);
        }
        catch (Exception ex)
        {
            logger.LogWarning(ex, "Redis SET failed for key {Key}", key);
        }
    }

    public async Task RemoveAsync(string key, CancellationToken cancellationToken = default)
    {
        var db = TryGetDb();
        if (db is null) return;

        try
        {
            await db.KeyDeleteAsync(key);
        }
        catch (Exception ex)
        {
            logger.LogWarning(ex, "Redis DEL failed for key {Key}", key);
        }
    }

    public async Task<bool> ExistsAsync(string key, CancellationToken cancellationToken = default)
    {
        var db = TryGetDb();
        if (db is null) return false;

        try
        {
            return await db.KeyExistsAsync(key);
        }
        catch (Exception ex)
        {
            logger.LogWarning(ex, "Redis EXISTS failed for key {Key}", key);
            return false;
        }
    }

    public async Task<bool> SetStringIfNotExistsAsync(string key, string value, TimeSpan ttl, CancellationToken cancellationToken = default)
    {
        var db = TryGetDb();
        if (db is null) return false;

        try
        {
            return await db.StringSetAsync(key, value, ttl, When.NotExists);
        }
        catch (Exception ex)
        {
            logger.LogWarning(ex, "Redis SETNX failed for key {Key}", key);
            return false;
        }
    }
}
