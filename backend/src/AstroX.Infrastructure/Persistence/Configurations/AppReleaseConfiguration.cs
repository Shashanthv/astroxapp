using AstroX.Domain.Entities.Operations;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace AstroX.Infrastructure.Persistence.Configurations;

public sealed class AppReleaseConfiguration : IEntityTypeConfiguration<AppRelease>
{
    public void Configure(EntityTypeBuilder<AppRelease> builder)
    {
        builder.ToTable("app_releases");
        builder.HasKey(x => x.Id);
        builder.Property(x => x.VersionName).HasMaxLength(32).IsRequired();
        builder.Property(x => x.ApkDownloadUrl).HasMaxLength(1000).IsRequired();
        builder.Property(x => x.ReleaseNotes).HasMaxLength(2000);
    }
}
