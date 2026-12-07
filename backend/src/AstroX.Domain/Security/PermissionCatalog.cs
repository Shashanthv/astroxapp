namespace AstroX.Domain.Security;

public static class RoleNames
{
    public const string Admin = "Admin";
    public const string Employee = "Employee";
}

public static class PermissionCodes
{
    // Dashboard
    public const string DashboardViewAdmin = "dashboard.view.admin";
    public const string DashboardViewPersonal = "dashboard.view.personal";

    // Employees & RBAC
    public const string EmployeesView = "employees.view";
    public const string EmployeesManage = "employees.manage";
    public const string RolesManage = "roles.manage";

    // Leads
    public const string LeadsViewAll = "leads.view.all";
    public const string LeadsViewAssigned = "leads.view.assigned";
    public const string LeadsCreate = "leads.create";
    public const string LeadsUpdateAll = "leads.update.all";
    public const string LeadsUpdateAssigned = "leads.update.assigned";
    public const string LeadsDelete = "leads.delete";
    public const string LeadsAssign = "leads.assign";
    public const string LeadsConvert = "leads.convert";

    // Clients & CRM
    public const string ClientsViewAll = "clients.view.all";
    public const string ClientsViewPermitted = "clients.view.permitted";
    public const string ClientsCreate = "clients.create";
    public const string ClientsUpdate = "clients.update";
    public const string ClientsDelete = "clients.delete";

    // Services & Pricing
    public const string ServicesView = "services.view";
    public const string ServicesManage = "services.manage";

    // Quotations
    public const string QuotationsViewAll = "quotations.view.all";
    public const string QuotationsViewAssigned = "quotations.view.assigned";
    public const string QuotationsCreate = "quotations.create";
    public const string QuotationsUpdate = "quotations.update";

    // Invoices & Payments
    public const string InvoicesViewAll = "invoices.view.all";
    public const string InvoicesViewAssigned = "invoices.view.assigned";
    public const string InvoicesCreate = "invoices.create";
    public const string InvoicesIssue = "invoices.issue";
    public const string InvoicesCancel = "invoices.cancel";
    public const string PaymentsRecord = "payments.record";

    // Meetings & Notes
    public const string MeetingsViewAll = "meetings.view.all";
    public const string MeetingsViewAssigned = "meetings.view.assigned";
    public const string MeetingsSchedule = "meetings.schedule";
    public const string MeetingNotesCreate = "meeting_notes.create";

    // Tasks
    public const string TasksViewAll = "tasks.view.all";
    public const string TasksViewAssigned = "tasks.view.assigned";
    public const string TasksAssign = "tasks.assign";
    public const string TasksUpdateStatus = "tasks.update_status";

    // Reminders
    public const string RemindersManageAll = "reminders.manage.all";
    public const string RemindersManagePersonal = "reminders.manage.personal";

    // Documents (Google Drive)
    public const string DocumentsViewCompany = "documents.view.company";
    public const string DocumentsViewPermitted = "documents.view.permitted";
    public const string DocumentsUpload = "documents.upload";
    public const string DocumentsManage = "documents.manage";

    // Reports, Settings, Logs, Notifications
    public const string ReportsViewSales = "reports.view.sales";
    public const string ReportsViewPerformance = "reports.view.performance";
    public const string SettingsManage = "settings.manage";
    public const string ActivityLogsView = "activity_logs.view";
    public const string NotificationsManage = "notifications.manage";

    public static readonly IReadOnlyList<(string Code, string Module, string Name, string Description)> All =
    [
        (DashboardViewAdmin, "Dashboard", "View Admin Dashboard", "Access executive business dashboard and company metrics"),
        (DashboardViewPersonal, "Dashboard", "View Personal Dashboard", "Access personal employee dashboard"),

        (EmployeesView, "Employees", "View Employees", "View employee directory and profiles"),
        (EmployeesManage, "Employees", "Manage Employees", "Create, edit, suspend, and deactivate employee accounts"),
        (RolesManage, "RBAC", "Manage Roles & Permissions", "Customize role and per-employee permissions"),

        (LeadsViewAll, "Leads", "View All Leads", "View every lead in the CRM pipeline"),
        (LeadsViewAssigned, "Leads", "View Assigned Leads", "View leads assigned to the employee"),
        (LeadsCreate, "Leads", "Create Leads", "Create new leads"),
        (LeadsUpdateAll, "Leads", "Update All Leads", "Edit any lead in the system"),
        (LeadsUpdateAssigned, "Leads", "Update Assigned Leads", "Edit and add follow-ups on assigned leads"),
        (LeadsDelete, "Leads", "Delete Leads", "Soft-delete leads"),
        (LeadsAssign, "Leads", "Assign & Transfer Leads", "Assign or transfer lead ownership"),
        (LeadsConvert, "Leads", "Convert Leads", "Convert qualified leads into client accounts"),

        (ClientsViewAll, "Clients", "View All Clients", "Access all company clients"),
        (ClientsViewPermitted, "Clients", "View Permitted Clients", "Access managed or permitted client records"),
        (ClientsCreate, "Clients", "Create Clients", "Create new client records"),
        (ClientsUpdate, "Clients", "Update Clients", "Update client profiles and contacts"),
        (ClientsDelete, "Clients", "Delete Clients", "Soft-delete client records"),

        (ServicesView, "Services", "View Services", "Browse active service catalogue and packages"),
        (ServicesManage, "Services", "Manage Services", "Create, edit, and deactivate services and pricing packages"),

        (QuotationsViewAll, "Quotations", "View All Quotations", "View all company quotations"),
        (QuotationsViewAssigned, "Quotations", "View Assigned Quotations", "View quotations created by or assigned to the employee"),
        (QuotationsCreate, "Quotations", "Create Quotations", "Create and save quotation drafts"),
        (QuotationsUpdate, "Quotations", "Update Quotations", "Edit and send quotations"),

        (InvoicesViewAll, "Invoices", "View All Invoices", "View all company invoices"),
        (InvoicesViewAssigned, "Invoices", "View Assigned Invoices", "View invoices for permitted clients"),
        (InvoicesCreate, "Invoices", "Create Invoices", "Create draft invoices"),
        (InvoicesIssue, "Invoices", "Issue Invoices", "Finalize and issue GST invoices"),
        (InvoicesCancel, "Invoices", "Cancel Invoices", "Cancel issued invoices with audit reason"),
        (PaymentsRecord, "Invoices", "Record Payments", "Record partial or full invoice payments"),

        (MeetingsViewAll, "Meetings", "View All Meetings", "View all company meetings"),
        (MeetingsViewAssigned, "Meetings", "View Assigned Meetings", "View meetings where employee is organizer or participant"),
        (MeetingsSchedule, "Meetings", "Schedule Meetings", "Create, reschedule, and cancel meetings"),
        (MeetingNotesCreate, "Meetings", "Create Meeting Notes", "Add and version meeting minutes and action items"),

        (TasksViewAll, "Tasks", "View All Tasks", "Monitor all employee tasks"),
        (TasksViewAssigned, "Tasks", "View Assigned Tasks", "View tasks assigned to the employee"),
        (TasksAssign, "Tasks", "Assign Tasks", "Create and assign tasks to employees"),
        (TasksUpdateStatus, "Tasks", "Update Task Status", "Update progress, comment, and request review"),

        (RemindersManageAll, "Reminders", "Manage All Reminders", "Create, edit, and assign reminders across team"),
        (RemindersManagePersonal, "Reminders", "Manage Personal Reminders", "Create, snooze, and complete personal reminders"),

        (DocumentsViewCompany, "Documents", "View Company Documents", "Access all company Google Drive folders"),
        (DocumentsViewPermitted, "Documents", "View Permitted Documents", "Access documents attached to permitted CRM records"),
        (DocumentsUpload, "Documents", "Upload Documents", "Upload files to Google Drive via backend"),
        (DocumentsManage, "Documents", "Manage Documents", "Rename, organize, and delete company documents"),

        (ReportsViewSales, "Reports", "View Sales Reports", "Access revenue, quotation, and invoice analytics"),
        (ReportsViewPerformance, "Reports", "View Employee Performance", "Access employee productivity and conversion analytics"),
        (SettingsManage, "Settings", "Manage Application Settings", "Manage company profile, GST settings, and app settings"),
        (ActivityLogsView, "Audit", "View Activity Logs", "Inspect security and financial audit trail"),
        (NotificationsManage, "Notifications", "Manage Notifications", "Broadcast admin announcements and manage notification rules")
    ];

    public static readonly IReadOnlySet<string> DefaultEmployeePermissions = new HashSet<string>
    {
        DashboardViewPersonal,
        LeadsViewAssigned,
        LeadsCreate,
        LeadsUpdateAssigned,
        LeadsConvert,
        ClientsViewPermitted,
        ClientsCreate,
        ClientsUpdate,
        ServicesView,
        QuotationsViewAssigned,
        InvoicesViewAssigned,
        MeetingsViewAssigned,
        MeetingsSchedule,
        MeetingNotesCreate,
        TasksViewAssigned,
        TasksUpdateStatus,
        RemindersManagePersonal,
        DocumentsViewPermitted,
        DocumentsUpload
    };
}
