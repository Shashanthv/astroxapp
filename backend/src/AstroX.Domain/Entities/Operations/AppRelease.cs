using AstroX.Domain.Common;

namespace AstroX.Domain.Entities.Operations;

public sealed class AppRelease : BaseEntity
{
    public int VersionCode { get; set; }
    public string VersionName { get; set; } = "1.0.0";
    public int MinSupportedVersionCode { get; set; } = 1;
    public string ApkDownloadUrl { get; set; } = string.Empty;
    public string? ReleaseNotes { get; set; }
    public bool ForceUpdate { get; set; } = true;
    public bool IsActive { get; set; } = true;
}
