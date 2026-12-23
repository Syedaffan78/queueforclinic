# Architecture Overview

QueueForClinic is a multi-tenant SaaS application built on Next.js 15 App Router with PostgreSQL (Neon) via Prisma ORM.

## High-Level Topology

```mermaid
flowchart LR
  Patient["Patient Phone (Track Page)"] --> Edge["Next.js Middleware (CSP + Auth)"]
  Staff["Clinic Staff / Doctor / Super Admin"] --> Edge
  Cron["Vercel Cron (Daily 03:30 UTC)"] --> API["App Router API (/api/*)"]
  Edge --> Login["Static /login.html (nonce-free CSP)"]
  Edge --> Pages["App Pages (/app, /superadmin, /track)"]
  Edge --> API
  Pages --> API
  API --> Guard["Guard Layer (Auth, RBAC, Tenant Isolation)"]
  Guard --> Domain["Pure Domain Logic (src/lib/domain.ts)"]
  Guard --> DB["PostgreSQL (Neon) via Prisma"]
  API --> Resend["Resend Email API"]
  API --> WA["WhatsApp / Payment Webhooks"]
```

## Layering & Key Boundaries

- **`src/lib/domain.ts` (Pure Business Logic):** Imports only TypeScript types from `@prisma/client`; decoupled from DB, HTTP, and React. Holds plan entitlements, OPD shift windows, doctor state rules, date keys, and token helpers.
- **`src/middleware.ts` & `src/lib/csp.ts`:** Generates a per-request cryptographic nonce CSP for dynamic routes and applies a strict nonce-free `'self'` CSP to static `/login` assets. Redirects unauthenticated users away from `/app` and `/superadmin`, and separates `SUPER_ADMIN` from tenant routes.
- **`src/lib/auth.ts` & `src/lib/guard.ts`:**
  - NextAuth v5 Credentials provider with Zod validation, shared rate limiting (`8` attempts / `15 min` per `email:ip`), and bcrypt password verification.
  - Rolling JWT session (`maxAge: 30d`, `updateAge: 1h`) carrying a `tokenVersion` derived from `sha256(passwordHash)`. Changing a password immediately invalidates all existing sessions.
  - **`requireTenantSession(moduleKey?, action?)`** always loads `clinicId`, clinic pause/grace status, module enablement, role permissions, and user overrides directly from the database — **never** from client input.
  - **Reception restrictions:** `OPD_BILLING` and `SETTINGS` are hard-blocked for `RECEPTIONIST` regardless of stale permission rows.
- **`src/lib/db.ts`:** Singleton `PrismaClient` plus `acquireTxLock(tx, key)` using PostgreSQL transaction-scoped advisory locks (`pg_advisory_xact_lock`) to prevent race conditions on sequential token numbers and counters.
- **`src/lib/http.ts`:** Centralized `apiError` mapper translating `AuthError`, `QueueError`, and Prisma errors (`P2002` scoped by `err.meta?.target`, `P2025`, `P2003`) into safe JSON responses without leaking internals.
- **`src/lib/rate-limit.ts`:** Shared PostgreSQL-backed `RateLimitBucket` limiter for auth/contact/WhatsApp routes, plus bounded in-memory sliding-window limiting for high-frequency read-only polls (`/api/public/queue`, `/api/public/clinics`, `/api/public/clinic-logo`) to avoid DB writes per 2s poll. Returns `429` with `Retry-After`, `X-RateLimit-Limit`, and `X-RateLimit-Remaining`.

## Database Schema Summary (`prisma/schema.prisma`)

**Datasource:** PostgreSQL (`DATABASE_URL_DATABASE_URL` pooled, `DATABASE_URL_UNPOOLED` direct for migrations).

| Model | Purpose | Key Constraints & Indexes |
| :--- | :--- | :--- |
| `Clinic` | Tenant root (plan, status, shifts, branding, caps) | `slug @unique` |
| `ClinicModule` | Per-clinic feature flags (`ModuleKey`) | `@@unique([clinicId, moduleKey])` |
| `User` | Authenticated account (`SUPER_ADMIN`, `CLINIC_ADMIN`, `DOCTOR`, `RECEPTIONIST`) | `email @unique`, `@@index([clinicId])` |
| `RolePermission` | Role-level CRUD matrix per clinic & module | `@@unique([clinicId, role, moduleKey])` |
| `UserPermission` | Optional per-user CRUD overrides | `@@unique([userId, moduleKey])` |
| `Doctor` | Doctor profile, fee, shifts, daily status | `userId @unique`, `@@index([clinicId])` |
| `Patient` | Clinic patient master record | `@@unique([clinicId, mrn])`, `@@index([clinicId, phone])`, `@@index([clinicId, name])` |
| `QueueToken` | Daily shift token lifecycle (`WAITING` → `SERVING` → `DONE`/`SKIPPED`/`CANCELLED`) | `@@unique([clinicId, doctorId, dateKey, shift, tokenNumber])`, `@@index([clinicId, dateKey, status])` |
| `Invoice` | Integer-currency OPD billing record (`UNPAID`/`PARTIAL`/`PAID`/`VOID`) | `queueTokenId @unique`, `@@unique([clinicId, invoiceNo])`, `@@index([clinicId, status])` |
| `AuditLog` | Tenant & platform action history | `@@index([clinicId, createdAt])` |
| `PaymentIntent` | Ultra online payment tracking (currently disabled via `410`) | `idempotencyKey @unique`, `queueTokenId @unique` |
| `RateLimitBucket` | Shared serverless rate-limit windows | `key @id`, `@@index([resetAt])` |
| `WebhookEvent` | Webhook replay deduplication (pruned after 30 days) | `id @id`, `@@index([createdAt])` |
| `PasswordResetCode` | Hashed 6-digit OTP reset codes with attempt tracking | `userId @unique`, `@@index([expiresAt])` |
| `UltraVote` | Hashed-phone interest votes for Ultra plan | `phoneHash @id` |

## Security Controls

- **Headers (`next.config.ts`):** `Strict-Transport-Security`, `X-Content-Type-Options: nosniff`, `X-Frame-Options: SAMEORIGIN`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy`, `poweredByHeader: false`.
- **Constant-time comparisons:** `crypto.timingSafeEqual` for webhook HMACs, invoice signatures, session versions, password reset codes, and WhatsApp verification.
- **Logo sandboxing:** `/api/public/clinic-logo` serves images with `Content-Security-Policy: default-src 'none'; sandbox` and `X-Content-Type-Options: nosniff`.
- **Production secret guard:** `whatsapp.ts` throws in production when signing secrets are missing.
- **Seed guard:** `src/lib/seed-guard.ts` refuses to run in production without `ALLOW_PRODUCTION_SEED=1` or `--allow-production-seed`.
- **Backups:** `scripts/backup-export.mjs` supports AES-256-GCM encryption via `BACKUP_PASSPHRASE` (`scrypt` KDF, random salt/IV, `0o600` file permissions).

## System Design Targets & Scale-Out Path

| Dimension | Current Target / Control | Scale-Out Upgrade Path |
| :--- | :--- | :--- |
| **Availability** | Serverless Next.js + Neon Postgres (`/api/health` readiness check) | Multi-AZ HA, synthetic uptime monitor, rollback on failed migration |
| **Latency & Colocation** | Same-region Vercel + Neon Postgres (`<1ms` DB RTT), ETag + CDN cache for logos | Read replica for `/api/analytics` & `/api/public/queue` |
| **Consistency** | Strong consistency via `pg_advisory_xact_lock` for token sequencing & billing | Keep writes on primary; allow eventual consistency for dashboards |
| **Rate Limiting** | Shared Postgres `RateLimitBucket` (auth/contact/webhooks) + in-memory for 2s poll (`X-RateLimit-*`, `Retry-After`) | Edge WAF / Upstash Redis for global multi-region limits |
| **Async Workloads** | Non-throwing Resend email sends; cron deduplicated via `AuditLog` | Move PDF/bulk email jobs behind a queue (HTTP `202`) if >200ms CPU |
| **Ephemeral TTLs** | `WebhookEvent` pruned after 30d; `RateLimitBucket` & `PasswordResetCode` cleaned on use | Scheduled SQL cleanup job if table size grows |
| **FinOps Governance** | Bounded serverless compute, no DB writes on 2s patient polling | Set concurrency caps & 50% / 80% / 100% spend alerts in Vercel & Neon |
