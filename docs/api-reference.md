# API Reference

All API handlers live under `src/app/api/`. Tenant endpoints enforce `requireTenantSession()`, subscription checks (`402` when paused/expired), module enablement, and role/user permissions.

## System & Auth

| Route | Methods | Auth | Purpose |
| :--- | :--- | :--- | :--- |
| `/api/health` | `GET` | Public | Database connectivity check (`SELECT 1` with retry); returns `{ ok, ms }` or `503` |
| `/api/auth/[...nextauth]` | `GET`, `POST` | Public | NextAuth v5 session and Credentials sign-in/sign-out handlers |
| `/api/auth/password-code` | `POST` | Public (rate-limited) | Issue/verify one-time password reset codes via Resend |
| `/api/permissions/me` | `GET` | Tenant | Return effective module permissions for the signed-in user |
| `/api/admin-pin` | `GET`, `POST` | Deprecated | Returns `410 Gone` (Doctor PIN removed in favor of Doctor login) |

## Clinic Operations (Tenant Scoped)

| Route | Methods | Auth / Module | Purpose |
| :--- | :--- | :--- | :--- |
| `/api/dashboard` | `GET` | Tenant | Clinic dashboard summary metrics and today's activity |
| `/api/analytics` | `GET` | Tenant (Reports plan) | Clinic OPD and revenue analytics |
| `/api/queue` | `GET`, `POST`, `PATCH` | Tenant (`OPD_QUEUE`) | Read queue, issue new tokens (advisory-locked), update token statuses (`preferredRegion: 'sin1'`, `maxDuration: 30`) |
| `/api/patients` | `GET`, `POST`, `DELETE` | Tenant (`PATIENT_MASTER`) | List/search, create/update, and delete clinic patients |
| `/api/patients/lookup` | `GET` | Tenant | Fast phone-based patient lookup (supports family members sharing a phone) |
| `/api/billing` | `GET`, `POST`, `PATCH` | Tenant (`OPD_BILLING`) | List invoices, create invoices, update payment status (`UNPAID`/`PARTIAL`/`PAID`/`VOID`) |
| `/api/billing/[invoiceId]/pdf` | `GET` | Tenant / Signed link | Render and stream invoice PDF via `@react-pdf/renderer` |
| `/api/settings` | `GET`, `PATCH` | Tenant (`SETTINGS`) | Read and update clinic profile, shifts, branding, and staff settings |

## Super Admin

| Route | Methods | Auth | Purpose |
| :--- | :--- | :--- | :--- |
| `/api/superadmin/clinics` | `GET`, `POST`, `PATCH`, `DELETE` | `SUPER_ADMIN` | Full CRUD lifecycle for clinics, plans, modules, renewals, and suspension |

## Public Endpoints

| Route | Methods | Auth | Purpose |
| :--- | :--- | :--- | :--- |
| `/api/public/clinics` | `GET` | Public | Public clinic listing/lookup for booking and tracking |
| `/api/public/queue` | `GET` | Public (rate-limited `240/min/IP`) | Live queue status for `/track/[slug]` (no UPI/plan leakage) |
| `/api/public/queue` | `POST` | Public | Public booking handler |
| `/api/public/ultra-vote` | `GET`, `POST` | Public | Waitlist vote count and hashed-phone vote submission for Ultra tier |
| `/api/public/payment-intent` | `GET`, `POST` | Deprecated | Returns `410 Gone` |
| `/api/public/payment-intent/confirm` | `GET`, `POST` | Deprecated | Returns `410 Gone` |
| `/api/public/payment-intent/simulate` | `GET`, `POST` | Deprecated | Returns `410 Gone` |

## Webhooks & Messaging

| Route | Methods | Auth | Purpose |
| :--- | :--- | :--- | :--- |
| `/api/webhooks/payment` | `POST` | HMAC signature | Payment webhook receiver (`RAZORPAY_WEBHOOK_SECRET` / `PAYMENT_WEBHOOK_SECRET`), idempotent via `WebhookEvent` |
| `/api/whatsapp` | `GET`, `POST` | Verify token / HMAC | `GET`: Meta webhook verification (`WHATSAPP_VERIFY_TOKEN`); `POST`: inbound WhatsApp events (`WHATSAPP_APP_SECRET`) |
