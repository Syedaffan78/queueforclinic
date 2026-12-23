# QueueForClinic (`queueflow-hms`)

Multi-tenant OPD queue management, patient tracking, billing, and WhatsApp notification platform for clinics. Built with **Next.js 15 (App Router)**, **Prisma**, **PostgreSQL (Neon)**, **NextAuth v5**, **Tailwind CSS v4**, and **Radix UI**.

## Repository Structure

```text
.
├── docs/
│   ├── architecture.md       # System design, security, multi-tenancy, DB schema overview
│   ├── workflows.md          # Queue, auth, billing, and renewal flows
│   ├── api-reference.md      # Complete reference for all 25 API routes
│   └── deploy-migrations.md  # Production migration order & Resend email notes
├── prisma/
│   ├── schema.prisma         # PostgreSQL schema (15 models, 8 enums)
│   ├── migrations/           # Versioned SQL migrations
│   └── seed.ts               # Guarded super-admin seed script
├── public/
│   ├── login.html            # Static CDN sign-in page (strict nonce-free CSP)
│   └── login-assets/
├── scripts/
│   ├── backup-export.mjs     # Full DB backup (AES-256-GCM when BACKUP_PASSPHRASE is set)
│   ├── backup-restore.mjs    # FK-safe transactional restore
│   ├── backup-drill.mjs      # Backup encryption/restore verification drill
│   └── render-invoice-pdf-proof.ts
├── src/
│   ├── middleware.ts         # Per-request nonce CSP, static login CSP, route auth redirects
│   ├── app/                  # Pages, layouts, error boundaries, and 25 API route handlers
│   ├── components/           # Layout shell, CommandPalette, and UI primitives
│   └── lib/                  # Pure domain logic, auth/guards, DB helpers, rate limiter, email, PDF
├── .env.example              # Canonical environment variable list
├── next.config.ts            # Security headers, rewrites, serverExternalPackages
├── render.yaml               # Render deployment config (/api/health, build:prod)
└── vercel.json               # Vercel production build & daily renewal cron
```

## Quick Start

```bash
cp .env.example .env.local
# Fill in DATABASE_URL_DATABASE_URL, DATABASE_URL_UNPOOLED, AUTH_SECRET, etc.

npm ci
npm run db:generate
npm run db:validate
npm run dev
```

## Common Scripts

| Script | Description |
| :--- | :--- |
| `npm run dev` | Start Next.js dev server with Turbopack |
| `npm run build` | Generate Prisma client and build Next.js |
| `npm run build:prod` | Generate Prisma client, run `prisma migrate deploy`, and build |
| `npm run typecheck` | Run TypeScript type checking (`tsc --noEmit`) |
| `npm test` | Run Vitest unit & regression tests |
| `npm run db:validate` | Validate `prisma/schema.prisma` |
| `npm run db:seed` | Seed super admin (blocked in prod unless `ALLOW_PRODUCTION_SEED=1`) |
| `npm run backup` | Export DB backup (encrypted with `BACKUP_PASSPHRASE`) |
| `npm run restore` | Restore DB backup inside a transaction |
| `npm run backup:drill` | Verify backup encryption and round-trip integrity |

## Deployment

Connect the GitHub repository directly to **Vercel** (leave **Root Directory** blank / `./`):
- **Production (`main`)** runs `npm run build:prod` via `vercel.json` (`prisma generate && prisma migrate deploy && next build`).
- **Preview branches** run `npm run build` without touching the production database.
- **Cron:** `/api/cron/renewal-reminders` runs daily at `03:30 UTC` (`09:00 IST`) via Vercel Cron (`CRON_SECRET` required; email sending gated by `RENEWAL_REMINDER_EMAIL_ENABLED=true`).

See [docs/deploy-migrations.md](./docs/deploy-migrations.md) for pre-deploy migration checks.
