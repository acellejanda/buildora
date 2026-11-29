# Cross-module Recent Activity — read-only

No schema changes, migrations, triggers, or modifications to other modules. The Safety endpoint reads project creation, worker assignments, equipment allocations, material receipts, and existing Safety audit entries.

Only users authorized as Safety Officers can access the endpoint. In this standalone application Safety Officers currently have global project visibility. If per-officer project permissions are introduced, add project scoping to the query before production use.

Limitations: No persistent read/unread status or push alerts. Existing tables do not capture every edit or deletion. Complete notifications require a shared event contract agreed with module owners. Do not import the included clean SQL or run migrations for this feature. Test with a staging database first.
