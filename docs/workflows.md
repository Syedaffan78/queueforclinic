# Core Workflows

## 1. OPD Queue Token Lifecycle

Patient self-booking is disabled (`410 Gone`). Tokens are issued by clinic staff at the desk.

```mermaid
sequenceDiagram
  participant Desk as Reception / Doctor
  participant API as /api/queue
  participant DB as PostgreSQL
  participant Patient as Patient /track/[slug]

  Desk->>API: POST /api/queue (patient, doctorId, shift)
  API->>DB: Acquire pg_advisory_xact_lock(clinic:doctor:date:shift)
  DB-->>API: Next sequential tokenNumber
  API->>DB: Insert QueueToken (WAITING) + optional Invoice
  API-->>Desk: 201 Token + Track link
  loop Every 2s while active
    Patient->>API: GET /api/public/queue?slug=...&shift=...&dt=...
    API-->>Patient: Serving token, waiting/hold counts, ETA, doctor status
  end
  Desk->>API: PATCH /api/queue (CALL / HOLD / DONE / CANCEL)
  API->>DB: Atomic status update
```

- **Expired track links:** If `dt` query param does not match today in the clinic timezone, `/api/public/queue` returns `410 Gone` (`unavailableReason: "expired"`).
- **Daily doctor status reset:** `effectiveDoctorState` compares `doctorStateDateKey` against today's `dateKey` so yesterday's status never lingers into a new day.

## 2. Authentication & Password Reset

1. User signs in via static `/login.html` (`POST /api/auth/callback/credentials`).
2. `auth.ts` checks `checkSharedRateLimit('login:<email>:<ip>', 8, 15m)`, loads the active `User`, compares bcrypt hash, and issues a JWT with `tokenVersion = sessionVersionFor(passwordHash)`.
3. On every API request, `requireSession` / `requireTenantSession` verifies `user.isActive` and `isSessionCurrent(tokenVersion, dbUser.passwordHash)` using `crypto.timingSafeEqual`.
4. **Password reset (`POST /api/auth/password-code`):**
   - Rate-limited via `checkSharedRateLimit`.
   - Sends a 6-digit code via Resend (`RESEND_API_KEY`).
   - Code is stored hashed (`PasswordResetCode`), expires in 10 minutes, and is atomically deleted when consumed.
   - Updating `passwordHash` automatically revokes all previous JWT sessions.

## 3. Billing & Invoice PDFs (Pro / Ultra)

- **Access:** Doctor login only (`requireTenantSession('OPD_BILLING')` + `requireDoctor` + `requireReportsPlan`).
- **Invoices:** Created alongside desk tokens or via `POST /api/billing`. Monetary values are stored as integers (`subtotal`, `discount`, `total`).
- **PDF export:** `GET /api/billing/[invoiceId]/pdf` renders receipts via `@react-pdf/renderer` (externalized from webpack bundling in `next.config.ts`). Signed public invoice links use HMAC-SHA256 with a 7-day TTL.

## 4. Renewal Reminders (Cron)

1. Vercel Cron triggers `GET /api/cron/renewal-reminders` daily at `03:30 UTC` (`09:00 IST`) with `CRON_SECRET`.
2. Hard safety gate: nothing is sent unless `RENEWAL_REMINDER_EMAIL_ENABLED === 'true'`.
3. Deduplicated per clinic / renewal date / state using `AuditLog`.
4. Sent via Resend from the verified sender domain (`RESEND_FROM_EMAIL`).
