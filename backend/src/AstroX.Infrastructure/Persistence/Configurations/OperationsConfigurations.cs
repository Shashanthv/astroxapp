using AstroX.Domain.Entities.Operations;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace AstroX.Infrastructure.Persistence.Configurations;

public sealed class ProjectConfiguration : IEntityTypeConfiguration<Project>
{
    public void Configure(EntityTypeBuilder<Project> builder)
    {
        builder.ToTable("projects");
        builder.HasKey(x => x.Id);
        builder.Property(x => x.ProjectCode).HasMaxLength(32).IsRequired();
        builder.Property(x => x.Name).HasMaxLength(200).IsRequired();
        builder.HasIndex(x => x.ProjectCode).IsUnique();

        builder.HasOne(x => x.Client).WithMany().HasForeignKey(x => x.ClientId).OnDelete(DeleteBehavior.SetNull);
        builder.HasOne(x => x.Lead).WithMany().HasForeignKey(x => x.LeadId).OnDelete(DeleteBehavior.SetNull);
        builder.HasOne(x => x.OwnerEmployee).WithMany().HasForeignKey(x => x.OwnerEmployeeId).OnDelete(DeleteBehavior.SetNull);
        builder.HasQueryFilter(x => x.DeletedAt == null);
    }
}

public sealed class MeetingConfiguration : IEntityTypeConfiguration<Meeting>
{
    public void Configure(EntityTypeBuilder<Meeting> builder)
    {
        builder.ToTable("meetings");
        builder.HasKey(x => x.Id);
        builder.Property(x => x.Title).HasMaxLength(200).IsRequired();
        builder.Property(x => x.Location).HasMaxLength(300);
        builder.Property(x => x.GoogleMeetLink).HasMaxLength(512);
        builder.Property(x => x.GoogleCalendarEventId).HasMaxLength(256);

        builder.HasIndex(x => new { x.MeetingDate, x.AssignedEmployeeId });
        builder.HasOne(x => x.Client).WithMany().HasForeignKey(x => x.ClientId).OnDelete(DeleteBehavior.SetNull);
        builder.HasOne(x => x.Lead).WithMany().HasForeignKey(x => x.LeadId).OnDelete(DeleteBehavior.SetNull);
        builder.HasOne(x => x.Project).WithMany().HasForeignKey(x => x.ProjectId).OnDelete(DeleteBehavior.SetNull);
        builder.HasOne(x => x.AssignedEmployee).WithMany().HasForeignKey(x => x.AssignedEmployeeId).OnDelete(DeleteBehavior.Restrict);
        builder.HasQueryFilter(x => x.DeletedAt == null);
    }
}

public sealed class MeetingParticipantConfiguration : IEntityTypeConfiguration<MeetingParticipant>
{
    public void Configure(EntityTypeBuilder<MeetingParticipant> builder)
    {
        builder.ToTable("meeting_participants");
        builder.HasKey(x => x.Id);
        builder.Property(x => x.ExternalName).HasMaxLength(150);
        builder.Property(x => x.ExternalEmail).HasMaxLength(256);
        builder.HasIndex(x => x.MeetingId);

        builder.HasOne(x => x.Meeting).WithMany(m => m.Participants).HasForeignKey(x => x.MeetingId).OnDelete(DeleteBehavior.Cascade);
        builder.HasOne(x => x.Employee).WithMany().HasForeignKey(x => x.EmployeeId).OnDelete(DeleteBehavior.SetNull);
    }
}

public sealed class MeetingNoteConfiguration : IEntityTypeConfiguration<MeetingNote>
{
    public void Configure(EntityTypeBuilder<MeetingNote> builder)
    {
        builder.ToTable("meeting_notes");
        builder.HasKey(x => x.Id);
        builder.HasIndex(x => new { x.MeetingId, x.VersionNumber }).IsUnique();

        builder.HasOne(x => x.Meeting).WithMany(m => m.Notes).HasForeignKey(x => x.MeetingId).OnDelete(DeleteBehavior.Cascade);
        builder.HasOne(x => x.ResponsibleEmployee).WithMany().HasForeignKey(x => x.ResponsibleEmployeeId).OnDelete(DeleteBehavior.SetNull);
    }
}

public sealed class TaskItemConfiguration : IEntityTypeConfiguration<TaskItem>
{
    public void Configure(EntityTypeBuilder<TaskItem> builder)
    {
        builder.ToTable("tasks");
        builder.HasKey(x => x.Id);
        builder.Property(x => x.Title).HasMaxLength(200).IsRequired();
        builder.HasIndex(x => new { x.AssignedEmployeeId, x.Status, x.DueDate });

        builder.HasOne(x => x.AssignedEmployee).WithMany().HasForeignKey(x => x.AssignedEmployeeId).OnDelete(DeleteBehavior.Restrict);
        builder.HasOne(x => x.CreatedByEmployee).WithMany().HasForeignKey(x => x.CreatedByEmployeeId).OnDelete(DeleteBehavior.Restrict);
        builder.HasOne(x => x.RelatedClient).WithMany().HasForeignKey(x => x.RelatedClientId).OnDelete(DeleteBehavior.SetNull);
        builder.HasOne(x => x.RelatedLead).WithMany().HasForeignKey(x => x.RelatedLeadId).OnDelete(DeleteBehavior.SetNull);
        builder.HasOne(x => x.RelatedProject).WithMany().HasForeignKey(x => x.RelatedProjectId).OnDelete(DeleteBehavior.SetNull);
        builder.HasOne(x => x.SourceMeetingNote).WithMany().HasForeignKey(x => x.SourceMeetingNoteId).OnDelete(DeleteBehavior.SetNull);
        builder.HasQueryFilter(x => x.DeletedAt == null);
    }
}

public sealed class TaskCommentConfiguration : IEntityTypeConfiguration<TaskComment>
{
    public void Configure(EntityTypeBuilder<TaskComment> builder)
    {
        builder.ToTable("task_comments");
        builder.HasKey(x => x.Id);
        builder.HasIndex(x => x.TaskId);

        builder.HasOne(x => x.Task).WithMany(t => t.Comments).HasForeignKey(x => x.TaskId).OnDelete(DeleteBehavior.Cascade);
        builder.HasOne(x => x.AuthorEmployee).WithMany().HasForeignKey(x => x.AuthorEmployeeId).OnDelete(DeleteBehavior.Restrict);
        builder.HasQueryFilter(x => x.DeletedAt == null);
    }
}

public sealed class ReminderConfiguration : IEntityTypeConfiguration<Reminder>
{
    public void Configure(EntityTypeBuilder<Reminder> builder)
    {
        builder.ToTable("reminders");
        builder.HasKey(x => x.Id);
        builder.Property(x => x.Title).HasMaxLength(200).IsRequired();
        builder.Property(x => x.RelatedEntityType).HasMaxLength(64);
        builder.HasIndex(x => new { x.Status, x.IsDispatched, x.RemindAt });
        builder.HasIndex(x => new { x.AssignedEmployeeId, x.RemindAt });

        builder.HasOne(x => x.AssignedEmployee).WithMany().HasForeignKey(x => x.AssignedEmployeeId).OnDelete(DeleteBehavior.Cascade);
        builder.HasQueryFilter(x => x.DeletedAt == null);
    }
}

public sealed class NotificationConfiguration : IEntityTypeConfiguration<Notification>
{
    public void Configure(EntityTypeBuilder<Notification> builder)
    {
        builder.ToTable("notifications");
        builder.HasKey(x => x.Id);
        builder.Property(x => x.Title).HasMaxLength(200).IsRequired();
        builder.Property(x => x.Message).HasMaxLength(1000).IsRequired();
        builder.Property(x => x.RelatedEntityType).HasMaxLength(64);
        builder.HasIndex(x => new { x.RecipientUserId, x.IsRead, x.CreatedAt });

        builder.HasOne(x => x.RecipientUser).WithMany().HasForeignKey(x => x.RecipientUserId).OnDelete(DeleteBehavior.Cascade);
    }
}

public sealed class DocumentConfiguration : IEntityTypeConfiguration<Document>
{
    public void Configure(EntityTypeBuilder<Document> builder)
    {
        builder.ToTable("documents");
        builder.HasKey(x => x.Id);
        builder.Property(x => x.FileName).HasMaxLength(255).IsRequired();
        builder.Property(x => x.OriginalFileName).HasMaxLength(255).IsRequired();
        builder.Property(x => x.MimeType).HasMaxLength(150).IsRequired();
        builder.Property(x => x.GoogleDriveFileId).HasMaxLength(256).IsRequired();
        builder.Property(x => x.GoogleDriveFolderId).HasMaxLength(256);
        builder.Property(x => x.GoogleDriveWebViewLink).HasMaxLength(1024);
        builder.Property(x => x.EntityType).HasMaxLength(64);

        builder.HasIndex(x => x.GoogleDriveFileId).IsUnique();
        builder.HasIndex(x => new { x.EntityType, x.EntityId });
        builder.HasIndex(x => x.FolderCategory);

        builder.HasOne(x => x.UploadedByEmployee).WithMany().HasForeignKey(x => x.UploadedByEmployeeId).OnDelete(DeleteBehavior.Restrict);
        builder.HasQueryFilter(x => x.DeletedAt == null);
    }
}

public sealed class ActivityLogConfiguration : IEntityTypeConfiguration<ActivityLog>
{
    public void Configure(EntityTypeBuilder<ActivityLog> builder)
    {
        builder.ToTable("activity_logs");
        builder.HasKey(x => x.Id);
        builder.Property(x => x.Action).HasMaxLength(128).IsRequired();
        builder.Property(x => x.EntityType).HasMaxLength(64).IsRequired();
        builder.Property(x => x.Summary).HasMaxLength(1000).IsRequired();
        builder.Property(x => x.MetadataJson).HasColumnType("jsonb");
        builder.Property(x => x.IpAddress).HasMaxLength(64);
        builder.Property(x => x.UserAgent).HasMaxLength(512);

        builder.HasIndex(x => x.OccurredAt);
        builder.HasIndex(x => new { x.EntityType, x.EntityId });
        builder.HasIndex(x => x.UserId);

        builder.HasOne(x => x.User).WithMany().HasForeignKey(x => x.UserId).OnDelete(DeleteBehavior.SetNull);
        builder.HasOne(x => x.Employee).WithMany().HasForeignKey(x => x.EmployeeId).OnDelete(DeleteBehavior.SetNull);
    }
}

public sealed class CompanySettingConfiguration : IEntityTypeConfiguration<CompanySetting>
{
    public void Configure(EntityTypeBuilder<CompanySetting> builder)
    {
        builder.ToTable("company_settings");
        builder.HasKey(x => x.Id);
        builder.Property(x => x.CompanyName).HasMaxLength(200).IsRequired();
        builder.Property(x => x.LegalName).HasMaxLength(200).IsRequired();
        builder.Property(x => x.GstNumber).HasMaxLength(32);
        builder.Property(x => x.PanNumber).HasMaxLength(32);
        builder.Property(x => x.StateCode).HasMaxLength(16);
        builder.Property(x => x.QuotationPrefix).HasMaxLength(24).IsRequired();
        builder.Property(x => x.InvoicePrefix).HasMaxLength(24).IsRequired();
        builder.Property(x => x.BrandPrimaryColor).HasMaxLength(16).IsRequired();
        builder.Property(x => x.BrandAccentColor).HasMaxLength(16).IsRequired();
    }
}

public sealed class TaxSettingConfiguration : IEntityTypeConfiguration<TaxSetting>
{
    public void Configure(EntityTypeBuilder<TaxSetting> builder)
    {
        builder.ToTable("tax_settings");
        builder.HasKey(x => x.Id);
        builder.Property(x => x.TaxName).HasMaxLength(100).IsRequired();
        builder.Property(x => x.RatePercentage).HasPrecision(5, 2);
        builder.Property(x => x.CgstPercentage).HasPrecision(5, 2);
        builder.Property(x => x.SgstPercentage).HasPrecision(5, 2);
        builder.Property(x => x.IgstPercentage).HasPrecision(5, 2);
        builder.Property(x => x.HsnSacCode).HasMaxLength(32);
    }
}

public sealed class NotificationPreferenceConfiguration : IEntityTypeConfiguration<NotificationPreference>
{
    public void Configure(EntityTypeBuilder<NotificationPreference> builder)
    {
        builder.ToTable("user_notification_preferences");
        builder.HasKey(x => x.Id);
        builder.HasIndex(x => x.UserId).IsUnique();
        builder.HasOne(x => x.User).WithMany().HasForeignKey(x => x.UserId).OnDelete(DeleteBehavior.Cascade);
    }
}
