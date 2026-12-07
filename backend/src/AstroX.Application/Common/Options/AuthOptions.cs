namespace AstroX.Application.Common.Options;

public sealed class JwtOptions
{
    public const string SectionName = "Jwt";
    public string Issuer { get; set; } = "AstroX.BusinessSuite.Api";
    public string Audience { get; set; } = "AstroX.BusinessSuite.Mobile";
    public string SigningKey { get; set; } = string.Empty;
    public int AccessTokenMinutes { get; set; } = 15;
    public int RefreshTokenDays { get; set; } = 14;
}

public sealed class GoogleAuthOptions
{
    public const string SectionName = "GoogleAuth";
    public string WebClientId { get; set; } = string.Empty;
    public string AndroidClientId { get; set; } = string.Empty;
    public string ClientSecret { get; set; } = string.Empty;
}

public sealed class GoogleDriveOptions
{
    public const string SectionName = "GoogleDrive";
    public string ApplicationName { get; set; } = "AstroX Business Suite";
    public string RootFolderId { get; set; } = string.Empty;
    public string? SharedDriveId { get; set; }
    public string? RefreshToken { get; set; }
    public string? ServiceAccountJsonPath { get; set; }
}

public sealed class BootstrapAdminOptions
{
    public const string SectionName = "BootstrapAdmin";
    public bool Enabled { get; set; }
    public string Email { get; set; } = string.Empty;
    public string FullName { get; set; } = "AstroX Administrator";
    public string Password { get; set; } = string.Empty;
}
