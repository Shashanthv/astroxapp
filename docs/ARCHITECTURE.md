# AstroX Business Suite — Architecture Documentation

## 1. Solution Structure (Clean Architecture + DDD)

```
astrox_app/
├── backend/
│   ├── AstroX.BusinessSuite.sln
│   ├── src/
│   │   ├── AstroX.Domain/            # Pure domain entities, aggregates, enums, domain exceptions, RBAC permission catalog
│   │   ├── AstroX.Application/       # Use-case services, DTO contracts, FluentValidation validators, abstractions
│   │   ├── AstroX.Infrastructure/    # PostgreSQL EF Core DbContext & migrations, Redis caching, BCrypt, JWT, Google OAuth & Drive, QuestPDF, ClosedXML, Background Jobs
│   │   └── AstroX.Api/               # ASP.NET Core Web API (.NET 9), controllers, permission policy provider, rate limiting, Swagger
│   └── tests/
│       ├── AstroX.Domain.Tests/
│       ├── AstroX.Application.Tests/
│       └── AstroX.Api.IntegrationTests/
└── mobile/
    ├── app/                          # Expo Router screens (Auth, Tabs, Leads, Clients, Services, Quotations, Invoices, Meetings, Reminders, Tasks, Notifications, Documents, Reports, Settings, Employees)
    └── src/                          # Central ThemeProvider, Reanimated & Skia UI components, Axios + Refresh Token interceptor, TanStack Query, Zustand, SecureStore, Notifications
```

## 2. Database Architecture (PostgreSQL)

All tables use `uuid` primary keys, UTC timestamps (`CreatedAt`, `UpdatedAt`), actor audit columns (`CreatedBy`, `UpdatedBy`), and soft-delete filters (`DeletedAt`) where appropriate:

- **Identity & RBAC**: `users`, `employees`, `roles`, `permissions`, `user_roles`, `role_permissions`, `user_permissions`, `refresh_tokens`, `password_reset_tokens`
- **CRM & Leads**: `lead_sources`, `leads`, `lead_interested_services`, `lead_activities`, `clients`, `client_contacts`, `client_services`
- **Commercial & Finance**: `services`, `service_packages`, `quotations`, `quotation_items`, `invoices`, `invoice_items`, `payments`
- **Operations & Governance**: `projects`, `meetings`, `meeting_participants`, `meeting_notes`, `tasks`, `task_comments`, `reminders`, `notifications`, `user_notification_preferences`, `documents`, `activity_logs`, `company_settings`, `tax_settings`

## 3. Background Services & Automation

- `OverdueInvoiceScannerJob`: Periodically scans issued/partially paid invoices past `DueDate`, marks them `Overdue`, notifies assigned account managers & admins, and records audit entries.
- `ReminderDispatchJob`: Dispatches due reminders across `Pending` / `Snoozed` items into user notifications and records dispatch state.

## 4. Google Drive Integration

- All Google Drive API calls execute exclusively inside `AstroX.Infrastructure.Storage.GoogleDriveClient` (`Google.Apis.Drive.v3`).
- Supports both Service Account JSON credentials and company OAuth Refresh Token credentials targeting Shared Drives or a configured `RootFolderId`.
- Mobile clients never receive Google Drive OAuth access tokens, refresh tokens, or client secrets; uploads, previews, downloads, renames, and deletions stream through authorized ASP.NET Core endpoints after RBAC & entity ownership validation.

## 5. Security & Authorization Design

- **Passwords**: BCrypt (work factor 12) + account lockout after 5 consecutive failed attempts.
- **JWT Access Tokens**: Short-lived (15 min) HS256 JWT containing `sub`, `jti`, `security_stamp`, `employee_id`, roles, and permission claims.
- **Immediate Revocation**:
  - `JwtBearerEvents.OnTokenValidated` checks Redis for revoked `jti` (on logout) and validates `security_stamp` + account status (on suspension/deactivation/password reset).
- **Refresh Token Rotation**:
  - Opaque 64-byte random tokens stored exclusively as SHA-256 hashes in `refresh_tokens`.
  - Replay detection revokes the entire `TokenFamilyId` and records an audit event.
- **RBAC Enforcement**:
  - `[RequirePermission("...")]` resolves dynamic `PermissionPolicyProvider` + `PermissionAuthorizationHandler` against Redis-cached effective permissions (supporting role permissions + per-employee grants/revokes).
- **HTTP Hardening**:
  - Strict sliding/fixed IP rate limiting, HSTS in production, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer`, `X-Permitted-Cross-Domain-Policies: none`, and `Cache-Control: no-store` on authentication routes.
