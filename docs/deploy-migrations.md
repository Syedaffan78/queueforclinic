# Deploy order: migrations before code

Production builds run migrations first, automatically:

- `vercel.json` `buildCommand`: production → `npm run build:prod`
  (`prisma generate && prisma migrate deploy && next build`);
  preview/development → `npm run build` (no migration, so an unmerged
  branch can never change the production database).
- `prisma migrate deploy` uses `DATABASE_URL_UNPOOLED` (directUrl) and
  applies only pending migrations, in folder order. It is idempotent:
  already-applied migrations are skipped.
- If a migration fails, the build fails and the old deployment keeps
  serving. Never deploy code that reads a new column before its
  migration is applied (patient track + desk would 500, P2022).

Pending for audit-fix4 (both additive/data-safe, no deletes):

1. `20261223_doctor_status_options` — adds `Clinic.doctorStatusOptions`
   JSONB with defaults.
2. `20261223_clear_reception_doctor_only_permissions` — clears stale
   reception Billing/Settings permission flags.

Manual check before a production deploy (from the repo root, with production
env loaded by Syed only — never paste connection strings in chat):

```sh
npx prisma migrate status   # both 20261223_* listed, then applied after deploy
```

Email sender: welcome, OTP, renewal and contact mail default to
`QueueForClinic <hello@tasweekind.com>` when `RESEND_FROM_EMAIL` is
unset. tasweekind.com is verified on the Resend account (DKIM + SPF,
Tokyo region; forgot-password OTP and contact-form mail delivered
2026-12-19/20). Keep `RESEND_FROM_EMAIL` on that verified domain.
