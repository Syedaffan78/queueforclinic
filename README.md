# QueueForClinic (`queueflow-hms`)

Multi-tenant clinic OPD queue management, patient master, invoicing, and live token tracking SaaS built with Next.js 15, Prisma, and PostgreSQL.

## Repository Structure

```text
queueforclinic/
├── docs/                      # Project architecture, workflows, and API documentation
│   ├── architecture.md        # System design, data model, auth, and security layers
│   ├── workflows.md           # Core clinical, billing, and admin workflows
│   └── api-reference.md       # Complete HTTP API reference (all route handlers)
├── prisma/
│   ├── migrations/            # Prisma SQL migrations
│   ├── schema.prisma          # PostgreSQL schema (multi-tenant)
│   └── seed.ts                # Super Admin seed (guarded against accidental prod runs)
├── public/                    # Static assets, illustrations, and static /login page
├── scripts/                   # Encrypted backup export, restore, and drill utilities
├── src/
│   ├── app/
│   │   ├── (shell)/           # Authenticated staff shell (/app/*), /superadmin, /track/*
│   │   ├── api/               # REST API route handlers (22 files)
│   │   ├── book/[slug]/       # Public clinic booking page
│   │   ├── privacy/           # Privacy policy
│   │   └── terms/             # Terms of service
│   ├── components/            # UI primitives, layout shell, command palette, providers
│   ├── lib/                   # Auth, RBAC, DB, CSP, rate limiting, PDF, email, WhatsApp, tests
│   └── middleware.ts          # Per-request nonce CSP and role-based route protection
├── .env.example               # Canonical environment variable template
├── design.md                  # UI design token reference
├── next.config.ts             # Security headers, external packages, landing/login rewrites
├── package.json
├── render.yaml                # Render deployment blueprint
└── vercel.json                # Deployment region pinned to sin1
```

## Tech Stack

- **Framework:** Next.js 15.5.31 (App Router, Turbopack) + React 19 + TypeScript 5.7
- **Styling & UI:** Tailwind CSS 4, Radix UI, Lucide Icons, `cmdk`, `sonner`
- **Data & ORM:** PostgreSQL (Neon pooled + direct URLs) via Prisma 6.4
- **Auth & Validation:** NextAuth v5 beta (JWT strategy, bcryptjs) + Zod 3.24
- **Integrations & Output:** Resend (email), `@react-pdf/renderer` (invoice/subscription PDFs), `qrcode`, Meta WhatsApp Cloud API (Ultra tier) / `wa.me` links (Basic/Pro)
- **Testing:** Vitest 3.0

## Local Setup

1. **Install dependencies:**
   ```bash
   npm ci
   ```
2. **Configure environment variables:**
   ```bash
   cp .env.example .env.local
   ```
   Fill in `DATABASE_URL_DATABASE_URL`, `DATABASE_URL_UNPOOLED`, `AUTH_SECRET`, and `RESEND_API_KEY`. See [.env.example](.env.example) for the complete annotated list.
3. **Prepare the database:**
   ```bash
   npx prisma generate
   npx prisma migrate dev
   ```
4. **Start the development server:**
   ```bash
   npm run dev
   ```

## Available Scripts

| Script | Purpose |
| :--- | :--- |
| `npm run dev` | Start Next.js dev server with Turbopack |
| `npm run build` | Run `prisma generate` and build production bundle |
| `npm run start` | Start production server |
| `npm run typecheck` | Run TypeScript type check (`tsc --noEmit`) |
| `npm run lint` | Run Next.js ESLint checks |
| `npm test` | Run Vitest unit and regression test suite |
| `npm run db:validate` | Validate `prisma/schema.prisma` |
| `npm run db:migrate` | Apply Prisma migrations in development |
| `npm run db:seed` | Run Super Admin seed (blocked in production unless explicitly overridden) |
| `npm run backup` | Export database backup (`BACKUP_PASSPHRASE` enables AES-256-GCM encryption) |
| `npm run restore` | Restore backup file |
| `npm run backup:drill` | Run automated encrypted backup/restore verification drill |

## Documentation

- [System Architecture](docs/architecture.md)
- [Core Workflows](docs/workflows.md)
- [API Reference](docs/api-reference.md)
- [Design Reference](design.md)
