# Safety-only UI changes
- Sign out uses custom dialog on all Safety role pages, existing logout endpoint unchanged.
- Notification panel shows All, Unread, Read; mark read preserves item in All/Read.
- Read flags remain browser-local per user via existing localStorage; not synchronized across devices.
- Feed is limited to the existing fetched safety records and project alerts (up to 70); this is not permanent notification history.
- No database schema changes or modifications to other modules.
- Do not run database imports/migrations for these UI changes.
