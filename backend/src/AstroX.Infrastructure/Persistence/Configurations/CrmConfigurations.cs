using AstroX.Domain.Entities.Crm;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace AstroX.Infrastructure.Persistence.Configurations;

public sealed class LeadSourceConfiguration : IEntityTypeConfiguration<LeadSource>
{
    public void Configure(EntityTypeBuilder<LeadSource> builder)
    {
        builder.ToTable("lead_sources");
        builder.HasKey(x => x.Id);
        builder.Property(x => x.Code).HasMaxLength(64).IsRequired();
        builder.Property(x => x.Name).HasMaxLength(100).IsRequired();
        builder.HasIndex(x => x.Code).IsUnique();
    }
}

public sealed class LeadConfiguration : IEntityTypeConfiguration<Lead>
{
    public void Configure(EntityTypeBuilder<Lead> builder)
    {
        builder.ToTable("leads");
        builder.HasKey(x => x.Id);
        builder.Property(x => x.LeadCode).HasMaxLength(32).IsRequired();
        builder.Property(x => x.BusinessName).HasMaxLength(200).IsRequired();
        builder.Property(x => x.ContactPerson).HasMaxLength(150).IsRequired();
        builder.Property(x => x.PhoneNumber).HasMaxLength(32).IsRequired();
        builder.Property(x => x.WhatsAppNumber).HasMaxLength(32);
        builder.Property(x => x.Email).HasMaxLength(256);
        builder.Property(x => x.BusinessCategory).HasMaxLength(120);
        builder.Property(x => x.Website).HasMaxLength(512);
        builder.Property(x => x.BusinessAddress).HasMaxLength(500);
        builder.Property(x => x.City).HasMaxLength(100);
        builder.Property(x => x.Currency).HasMaxLength(10).IsRequired();
        builder.Property(x => x.EstimatedBudget).HasPrecision(18, 2);

        builder.HasIndex(x => x.LeadCode).IsUnique();
        builder.HasIndex(x => x.PhoneNumber);
        builder.HasIndex(x => x.Email);
        builder.HasIndex(x => new { x.Status, x.AssignedEmployeeId });
        builder.HasIndex(x => x.NextFollowUpAt);

        builder.HasOne(x => x.LeadSource)
            .WithMany(s => s.Leads)
            .HasForeignKey(x => x.LeadSourceId)
            .OnDelete(DeleteBehavior.Restrict);

        builder.HasOne(x => x.AssignedEmployee)
            .WithMany()
            .HasForeignKey(x => x.AssignedEmployeeId)
            .OnDelete(DeleteBehavior.SetNull);

        builder.HasOne(x => x.ConvertedClient)
            .WithMany()
            .HasForeignKey(x => x.ConvertedClientId)
            .OnDelete(DeleteBehavior.SetNull);

        builder.HasQueryFilter(x => x.DeletedAt == null);
    }
}

public sealed class LeadInterestedServiceConfiguration : IEntityTypeConfiguration<LeadInterestedService>
{
    public void Configure(EntityTypeBuilder<LeadInterestedService> builder)
    {
        builder.ToTable("lead_interested_services");
        builder.HasKey(x => x.Id);
        builder.HasIndex(x => new { x.LeadId, x.ServiceId }).IsUnique();

        builder.HasOne(x => x.Lead)
            .WithMany(l => l.InterestedServices)
            .HasForeignKey(x => x.LeadId)
            .OnDelete(DeleteBehavior.Cascade);

        builder.HasOne(x => x.Service)
            .WithMany()
            .HasForeignKey(x => x.ServiceId)
            .OnDelete(DeleteBehavior.Restrict);
    }
}

public sealed class LeadActivityConfiguration : IEntityTypeConfiguration<LeadActivity>
{
    public void Configure(EntityTypeBuilder<LeadActivity> builder)
    {
        builder.ToTable("lead_activities");
        builder.HasKey(x => x.Id);
        builder.Property(x => x.Title).HasMaxLength(200).IsRequired();
        builder.HasIndex(x => new { x.LeadId, x.OccurredAt });

        builder.HasOne(x => x.Lead)
            .WithMany(l => l.Activities)
            .HasForeignKey(x => x.LeadId)
            .OnDelete(DeleteBehavior.Cascade);

        builder.HasOne(x => x.PerformedByEmployee)
            .WithMany()
            .HasForeignKey(x => x.PerformedByEmployeeId)
            .OnDelete(DeleteBehavior.SetNull);
    }
}

public sealed class ClientConfiguration : IEntityTypeConfiguration<Client>
{
    public void Configure(EntityTypeBuilder<Client> builder)
    {
        builder.ToTable("clients");
        builder.HasKey(x => x.Id);
        builder.Property(x => x.ClientCode).HasMaxLength(32).IsRequired();
        builder.Property(x => x.BusinessName).HasMaxLength(200).IsRequired();
        builder.Property(x => x.ContactPerson).HasMaxLength(150).IsRequired();
        builder.Property(x => x.MobileNumber).HasMaxLength(32).IsRequired();
        builder.Property(x => x.WhatsAppNumber).HasMaxLength(32);
        builder.Property(x => x.Email).HasMaxLength(256);
        builder.Property(x => x.Website).HasMaxLength(512);
        builder.Property(x => x.BusinessAddress).HasMaxLength(500);
        builder.Property(x => x.GstNumber).HasMaxLength(32);
        builder.Property(x => x.Industry).HasMaxLength(120);

        builder.HasIndex(x => x.ClientCode).IsUnique();
        builder.HasIndex(x => x.MobileNumber);
        builder.HasIndex(x => new { x.Status, x.AssignedAccountManagerId });

        builder.HasOne(x => x.AssignedAccountManager)
            .WithMany()
            .HasForeignKey(x => x.AssignedAccountManagerId)
            .OnDelete(DeleteBehavior.SetNull);

        builder.HasOne(x => x.OriginLead)
            .WithMany()
            .HasForeignKey(x => x.OriginLeadId)
            .OnDelete(DeleteBehavior.SetNull);

        builder.HasQueryFilter(x => x.DeletedAt == null);
    }
}

public sealed class ClientContactConfiguration : IEntityTypeConfiguration<ClientContact>
{
    public void Configure(EntityTypeBuilder<ClientContact> builder)
    {
        builder.ToTable("client_contacts");
        builder.HasKey(x => x.Id);
        builder.Property(x => x.FullName).HasMaxLength(150).IsRequired();
        builder.Property(x => x.Designation).HasMaxLength(100);
        builder.Property(x => x.Email).HasMaxLength(256);
        builder.Property(x => x.PhoneNumber).HasMaxLength(32).IsRequired();
        builder.Property(x => x.WhatsAppNumber).HasMaxLength(32);
        builder.HasIndex(x => x.ClientId);

        builder.HasOne(x => x.Client)
            .WithMany(c => c.Contacts)
            .HasForeignKey(x => x.ClientId)
            .OnDelete(DeleteBehavior.Cascade);

        builder.HasQueryFilter(x => x.DeletedAt == null);
    }
}

public sealed class ClientServiceConfiguration : IEntityTypeConfiguration<ClientService>
{
    public void Configure(EntityTypeBuilder<ClientService> builder)
    {
        builder.ToTable("client_services");
        builder.HasKey(x => x.Id);
        builder.Property(x => x.AgreedPrice).HasPrecision(18, 2);
        builder.HasIndex(x => new { x.ClientId, x.Status });

        builder.HasOne(x => x.Client)
            .WithMany(c => c.ClientServices)
            .HasForeignKey(x => x.ClientId)
            .OnDelete(DeleteBehavior.Cascade);

        builder.HasOne(x => x.Service)
            .WithMany()
            .HasForeignKey(x => x.ServiceId)
            .OnDelete(DeleteBehavior.Restrict);

        builder.HasOne(x => x.ServicePackage)
            .WithMany()
            .HasForeignKey(x => x.ServicePackageId)
            .OnDelete(DeleteBehavior.SetNull);
    }
}
