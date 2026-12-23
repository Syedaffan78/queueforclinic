# System Architecture

## High-Level Topology

```mermaid
flowchart LR
    Client["Browser / Mobile"] --> MW["Next.js Middleware (CSP + RBAC)"]
    MW --> Static["Static /login.html"]
    MW --> Landing["External Landing Rewrite"]
    MW --> App["App Router Pages (/app/*, /superadmin, /book, /track)"]
    MW --> API["API Route Handlers (/api/*)"]
    API --> Auth["Auth.js JWT + Tenant Guard"]
    Auth --> DB["PostgreSQL (Neon via Prisma)"]
    API --> Resend["Resend Email API"]
    API --> WA["WhatsApp Cloud API / wa.me"]
    API --> Webhook["Payment Webhooks (HMAC)"]
    API --> PDF["@react-pdf/renderer"]
```

## Canonical App Root & Routing

- The Next.js application sits directly at the repository root (region `sin1` in `vercel.json`).
- **Landing Pages:** Marketing routes (`/`, `/features`, `/how`, `/plans`, `/pricing`, `/contact`, `/robots.txt`, `/sitemap.xml`, `/assets/*`, `/img/*`) rewrite via `next.config.ts` `beforeFiles` to the static landing deployment (`queueforclinic-landing-pages.vercel.app`).
- **Static Login:** `/login` and `/login/:slug` serve `public/login.html` directly from the CDN with a strict nonce-free CSP (`buildStaticPageContentSecurityPolicy()`), avoiding React bundle overhead on mobile.
- **Staff Shell (`src/app/(shell)/app/`):** Authenticated clinic routes (`dashboard`, `desk`, `doctor`, `patients`, `billing`, `analytics`, `plan`, `settings`, `change-password`).
- **Platform Admin:** `/superadmin` (restricted to `SUPER_ADMIN`).
- **Public Patient Pages:** `/book/[slug]`, `/track`, `/track/[slug]`, `/track/[slug]/[token]`, `/privacy`, `/terms`.

## Multi-Tenant Data Model (`prisma/schema.prisma`)

Every operational table is scoped by `clinicId` with cascading deletes and composite unique/index constraints:

| Model | Purpose |
| :--- | :--- |
| `Clinic` | Tenant root: slug, branding, shifts, timezone, plan (`BASIC`/`PRO`/`ULTRA`), status (`ACTIVE`/`SUSPENDED`), renewal/grace window, doctor cap, daily token cap |
| `ClinicModule` | Feature flag per clinic (`OPD_QUEUE`, `PATIENT_MASTER`, `OPD_BILLING`, `WHATSAPP_QR`, `SETTINGS`) |
| `User` | Staff and super admin accounts (`SUPER_ADMIN`, `CLINIC_ADMIN`, `DOCTOR`, `RECEPTIONIST`) |
| `RolePermission` | Default CRUD permissions per `(clinicId, role, moduleKey)` |
| `UserPermission` | Per-user permission overrides for `(userId, moduleKey)` |
| `Doctor` | Doctor profile, specialty, fee, consultation duration, shifts, and live availability state |
| `Patient` | Clinic-scoped patient record (`@@unique([clinicId, mrn])`, indexed by phone and name) |
| `QueueToken` | OPD token per `(clinicId, doctorId, dateKey, shift, tokenNumber)` with `WAITING`/`SERVING`/`DONE`/`SKIPPED`/`CANCELLED` lifecycle |
| `Invoice` | Billing record with line items JSON, subtotal/discount/total, `UNPAID`/`PARTIAL`/`PAID`/`VOID` status, and payment method (`UPI`/`CASH`/`CARD`) |
| `AuditLog` | Tenant and user action trail |
| `PaymentIntent` | Idempotent online payment intent lifecycle (`PENDING`/`CONFIRMED`/`FAILED`/`EXPIRED`) |
| `RateLimitBucket` | Shared PostgreSQL sliding/fixed window rate-limit store |
| `WebhookEvent` | Idempotency ledger for incoming webhooks |
| `PasswordResetCode` | Hashed one-time reset codes with attempt counter and expiry |
| `UltraVote` | Phone-hashed waitlist votes for the upcoming Ultra tier |

## Authentication, Authorization & Tenant Isolation

- **Sessions (`src/lib/auth.ts`):** NextAuth v5 Credentials provider using bcrypt password verification, shared PostgreSQL rate limiting (`8` attempts per `15 min` per `email:ip`), and JWT sessions (`maxAge: 12h`).
- **Session Revocation (`src/lib/session-version.ts`):** Each JWT embeds a `tokenVersion` derived from the user's `passwordHash`. Password resets/changes immediately invalidate prior sessions inside `guard.ts`.
- **Single-Query Guard (`src/lib/guard.ts`):**
  - `requireSession()` verifies active account + current `tokenVersion`.
  - `requireSuperAdmin()` enforces `SUPER_ADMIN`.
  - `requireTenantSession(moduleKey, action)` loads the user, clinic subscription status (`isClinicPaused`), module enablement, role permissions, and user overrides in one Prisma query.
  - `requireReportsPlan(clinicId)` gates reports/billing endpoints by plan tier.
- **Middleware (`src/middleware.ts`):** Generates a per-request cryptographic nonce CSP for dynamic routes, enforces auth cookies on `/app` and `/superadmin`, and redirects `SUPER_ADMIN` away from `/app` and tenant users away from `/superadmin`.

## Security & Reliability Controls

- **Content Security Policy (`src/lib/csp.ts`):** Per-request `nonce` + `'strict-dynamic'` on app routes; strict `'self'` on static login assets.
- **HTTP Headers (`next.config.ts`):** `X-Content-Type-Options: nosniff`, `X-Frame-Options: SAMEORIGIN`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy`, `Strict-Transport-Security`, `poweredByHeader: false`.
- **Concurrency & Rate Limiting:**
  - `acquireTxLock()` in `src/lib/db.ts` uses transaction-scoped PostgreSQL advisory locks (`pg_advisory_xact_lock`) for safe token numbering and invoice sequencing.
  - `checkSharedRateLimit()` in `src/lib/rate-limit.ts` persists limits in PostgreSQL (with in-memory fallback when no DB URL is configured).
- **Resilience:** `withDbRetry()` handles transient Neon cold starts on `/api/health` and public queue reads.
- **Production Seed Guard (`src/lib/seed-guard.ts`):** Refuses to run `prisma/seed.ts` when `NODE_ENV=production` or `VERCEL_ENV=production` unless `ALLOW_PRODUCTION_SEED=1` or `--allow-production-seed` is explicitly passed.
- **Encrypted Backups (`scripts/`):** `backup-export.mjs` and `backup-restore.mjs` support AES-256-GCM encryption via `BACKUP_PASSPHRASE`, verified by `backup-drill.mjs`.
