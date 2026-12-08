using AstroX.Domain.Entities.Operations;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace AstroX.Infrastructure.Persistence.Configurations;

public sealed class InfluencerConfiguration : IEntityTypeConfiguration<Influencer>
{
    public void Configure(EntityTypeBuilder<Influencer> builder)
    {
        builder.ToTable("influencers");
        builder.HasKey(x => x.Id);
        builder.Property(x => x.Name).HasMaxLength(160).IsRequired();
        builder.Property(x => x.Handle).HasMaxLength(120).IsRequired();
        builder.Property(x => x.Platform).HasMaxLength(40).IsRequired();
        builder.Property(x => x.Niche).HasMaxLength(120);
        builder.Property(x => x.EngagementRate).HasPrecision(5, 2);
        builder.Property(x => x.PhoneNumber).HasMaxLength(32);
        builder.Property(x => x.Email).HasMaxLength(160);
        builder.Property(x => x.City).HasMaxLength(80);
        builder.Property(x => x.RatePerDeliverable).HasPrecision(14, 2);
        builder.Property(x => x.Status).HasMaxLength(32).IsRequired();
        builder.Property(x => x.Notes).HasMaxLength(2000);

        builder.HasMany(x => x.Tasks)
            .WithOne(t => t.Influencer)
            .HasForeignKey(t => t.InfluencerId)
            .OnDelete(DeleteBehavior.Cascade);
    }
}

public sealed class InfluencerTaskConfiguration : IEntityTypeConfiguration<InfluencerTask>
{
    public void Configure(EntityTypeBuilder<InfluencerTask> builder)
    {
        builder.ToTable("influencer_tasks");
        builder.HasKey(x => x.Id);
        builder.Property(x => x.Title).HasMaxLength(200).IsRequired();
        builder.Property(x => x.DeliverableType).HasMaxLength(40).IsRequired();
        builder.Property(x => x.Description).HasMaxLength(2000);
        builder.Property(x => x.Fee).HasPrecision(14, 2);
        builder.Property(x => x.Status).HasMaxLength(32).IsRequired();
        builder.Property(x => x.ContentUrl).HasMaxLength(500);
    }
}
