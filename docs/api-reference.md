# API Reference

All 25 App Router handlers under `src/app/api/`. Errors are formatted through `src/lib/http.ts` (`apiError`).

## Health & Platform

| Route | Methods | Auth / Guard | Rate Limit | Notes |
| :--- | :--- | :--- | :--- | :--- |
| `/api/health` | `GET` | Public | — | Executes `SELECT 1` with retry; returns `200 { ok: true, ms }` or `503` |
| `/api/contact` | `POST` | Public + Zod | Shared (`checkSharedRateLimit`) | Contact form submission via Resend |
| `/api/cron/renewal-reminders` | `GET`, `POST` | `CRON_SECRET` | — | Daily renewal reminder email job (gated by `RENEWAL_REMINDER_EMAIL_ENABLED=true`) |
| `/api/superadmin/clinics` | `GET`, `POST`, `PATCH`, `DELETE` | `requireSuperAdmin` + Zod | — | Multi-tenant clinic & staff lifecycle; Ultra plan gated (`410`/disabled) |

## Authentication & Permissions

| Route | Methods | Auth / Guard | Rate Limit | Notes |
| :--- | :--- | :--- | :--- | :--- |
| `/api/auth/[...nextauth]` | `GET`, `POST` | NextAuth v5 Credentials | Shared (`checkSharedRateLimit`) | Session login/logout/CSRF |
| `/api/auth/password-code` | `POST` | Public + Zod | Shared (`checkSharedRateLimit`) | Request & verify 6-digit email password-reset OTP |
| `/api/permissions/me` | `GET` | `requireSession` | — | Returns effective clinic modules & CRUD permissions for current user |
| `/api/admin-pin` | `GET`, `POST` | Retired (`410 Gone`) | — | Doctor PIN removed; use Doctor login |

## Clinic Workspace (Tenant-Scoped)

All tenant routes derive `clinicId` from the authenticated DB `User` record via `requireTenantSession`.

| Route | Methods | Auth / Guard | Validation | Notes |
| :--- | :--- | :--- | :--- | :--- |
| `/api/dashboard` | `GET` | `requireTenantSession` | — | Workspace summary metrics |
| `/api/queue` | `GET`, `POST`, `PATCH` | `requireTenantSession` | Zod | Queue board, token issuance (with `pg_advisory_xact_lock`), call/hold/done/toggle OPD |
| `/api/patients` | `GET`, `POST`, `DELETE` | `requireTenantSession` + `requireDoctor` | Zod | Patient master CRUD |
| `/api/patients/lookup` | `GET` | `requireTenantSession` | — | Fast phone/MRN lookup for desk |
| `/api/billing` | `GET`, `POST`, `PATCH` | `requireTenantSession` + `requireDoctor` | Zod | Pro/Ultra OPD invoicing & payment recording |
| `/api/billing/[invoiceId]/pdf` | `GET` | `requireTenantSession` + `requireDoctor` | — | Generates invoice PDF via `@react-pdf/renderer` |
| `/api/analytics` | `GET` | `requireTenantSession` + `requireDoctor` | — | Clinic OPD & revenue analytics |
| `/api/settings` | `GET`, `PATCH` | `requireTenantSession` + `requireDoctor` | Zod | Clinic branding, shifts, doctor status options, staff email updates |

## Public Endpoints

| Route | Methods | Auth / Guard | Rate Limit | Notes |
| :--- | :--- | :--- | :--- | :--- |
| `/api/public/clinics` | `GET` | Public | In-memory `60/min/IP` (`X-RateLimit-*`) | Directory of active, non-paused clinics |
| `/api/public/queue` | `GET`, `POST` | `GET` Public / `POST` `410 Gone` | In-memory `600/min/IP` (`X-RateLimit-*`) | Live patient track board; expired `dt` returns `410` |
| `/api/public/clinic-logo` | `GET` | Public | In-memory `120/min/IP` (`X-RateLimit-*`) | Serves clinic logo with ETag, `nosniff`, and CSP `sandbox` |
| `/api/public/ultra-vote` | `GET`, `POST` | Public | Shared + In-memory | Interest counter for upcoming Ultra plan |
| `/api/public/payment-intent` | `GET`, `POST` | Retired (`410 Gone`) | — | Self-booking & online payment disabled |
| `/api/public/payment-intent/confirm` | `GET`, `POST` | Retired (`410 Gone`) | — | Self-booking & online payment disabled |
| `/api/public/payment-intent/simulate` | `GET`, `POST` | Retired (`410 Gone`) | — | Self-booking & online payment disabled |

## Webhooks

| Route | Methods | Auth / Guard | Rate Limit | Notes |
| :--- | :--- | :--- | :--- | :--- |
| `/api/webhooks/payment` | `POST` | HMAC + `crypto.timingSafeEqual` | — | Payment webhook handler with `WebhookEvent` deduplication |
| `/api/whatsapp` | `GET`, `POST` | Verify token / HMAC + `timingSafeEqual` | Shared (`checkSharedRateLimit`) | Meta WhatsApp Cloud API verification & webhook receiver |
