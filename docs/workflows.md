# Core Workflows

## 1. Staff Sign-In & Role Routing
1. User navigates to `/login` (or `/login/[slug]`), which serves the lightweight static `public/login.html`.
2. Credentials are posted to `/api/auth/[...nextauth]`.
3. `auth.ts` validates input with Zod, enforces shared rate limiting (`8` attempts / `15 min` per email+IP), verifies `user.isActive` and bcrypt hash, and mints a JWT containing `role`, `clinicId`, `clinicSlug`, and `tokenVersion`.
4. Middleware redirects `SUPER_ADMIN` to `/superadmin` and clinic staff (`CLINIC_ADMIN`, `DOCTOR`, `RECEPTIONIST`) to `/app/dashboard`.

## 2. Password Reset & Session Revocation
1. User requests a one-time code via `POST /api/auth/password-code`.
2. A hashed code with expiry and attempt tracking is stored in `PasswordResetCode` and delivered via Resend (`RESEND_API_KEY`).
3. When the password is updated, `user.passwordHash` changes, rotating `tokenVersion` and immediately revoking all existing JWT sessions on their next API request.

## 3. Walk-In / Desk Token Booking
1. Receptionist searches an existing patient via `/api/patients/lookup` (phone lookup supports family members sharing one number) or creates a new record.
2. Submitting the desk form calls `POST /api/queue`, acquiring a transaction-scoped advisory lock (`acquireTxLock`) to allocate the next sequential `tokenNumber` for `(clinicId, doctorId, dateKey, shift)`.
3. On Basic/Pro plans, a `wa.me` share link is generated so the desk can send the live tracking URL directly to the patient's WhatsApp.

## 4. Public Queue Tracking
1. Patient opens `/track/[slug]` (or `/track/[slug]/[token]`).
2. The page polls `GET /api/public/queue?slug=...&doctorId=...&shift=...` (protected by an in-memory per-IP rate limit of `240/min` to avoid DB writes on every poll).
3. Non-public fields (such as clinic `upiId` and internal plan details) are stripped from the public response.
4. `withDbRetry()` smooths over transient database cold-start errors.

## 5. Doctor Queue Progression
1. Doctor views today's queue on `/app/doctor` backed by `GET /api/queue`.
2. Status updates (`WAITING` → `SERVING` → `DONE` / `SKIPPED` / `CANCELLED`) execute via `PATCH /api/queue` with timestamps (`calledAt`, `doneAt`) recorded.
3. Average consultation minutes (`computeAvgMins`) are updated from completed visits for live wait-time estimates on `/track`.

## 6. OPD Billing, Invoices & PDFs
1. Billing is gated by the `OPD_BILLING` module and clinic plan (`requireReportsPlan`).
2. Invoices are listed (`GET /api/billing`), created (`POST /api/billing`), and updated (`PATCH /api/billing`) for `UNPAID`, `PARTIAL`, `PAID`, or `VOID` states.
3. `VOID` invoices do not prompt for payment.
4. Signed invoice PDF downloads are served from `GET /api/billing/[invoiceId]/pdf` using `@react-pdf/renderer` (kept external via `serverExternalPackages` in `next.config.ts`).

## 7. Webhooks & WhatsApp Cloud API (Ultra Tier)
- **Payment Webhooks (`POST /api/webhooks/payment`):** Verified with HMAC secrets (`RAZORPAY_WEBHOOK_SECRET` / `PAYMENT_WEBHOOK_SECRET`) and deduplicated in `WebhookEvent`.
- **WhatsApp Cloud API (`GET/POST /api/whatsapp`):** `GET` performs Meta webhook verification using `WHATSAPP_VERIFY_TOKEN`; `POST` validates `WHATSAPP_APP_SECRET` signatures and processes inbound messages when `WHATSAPP_TOKEN` and `WHATSAPP_PHONE_ID` are configured.

## 8. Super Admin Clinic Lifecycle
- Managed exclusively by `SUPER_ADMIN` through `/superadmin` and `/api/superadmin/clinics` (`GET`, `POST`, `PATCH`, `DELETE`).
- Controls clinic provisioning, plan tier (`BASIC`/`PRO`/`ULTRA`), module toggles, renewal dates, grace days, doctor limits, daily token caps, and suspension (`isClinicPaused`).

## 9. Encrypted Backups & Restore Drill
1. Export: `BACKUP_PASSPHRASE=<secret> npm run backup` (`scripts/backup-export.mjs`).
2. Restore: `BACKUP_PASSPHRASE=<secret> npm run restore -- <file> --yes`.
3. Drill: `npm run backup:drill` validates the AES-256-GCM export/decrypt envelope end to end.
