# AstroX Business Suite — Phase 1 API Reference

Base URL: `/api/v1`  
OpenAPI / Swagger UI (non-production): `/swagger`

## Health

| Method | Endpoint | Auth | Description |
| --- | --- | --- | --- |
| `GET` | `/api/v1/health` | Public | Live PostgreSQL and Redis connectivity check |

## Authentication (`/api/v1/auth`)

| Method | Endpoint | Auth | Rate Limit | Description |
| --- | --- | --- | --- | --- |
| `POST` | `/api/v1/auth/login` | Public | `auth-strict` | Email + password login returning JWT + refresh token |
| `POST` | `/api/v1/auth/google` | Public | `auth-strict` | Google ID token sign-in for pre-provisioned active employees |
| `POST` | `/api/v1/auth/refresh` | Public | Global | Rotates refresh token with token-family reuse detection |
| `POST` | `/api/v1/auth/logout` | Bearer | Global | Revokes refresh token(s) and blacklists current JWT `jti` in Redis |
| `POST` | `/api/v1/auth/forgot-password` | Public | `auth-strict` | Issues single-use password reset token (always returns 204) |
| `POST` | `/api/v1/auth/reset-password` | Public | `auth-strict` | Validates reset token, updates password hash, revokes all sessions |
| `POST` | `/api/v1/auth/change-password` | Bearer | Global | Changes password for authenticated user and rotates security stamp |
| `GET` | `/api/v1/auth/me` | Bearer | Global | Returns current user profile, employee details, roles, and effective permissions |
| `GET` | `/api/v1/auth/sessions` | Bearer | Global | Lists active refresh-token sessions for the current user |
| `DELETE` | `/api/v1/auth/sessions/{sessionId}` | Bearer | Global | Revokes a specific active session |

## RBAC Management (`/api/v1/rbac`)

All endpoints require Bearer JWT + `roles.manage` permission.

| Method | Endpoint | Description |
| --- | --- | --- |
| `GET` | `/api/v1/rbac/permissions` | Lists the full canonical permission catalog grouped by module |
| `GET` | `/api/v1/rbac/roles` | Lists roles (`Admin`, `Employee`) and assigned permission codes |
| `PUT` | `/api/v1/rbac/roles/{roleId}/permissions` | Replaces permission assignments for non-locked roles and invalidates caches |
| `GET` | `/api/v1/rbac/users/{userId}/permissions` | Returns role permissions, per-user overrides, and computed effective permissions |
| `PUT` | `/api/v1/rbac/users/{userId}/permissions` | Replaces per-user grant/revoke permission overrides and invalidates Redis cache |

## Live Business Dashboard (`/api/v1/dashboard`)

| Method | Endpoint | Auth | Description |
| --- | --- | --- | --- |
| `GET` | `/api/v1/dashboard/summary` | Bearer (`dashboard.view.admin` or `dashboard.view.personal`) | Returns live PostgreSQL KPIs, upcoming meetings, today's tasks, employee performance (Admin scope only), and 6-month analytics charts filtered by `preset` (`Today`, `ThisWeek`, `ThisMonth`, `LastMonth`, `Custom`) and optional `fromDate`/`toDate` |

## Employee Management (`/api/v1/employees`)

| Method | Endpoint | Auth | Description |
| --- | --- | --- | --- |
| `GET` | `/api/v1/employees` | Bearer (`employees.view`) | Paginated employee directory with search, status, and department filters |
| `GET` | `/api/v1/employees/{employeeId}` | Bearer (`employees.view`) | Employee profile and role/effective permissions (confidential fields restricted to admin/self) |
| `POST` | `/api/v1/employees` | Bearer (`employees.manage`) | Provisions a new employee user, role, profile, and sequential `AX-EMP-XXXX` code |
| `PUT` | `/api/v1/employees/{employeeId}` | Bearer (`employees.manage`) | Updates employee details, reporting manager, role, and status |
| `PATCH` | `/api/v1/employees/{employeeId}/status` | Bearer (`employees.manage`) | Activates, suspends, or deactivates an employee and immediately revokes active sessions |
| `POST` | `/api/v1/employees/{employeeId}/reset-access` | Bearer (`employees.manage`) | Resets temporary password, rotates security stamp, and optionally revokes sessions |
| `GET` | `/api/v1/employees/{employeeId}/activity` | Bearer (Admin/Performance Manager or Self) | Employee activity dashboard: assigned leads, clients, tasks, meetings, and audit logs (with `activity_logs.view`) |

## Lead Management (`/api/v1/leads`)

| Method | Endpoint | Auth | Description |
| --- | --- | --- | --- |
| `GET` | `/api/v1/leads/sources` | Bearer | Lists active lead acquisition sources |
| `GET` | `/api/v1/leads/check-duplicates` | Bearer (`leads.create`) | Checks existing leads for matching phone, WhatsApp, email, or business name |
| `GET` | `/api/v1/leads` | Bearer (`leads.view.all` or `leads.view.assigned`) | Search, filter, sort, and paginate leads |
| `GET` | `/api/v1/leads/{leadId}` | Bearer (Scoped) | Lead details, interested services, and activity history |
| `POST` | `/api/v1/leads` | Bearer (`leads.create`) | Creates a lead with duplicate detection and assignment notifications |
| `PUT` | `/api/v1/leads/{leadId}` | Bearer (Scoped) | Updates lead profile and logs status transitions |
| `PATCH` | `/api/v1/leads/{leadId}/status` | Bearer (Scoped) | Updates Kanban pipeline stage and records activity |
| `POST` | `/api/v1/leads/{leadId}/transfer` | Bearer (`leads.assign`) | Transfers lead ownership to another employee |
| `POST` | `/api/v1/leads/{leadId}/follow-up` | Bearer (Scoped) | Adds follow-up note and updates next follow-up date |
| `POST` | `/api/v1/leads/{leadId}/convert` | Bearer (`leads.convert`) | Converts lead into a Client + primary ClientContact in one transaction |
| `DELETE` | `/api/v1/leads/{leadId}` | Bearer (`leads.delete`) | Soft-deletes a lead |

## Client Management / CRM (`/api/v1/clients`)

| Method | Endpoint | Auth | Description |
| --- | --- | --- | --- |
| `GET` | `/api/v1/clients` | Bearer (`clients.view.all` or `clients.view.permitted`) | Search, filter, and paginate client records |
| `GET` | `/api/v1/clients/{clientId}` | Bearer (Scoped) | Full client profile, contacts, purchased services, quotations, invoices, payments, and meetings |
| `GET` | `/api/v1/clients/{clientId}/timeline` | Bearer (Scoped) | Chronological client timeline across lead history, notes, meetings, quotes, invoices, payments, and documents |
| `POST` | `/api/v1/clients` | Bearer (`clients.create`) | Creates a client and primary contact |
| `PUT` | `/api/v1/clients/{clientId}` | Bearer (`clients.update`) | Updates client profile |
| `POST` | `/api/v1/clients/{clientId}/contacts` | Bearer (`clients.update`) | Adds a client contact |
| `DELETE` | `/api/v1/clients/{clientId}/contacts/{contactId}` | Bearer (`clients.update`) | Soft-deletes a client contact |
| `POST` | `/api/v1/clients/{clientId}/notes` | Bearer (`clients.update`) | Adds an internal CRM note to the client timeline |
| `DELETE` | `/api/v1/clients/{clientId}` | Bearer (`clients.delete`) | Soft-deletes a client |

## Dynamic Service Catalogue (`/api/v1/services`)

| Method | Endpoint | Auth | Description |
| --- | --- | --- | --- |
| `GET` | `/api/v1/services` | Bearer (`services.view`) | Lists services and pricing packages with search, category, and active filters |
| `GET` | `/api/v1/services/{serviceId}` | Bearer (`services.view`) | Returns service details and pricing packages |
| `POST` | `/api/v1/services` | Bearer (`services.manage`) | Creates a dynamic service and multiple pricing packages |
| `PUT` | `/api/v1/services/{serviceId}` | Bearer (`services.manage`) | Updates a service and replaces its pricing packages |
| `PATCH` | `/api/v1/services/{serviceId}/status` | Bearer (`services.manage`) | Activates or deactivates a service |

## Quotation Generator (`/api/v1/quotations`)

| Method | Endpoint | Auth | Description |
| --- | --- | --- | --- |
| `GET` | `/api/v1/quotations` | Bearer (`quotations.view.all` or `quotations.view.assigned`) | Lists quotations with search, status, client, and lead filters |
| `GET` | `/api/v1/quotations/{quotationId}` | Bearer (Scoped) | Returns quotation header, recipient snapshot, totals, and line items |
| `POST` | `/api/v1/quotations` | Bearer (`quotations.create`) | Creates a draft or sent quotation with server-calculated discounts & GST |
| `PUT` | `/api/v1/quotations/{quotationId}` | Bearer (`quotations.update`) | Updates a non-accepted quotation and recalculates totals |
| `POST` | `/api/v1/quotations/{quotationId}/duplicate` | Bearer (`quotations.create`) | Duplicates a quotation into a new Draft with a new `AX-QT-YYYY-XXXX` number |
| `PATCH` | `/api/v1/quotations/{quotationId}/status` | Bearer (`quotations.update`) | Updates quotation status (`Draft`, `Sent`, `Viewed`, `Accepted`, `Rejected`, `Expired`) |
| `GET` | `/api/v1/quotations/{quotationId}/pdf` | Bearer (Scoped) | Generates and streams a branded `application/pdf` quotation document |
| `DELETE` | `/api/v1/quotations/{quotationId}` | Bearer (`quotations.update`) | Soft-deletes a Draft quotation |

## GST Invoices, Payments & Tax Settings (`/api/v1/invoices`, `/api/v1/settings`)

| Method | Endpoint | Auth | Description |
| --- | --- | --- | --- |
| `GET` | `/api/v1/invoices` | Bearer (`invoices.view.all` or `invoices.view.assigned`) | Paginated invoice list with search, status, and client filters |
| `GET` | `/api/v1/invoices/{invoiceId}` | Bearer (Scoped) | Invoice details, CGST/SGST/IGST breakdown, items, and payment history |
| `POST` | `/api/v1/invoices` | Bearer (`invoices.create`) | Creates a Draft GST invoice with server-side CGST/SGST or IGST calculation |
| `POST` | `/api/v1/invoices/from-quotation/{quotationId}` | Bearer (`invoices.create`) | Creates a Draft GST invoice pre-populated from a Quotation |
| `PUT` | `/api/v1/invoices/{invoiceId}` | Bearer (`invoices.create`) | Updates a Draft invoice only (issued invoices are immutable) |
| `POST` | `/api/v1/invoices/{invoiceId}/issue` | Bearer (`invoices.issue`) | Locks and issues an invoice and notifies the account manager |
| `POST` | `/api/v1/invoices/{invoiceId}/payments` | Bearer (`payments.record`) | Records partial or full payments and updates balance/status atomically |
| `POST` | `/api/v1/invoices/{invoiceId}/cancel` | Bearer (`invoices.cancel`) | Cancels an unpaid invoice with mandatory audit reason |
| `POST` | `/api/v1/invoices/{invoiceId}/supersede` | Bearer (`invoices.cancel`) | Cancels an unpaid invoice and creates a linked Draft replacement for corrections |
| `GET` | `/api/v1/invoices/{invoiceId}/pdf` | Bearer (Scoped) | Generates and streams a branded GST Tax Invoice PDF |
| `GET` | `/api/v1/settings/company` | Bearer | Returns company billing profile, GSTIN, state code, bank & UPI details |
| `PUT` | `/api/v1/settings/company` | Bearer (`settings.manage`) | Updates company billing, GST, prefix, and brand color settings |
| `GET` | `/api/v1/settings/tax` | Bearer | Lists active GST tax presets |

## Meeting Scheduler & Versioned Notes (`/api/v1/meetings`)

| Method | Endpoint | Auth | Description |
| --- | --- | --- | --- |
| `GET` | `/api/v1/meetings` | Bearer (`meetings.view.all` or `meetings.view.assigned`) | Lists meetings with calendar date range (`fromDate`/`toDate`), status, and type filters |
| `GET` | `/api/v1/meetings/{meetingId}` | Bearer (Scoped) | Returns meeting details, participants, and versioned meeting notes |
| `POST` | `/api/v1/meetings` | Bearer (`meetings.schedule`) | Schedules a meeting, creates an automatic reminder, and notifies participants |
| `PATCH` | `/api/v1/meetings/{meetingId}/reschedule` | Bearer (`meetings.schedule`) | Reschedules date, start/end time, and location |
| `POST` | `/api/v1/meetings/{meetingId}/cancel` | Bearer (`meetings.schedule`) | Marks a meeting cancelled |
| `POST` | `/api/v1/meetings/{meetingId}/complete` | Bearer (`meetings.schedule`) | Marks a meeting completed |
| `GET` | `/api/v1/meetings/{meetingId}/notes` | Bearer (Scoped) | Lists full version history of meeting notes |
| `POST` | `/api/v1/meetings/{meetingId}/notes` | Bearer (`meeting_notes.create`) | Appends a new versioned meeting note (`VersionNumber` increments, `IsLatest` updated) |
| `POST` | `/api/v1/meetings/{meetingId}/notes/{noteId}/convert-to-task` | Bearer (`meeting_notes.create`) | Converts meeting action items into a real Task linked to the meeting note |

## Reminders & Follow-ups (`/api/v1/reminders`)

| Method | Endpoint | Auth | Description |
| --- | --- | --- | --- |
| `GET` | `/api/v1/reminders` | Bearer (`reminders.manage.all` or `reminders.manage.personal`) | Lists active/snoozed reminders with category and status filters |
| `POST` | `/api/v1/reminders` | Bearer | Creates a persistent backend reminder with optional repeat cadence |
| `PUT` | `/api/v1/reminders/{reminderId}` | Bearer | Updates reminder title, date/time, category, or repeat rule |
| `POST` | `/api/v1/reminders/{reminderId}/complete` | Bearer | Marks reminder completed and auto-schedules next occurrence when repeating |
| `POST` | `/api/v1/reminders/{reminderId}/snooze` | Bearer | Snoozes reminder by `snoozeMinutes` |
| `DELETE` | `/api/v1/reminders/{reminderId}` | Bearer | Soft-deletes a reminder |


## Tasks (Phase 8)
| Method | Path | Auth / Permission | Notes |
| --- | --- | --- | --- |
| `GET` | `/api/v1/tasks` | `tasks.view.all` / `tasks.view.assigned` | Filter by status, priority, overdueOnly, clientId, leadId, search |
| `GET` | `/api/v1/tasks/{taskId}` | Bearer | Returns task detail & comments feed |
| `POST` | `/api/v1/tasks` | `tasks.assign` | Creates task, optional deadline reminder & assignee notification |
| `PUT` | `/api/v1/tasks/{taskId}` | `tasks.assign` | Updates task fields and/or reassigns owner |
| `PATCH` | `/api/v1/tasks/{taskId}/status` | `tasks.update_status` | Updates status (`Pending`/`InProgress`/`UnderReview`/`Completed`/`Cancelled`) |
| `POST` | `/api/v1/tasks/{taskId}/comments` | `tasks.update_status` | Adds comment or deliverable review request (`isReviewRequest`) |
| `POST` | `/api/v1/tasks/{taskId}/review` | `tasks.assign` | Approves (`Completed`) or requests changes (`InProgress`) |
| `DELETE` | `/api/v1/tasks/{taskId}` | `tasks.assign` | Soft-deletes a task |

## Notifications Center (Phase 8)
| Method | Path | Auth / Permission | Notes |
| --- | --- | --- | --- |
| `GET` | `/api/v1/notifications` | Bearer | Current user's notifications (`unreadOnly`, `type`, paged) |
| `GET` | `/api/v1/notifications/unread-count` | Bearer | Returns `{ unreadCount }` |
| `POST` | `/api/v1/notifications/{notificationId}/read` | Bearer | Marks single notification read |
| `POST` | `/api/v1/notifications/read-all` | Bearer | Marks all current user's notifications read |
| `GET` | `/api/v1/notifications/preferences` | Bearer | Returns notification channel & category preferences |
| `PUT` | `/api/v1/notifications/preferences` | Bearer | Saves user notification preferences in PostgreSQL |
| `POST` | `/api/v1/notifications/announcements` | `notifications.manage` | Broadcasts announcement to all active or targeted employees |


## Documents / Google Drive (Phase 9)
| Method | Path | Auth / Permission | Notes |
| --- | --- | --- | --- |
| `GET` | `/api/v1/documents` | `documents.view.company` / `documents.view.permitted` | Search/filter by folderCategory, entityType, entityId, search |
| `GET` | `/api/v1/documents/history` | `documents.view.company` / `documents.view.permitted` | Chronological upload history & versions |
| `GET` | `/api/v1/documents/{documentId}` | Bearer | Document metadata with RBAC check |
| `POST` | `/api/v1/documents/upload` | `documents.upload` | Multipart upload to Google Drive via backend |
| `GET` | `/api/v1/documents/{documentId}/download` | Bearer | Authorized stream download from Google Drive |
| `GET` | `/api/v1/documents/{documentId}/preview` | Bearer | Authorized inline preview stream |
| `PATCH` | `/api/v1/documents/{documentId}/rename` | `documents.manage` | Renames in Google Drive & metadata |
| `DELETE` | `/api/v1/documents/{documentId}` | `documents.manage` | Soft-deletes metadata & deletes Drive object |


## Reports & Activity Audit (Phase 10)
| Method | Path | Auth / Permission | Notes |
| --- | --- | --- | --- |
| `GET` | `/api/v1/reports/{reportType}` | `reports.view.sales` or `reports.view.performance` | All 11 business reports with `fromDate`, `toDate`, `employeeId` filters |
| `GET` | `/api/v1/reports/{reportType}/export` | `reports.view.sales` or `reports.view.performance` | Exports report as `format=pdf` (QuestPDF) or `format=xlsx` (ClosedXML) |
| `GET` | `/api/v1/settings/activity-logs` | `activity_logs.view` | Admin security and operational audit trail |
