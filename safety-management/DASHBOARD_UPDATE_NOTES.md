BUILDORA Safety dashboard update

- Project visibility shows at most five newest project IDs, in compact grid cards.
- View all projects opens a searchable, scrollable dialog without database writes.
- Recent Activity remains on the dashboard with its View All Activity link.
- No migrations, schema modifications, or edits to other teams modules.
- Existing projects are not modified.
- Browser testing with your local running database is still required.

Deployment: back up current app; replace app files from ZIP while preserving your own .env and database. Restart Node server and hard refresh browser (Ctrl+Shift+R). Ensure the running app points to the folder you replaced.
