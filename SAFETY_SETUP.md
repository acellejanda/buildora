# Buildora Safety module — setup and integration

This is a separate copy of your uploaded project with a Safety workspace at /safety. Keep your current folder as a backup. No .env, .git, node_modules, SQL data, or default passwords are included.

## Windows CMD setup
1. Extract this ZIP into a NEW folder, such as C:\laragon\www\buildora-safety-ready. Open CMD inside the extracted folder containing package.json.
2. Run `npm install`. Keep MySQL running in Laragon. Use your already imported buildora_system database; do not import it again.
3. Copy your existing private .env into this new folder, or run `copy .env.example .env` and fill in DB_HOST, DB_PORT, DB_NAME, DB_USER, DB_PASSWORD, SESSION_SECRET and PORT. Keep SESSION_SECRET private.
4. If you do not have an account with Safety Officer or System Administrator role, run `npm run safety:user`. This prompts for a NEW local account and assigns only Safety Officer. It does not overwrite existing accounts or passwords. Do not run against a shared or production database without the owner's authorization.
5. Stop your old server with Ctrl+C to free port 3000. Run `npm run xian` in the new folder.
6. Open http://localhost:3000/safety and sign in. The original / homepage remains unchanged.
7. Use the module navigation to add and edit records in modal forms. Use existing project IDs, worker IDs, or user IDs for linked fields. Check these IDs in phpMyAdmin; foreign-key checks remain enabled. No fabricated records are displayed. Empty lists are expected before records are entered.

## Features and current limits
- Responsive navy/green Safety workspace, overview counters, search, empty states, add/edit modals and status feedback.
- MySQL-backed incidents, hazards, inspections, training sessions, PPE issuances and corrective actions.
- Existing login/session system reused. Safety APIs restricted to Safety Officer and System Administrator. New writes require a session-bound request token; actor fields come from the signed-in account.
- No deletion, file uploads, training attendance, incident-worker linking, export, pagination beyond the latest 1,000 records, or project-level permission scopes in this delivery.
- Linked IDs are entered manually. Training attendance and incident-worker links need a separate workflow before claiming full Safety module completion.
- CSS is scoped to this workspace and locally served. This delivery uses plain CSS, not a compiled Tailwind pipeline; no shared Tailwind build existed in the upload. Coordinate the group's final design and Tailwind integration with the owner.
- The Safety page can load before login; database content requires authorized sign-in.
- Existing app uses an in-memory session store. Production hosting and broader authentication hardening remain separate work.
- npm run xian now uses node index.js because nodemon was absent. Restart manually after code edits.

## Files to integrate on feature/safety
NEW: routes/safety/index.js, models/safety/records.js, views/safety/index.xian, public/css/safety.css, public/js/safety/app.js, scripts/create-safety-user.js, SAFETY_SETUP.md.
SHARED CHANGES: routes/index.js mounts safetyRouter; models/db.js reads database settings from .env; package.json changes xian and adds safety:user. Coordinate these three shared-file changes with the owner before merging. Do not replace the owner's current files wholesale if they changed after this upload. Copy the new module files into your existing Git checkout and apply only the described shared edits, then review git diff. Do not copy .git or overwrite your .env.

## Validation
JavaScript syntax checked locally. SQL table/column and enum mappings generated from your supplied buildora_system.sql. Runtime checks could not run because dependencies were unavailable in the offline cache. Actual MySQL login, account creation, CRUD persistence and existing account permissions must be tested on your Laragon installation; no live MySQL database was available in the build environment.

Check locally: sign in; create one record in each category using valid linked IDs; refresh to confirm persistence; edit status; search; sign out and confirm API access requires authentication. Keep test data separate from real personnel records.
