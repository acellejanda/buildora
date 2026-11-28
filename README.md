# BUILDORA Workforce Management

Workforce application built with XianFire, Express, Sequelize, MySQL, Tailwind CSS, and `.xian` views.

## Project structure

```text
buildora-workforce/
|-- .vscode/
|   `-- settings.json
|-- bin/
|   `-- xian.js
|-- config/
|   `-- env.js
|-- controllers/
|   |-- workforce/
|   |   |-- workerController.js
|   |   |-- attendanceController.js
|   |   |-- scheduleController.js
|   |   |-- assignmentController.js
|   |   |-- skillController.js
|   |   `-- reportController.js
|   |-- authController.js
|   `-- homeController.js
|-- models/
|   |-- workforce/
|   |   |-- Worker.js
|   |   |-- Attendance.js
|   |   |-- WorkSchedule.js
|   |   |-- WorkerAssignment.js
|   |   `-- WorkerSkill.js
|   |-- db.js
|   `-- userModel.js
|-- routes/
|   |-- workforce/
|   |   `-- index.js
|   |-- auth.js
|   `-- index.js
|-- views/
|   |-- workforce/
|   |   |-- hr-manager.xian
|   |   |-- site-supervisor.xian
|   |   |-- worker.xian
|   |   `-- ui.js
|   |-- login.xian
|   `-- home.xian
|-- middleware/
|   |-- auth.js
|   `-- role.js
|-- services/
|   `-- buildoraApi.js
|-- public/
|   |-- js/
|   |   |-- hr-manager.js
|   |   |-- site-supervisor.js
|   |   `-- worker.js
|   `-- images/
|       `-- buildora-workforce-logo.png
|-- index.js
|-- migrate.js
|-- package.json
|-- package-lock.json
|-- .env
|-- .env.example
|-- .gitignore
`-- README.md
```

`node_modules/` is installed dependency output and is ignored by Git. Regression and explicit opt-in integration tests are in `tests/`.

## Start and verify

Configure `.env` using `.env.example` as a reference. Keep the real database credentials and a random session secret of at least 32 characters in `.env`.

```sh
npm install
npm run check
npm run dev
```

For a normal server process, use `npm start`. The existing `buildora_system` database is required; reorganizing these files does not require a schema migration.

`npm run check` checks JavaScript syntax, compiles the Xian views, loads the route/model graph, and authenticates to MySQL. It does not write application data.

## Code organization

- Each Workforce controller contains the relevant HR, personal Worker, and Site Supervisor handlers for its domain.
- `services/buildoraApi.js` contains shared validation, database helpers, and the Worker/Supervisor scope checks.
- `models/userModel.js` exports `User`, `Role`, and `UserRole` and defines their existing associations. These still use the existing database tables.
- `routes/workforce/index.js` registers every Workforce endpoint and role-specific router. Existing API URLs are preserved, including `/workforce/api/me/*` and `/workforce/api/supervisor/*`.
- Dashboard markup stays in `views/workforce/*.xian`. Role scripts are ES modules in `public/js`. The shared DOM helper stays in `views/workforce/ui.js` and is served at `/workforce/ui.js`.
- Images are served from `public/images`.

## Access and records

### System Administrator console

System Administrator accounts sign in through `/login` and are redirected to
`/admin`. The console provides database statistics, searchable accounts, worker
profile linking, existing role/permission definitions, and administrative activity.
It reuses `users`, `roles`, `user_roles`, `role_permissions`, `permissions`, `workers`,
and `audit_logs`; no schema migration or permission grants are applied.

To provision the **first** administrator, run this in an authorized interactive
terminal from the project folder:

```powershell
npm.cmd run admin:setup -- --authorize-initial-admin
```

Enter a name, email, and password at the prompts, then confirm authorization.
Password prompts are masked. Do not pass passwords on the command line or add
them to `.env`. Setup refuses to overwrite/promote an existing account or run
after any System Administrator exists. The existing role and required grants
must already be present. Setup and its audit entry are committed together.
There is no public setup/registration endpoint and no default Admin password.

All Admin routes require a valid session and the System Administrator role.
Operations additionally require their existing `users.manage`, `roles.manage`,
`workers.manage`, or `audit.view` grants. Writes require CSRF and the acting
administrator's password, and commit an audit entry in the same transaction.
Passwords and hashes are excluded from API responses and audit descriptions.

The console creates/assigns only HR Manager, Site Supervisor, and Worker roles.
Accounts with Administrator or unrelated shared-system roles are protected from
editing/reset here; shared role-permission definitions are read-only. Worker
links cannot be overwritten or reused, and a linked account must retain its Worker
role. These safeguards preserve access in other BUILDORA modules.

Account activation/deactivation is unavailable because `users` has no status
column. Adding one and enforcing it across all shared authentication consumers
requires separate schema/integration approval. Password resets revoke target
sessions through the existing session store's `all`/`destroy` methods; the UI
reports any unsupported/failed revocation instead of claiming success.

Verification commands:

```sh
node tests/admin-ui.mjs
node tests/admin-accounts.mjs --integration
npm run check
```

The UI test uses isolated API fixtures in desktop/mobile Edge. Integration tests
create and clean up only uniquely named temporary accounts/profiles/audit entries.
First-admin creation is verified in an intentionally rolled-back transaction, so
tests do not leave an administrator behind or change existing role-permission grants.

HR reviews attendance and maintains worker records. Workers can read only their own records through `workers.user_id`. Supervisors require current `project_supervisors` links and valid worker/project assignment dates. Missing relationships are shown in the dashboards without substituting fake data. Attendance submissions and logout retain session-bound CSRF protection.

### Stock levels and manual reservations

The HR Manager workspace includes a stock ledger with item SKU, category, unit,
on-hand quantity, and low-stock threshold. Active reservations reduce the
available quantity. HR can reserve stock for a project/work area and release an
active reservation later; concurrent reservations lock the stock item so the
available quantity cannot be overbooked. Stock cannot be edited below its
currently reserved quantity.

To enable this add-on, run `scripts/inventory-schema.sql` once against the
configured `buildora_system` database. This creates only the two inventory
tables and does not touch workforce records. The feature is available at
**Stock & reservations** in the HR Manager workspace.

### Worker login provisioning

The Workers page shows **Account Linked** for profiles with `user_id`. For unlinked
profiles, **Create Account** appears only when the signed-in HR workspace user also
holds the existing shared `users.manage` permission. HR worker-management access
alone does not grant account creation. The current shared database grants
`users.manage` to System Administrator, not HR Manager; no grants are added here.
Users without that permission see an explanation directing them to their System
Administrator. The HR workspace still requires the existing HR Manager role.

`POST /workforce/api/workers/:id/account` independently checks a valid session,
the database-backed `users.manage` permission, and CSRF. It accepts `email`,
`password`, and `password_confirmation`, assigns only the existing Worker role,
and atomically creates the user and links the existing worker. It never creates a
second profile or overwrites an account. Passwords need at least 12 characters
and at most 72 UTF-8 bytes. Public registration and Worker read-only access are
unchanged. No schema changes or permission grants are required by this feature.

Run the explicit integration test only against a database where temporary test
records are permitted:

```sh
node tests/worker-accounts.mjs --integration
```

The test uses an ephemeral local server and uniquely named temporary accounts,
worker profiles, and schedules, which it cleans up afterward. It uses existing
roles without changing role-permission grants. It checks provisioning, login,
scope isolation, duplicate/concurrent creation, CSRF, and authorization failures.

## Date and time pickers

Workforce date fields provide a calendar button and Today shortcut. Time fields
use hour/minute/AM-PM selections and a Now shortcut, all in Asia/Manila. API
payloads keep their existing date and 24-hour time formats. Night schedules may
end the next day; attendance remains same-day. HR attendance timestamps explicitly
use the Manila offset before persistence rather than the server's local timezone.

```sh
node tests/date-time.mjs --browser --controllers
node tests/date-time.mjs --integration
```

The browser check uses installed Microsoft Edge on Windows. Controller checks use
in-memory persistence doubles. The separate integration check requires database
connectivity and creates/cleans up temporary attendance, schedules, and test
accounts; it does not modify existing records or schema.

## XianFire CLI

The CLI and generator utilities are consolidated in `bin/xian.js`.

```sh
node bin/xian.js help
npm run route:list
npm run create:model -- Example
npm run create:controller -- exampleController
```

Generator commands create files only when explicitly invoked. `route:cache` reports the private Workforce routes' no-store policy instead of installing a shared response cache.

### Attendance approval and notifications

HR Manager > Attendance > Approve for payroll records HR approval of attendance. The separate payroll module can use attendance with verification_status = 'Verified', verified_by, and verified_at. Pending and rejected attendance has no HR approval. Workforce does not calculate salaries or record payments.

HR notifications list attendance awaiting review. Worker notifications show attendance review updates alongside schedules, assignments, and tasks. Notifications are an activity feed without read/unread tracking. No additional payroll table or setup command is needed.
