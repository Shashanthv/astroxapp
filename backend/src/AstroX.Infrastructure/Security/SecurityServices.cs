using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;
using System.Security.Cryptography;
using System.Text;
using AstroX.Application.Common.Interfaces;
using AstroX.Application.Common.Options;
using AstroX.Domain.Entities.Identity;
using Google.Apis.Auth;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;
using Microsoft.IdentityModel.Tokens;

namespace AstroX.Infrastructure.Security;

public sealed class SystemDateTimeProvider : IDateTimeProvider
{
    public DateTime UtcNow => DateTime.UtcNow;
}

public sealed class BcryptPasswordHasher : IPasswordHasher
{
    public string Hash(string password) => BCrypt.Net.BCrypt.HashPassword(password, workFactor: 12);

    public bool Verify(string password, string passwordHash)
    {
        if (string.IsNullOrEmpty(password) || string.IsNullOrEmpty(passwordHash))
            return false;
        return BCrypt.Net.BCrypt.Verify(password, passwordHash);
    }
}

public sealed class TokenSecurityService : ITokenSecurityService
{
    public string GenerateOpaqueToken(int byteLength = 64)
    {
        var bytes = RandomNumberGenerator.GetBytes(byteLength);
        return Convert.ToBase64String(bytes)
            .Replace('+', '-')
            .Replace('/', '_')
            .TrimEnd('=');
    }

    public string HashToken(string rawToken)
    {
        var hashBytes = SHA256.HashData(Encoding.UTF8.GetBytes(rawToken));
        return Convert.ToHexStringLower(hashBytes);
    }
}

public sealed class JwtTokenService(
    IOptions<JwtOptions> jwtOptions,
    IDateTimeProvider dateTimeProvider) : IJwtTokenService
{
    private readonly JwtOptions _options = jwtOptions.Value;

    public GeneratedJwtToken GenerateAccessToken(
        User user,
        Employee? employee,
        IReadOnlyCollection<string> roles,
        IReadOnlyCollection<string> permissions)
    {
        if (string.IsNullOrWhiteSpace(_options.SigningKey) || _options.SigningKey.Length < 32)
            throw new InvalidOperationException("Jwt:SigningKey must be configured with at least 32 characters.");

        var now = dateTimeProvider.UtcNow;
        var expiresAt = now.AddMinutes(_options.AccessTokenMinutes);
        var jti = Guid.NewGuid().ToString("N");

        var claims = new List<Claim>
        {
            new(JwtRegisteredClaimNames.Sub, user.Id.ToString()),
            new(JwtRegisteredClaimNames.Email, user.Email),
            new(JwtRegisteredClaimNames.Jti, jti),
            new("security_stamp", user.SecurityStamp)
        };

        if (employee is not null)
        {
            claims.Add(new Claim("employee_id", employee.Id.ToString()));
            claims.Add(new Claim("employee_code", employee.EmployeeCode));
            claims.Add(new Claim(ClaimTypes.Name, employee.FullName));
        }

        foreach (var role in roles)
        {
            claims.Add(new Claim(ClaimTypes.Role, role));
        }

        foreach (var permission in permissions)
        {
            claims.Add(new Claim("permission", permission));
        }

        var key = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(_options.SigningKey));
        var creds = new SigningCredentials(key, SecurityAlgorithms.HmacSha256);

        var token = new JwtSecurityToken(
            issuer: _options.Issuer,
            audience: _options.Audience,
            claims: claims,
            notBefore: now,
            expires: expiresAt,
            signingCredentials: creds);

        return new GeneratedJwtToken(new JwtSecurityTokenHandler().WriteToken(token), expiresAt, jti);
    }
}

public sealed class GoogleAuthValidator(
    IOptions<GoogleAuthOptions> googleOptions,
    ILogger<GoogleAuthValidator> logger) : IGoogleAuthValidator
{
    private readonly GoogleAuthOptions _options = googleOptions.Value;

    public async Task<VerifiedGoogleUser?> ValidateIdTokenAsync(string idToken, CancellationToken cancellationToken)
    {
        var audiences = new[] { _options.WebClientId, _options.AndroidClientId }
            .Where(id => !string.IsNullOrWhiteSpace(id) && !id.StartsWith("REPLACE_WITH", StringComparison.OrdinalIgnoreCase))
            .Distinct()
            .ToArray();

        if (audiences.Length == 0)
        {
            logger.LogWarning("GoogleAuth WebClientId/AndroidClientId are not configured. Rejecting Google ID token.");
            return null;
        }

        try
        {
            var settings = new GoogleJsonWebSignature.ValidationSettings
            {
                Audience = audiences
            };

            var payload = await GoogleJsonWebSignature.ValidateAsync(idToken, settings);
            return new VerifiedGoogleUser(
                payload.Subject,
                payload.Email,
                payload.EmailVerified,
                payload.Name,
                payload.Picture);
        }
        catch (InvalidJwtException ex)
        {
            logger.LogWarning(ex, "Invalid Google ID token rejected.");
            return null;
        }
    }
}
