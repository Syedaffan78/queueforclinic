-- Billing and Settings are Doctor login only. Clear any stale reception
-- permission flags (e.g. seeded by old receptionist presets) so the rows
-- match what the server already enforces.
-- Analytics has no module flag of its own: it is gated by the doctor role
-- in its API route, and reception keeps OPD_QUEUE for the desk, so there
-- is nothing to clear for Analytics here.
-- Data-safe: flag updates only, no rows deleted, scoped to reception
-- Billing/Settings rows, and safe to run more than once.
UPDATE "RolePermission"
SET "canRead" = false,
    "canCreate" = false,
    "canUpdate" = false,
    "canDelete" = false
WHERE "role" = 'RECEPTIONIST'
  AND "moduleKey" IN ('OPD_BILLING', 'SETTINGS');

UPDATE "UserPermission" AS up
SET "canRead" = false,
    "canCreate" = false,
    "canUpdate" = false,
    "canDelete" = false
FROM "User" AS u
WHERE up."userId" = u."id"
  AND u."role" = 'RECEPTIONIST'
  AND up."moduleKey" IN ('OPD_BILLING', 'SETTINGS');
