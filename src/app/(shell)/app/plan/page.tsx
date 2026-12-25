'use client';

import { ArrowUpRight, Check, Layers } from 'lucide-react';
import { AppShell } from '@/components/layout/AppShell';
import { Badge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { PLAN_ENTITLEMENTS, planLabel } from '@/lib/domain';
import { usePermissions } from '@/lib/use-permissions';
import { cn } from '@/lib/utils';

const PLANS = [
  {
    key: 'BASIC',
    tagline: 'For solo clinics running daily OPD queues.',
    features: ['1 doctor seat', '70 patients/day', 'OPD Queue & Queue Desk', 'Patient registry & WhatsApp token link'],
  },
  {
    key: 'PRO',
    tagline: 'For growing clinics needing billing & insights.',
    features: ['1 doctor seat', '150 patients/day', 'OPD Queue & Queue Desk', 'Invoices, PDF receipts & Analytics'],
  },
  {
    key: 'ULTRA',
    tagline: 'For high-volume clinics ready for automation.',
    features: ['Up to 4 doctors', '400 patients/day', 'Advanced reports & Analytics', 'Online payments & WhatsApp Cloud API (soon)'],
  },
] as const;

export default function YourPlanPage() {
  const { data, isLoading } = usePermissions();
  const clinic = data?.clinic;
  const current = !clinic
    ? null
    : clinic.plan === 'PRO' || clinic.plan === 'ULTRA'
      ? clinic.plan
      : 'BASIC';
  const ent = PLAN_ENTITLEMENTS[current ?? 'BASIC'];
  const renews = clinic?.renewsAt
    ? new Date(clinic.renewsAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })
    : '—';
  const upgradeHref = `mailto:hello@tasweekind.com?subject=${encodeURIComponent(
    `QueueForClinic upgrade to Pro — ${clinic?.name ?? 'clinic'}`
  )}&body=${encodeURIComponent(`Hello, please upgrade our clinic (${clinic?.name ?? ''}) to the Pro plan.`)}`;

  return (
    <AppShell>
      <div className="mx-auto w-full max-w-4xl space-y-8 py-2">
        {/* Page Header */}
        <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#e5e7eb] pb-5">
          <div>
            <p className="font-mono text-[10px] uppercase tracking-[0.05em] text-[#6d6c6b]">
              Subscription · {clinic?.name ?? 'Your clinic'}
            </p>
            <h1 className="mt-1 text-[32px] font-normal leading-[1.1] tracking-[-0.02em] text-[#0c0a08]">
              Your Plan
            </h1>
          </div>
          <Badge variant="dark" className="gap-1.5 px-3 py-1">
            <Layers className="h-3.5 w-3.5" strokeWidth={1.6} />
            {current ? planLabel(current) : '…'}
          </Badge>
        </div>

        {/* Inverted Obsidian Current Plan Hero */}
        {isLoading && !clinic ? (
          <Skeleton className="h-44 w-full rounded-[16px]" />
        ) : (
        <div className="rounded-[16px] border border-[#1a1919] bg-[#1a1919] p-6 text-white">
          <div className="flex flex-wrap items-start justify-between gap-6">
            <div className="min-w-0 space-y-2">
              <div className="flex flex-wrap items-center gap-2.5">
                <span className="text-[24px] font-normal leading-[1.15] tracking-[-0.015em] text-white">
                  {planLabel(current ?? 'BASIC')} Plan
                </span>
                <span className="inline-flex items-center rounded-[6px] bg-[#e4f222] px-2 py-0.5 font-mono text-[10px] uppercase tracking-[0.05em] text-[#0c0a08]">
                  Current
                </span>
              </div>
              <p className="text-[14px] text-[#d3d3d3] tabular-nums">
                ₹{ent.priceMonthlyInr.toLocaleString('en-IN')} / month · {ent.maxDoctors}{' '}
                {ent.maxDoctors === 1 ? 'doctor' : 'doctors'} · {ent.dailyTokenCap} patients / day
              </p>
            </div>

            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[10px] border border-white/15 bg-white/5 text-[#e4f222]">
              <Layers className="h-5 w-5" strokeWidth={1.5} />
            </div>
          </div>

          <div className="mt-6 grid grid-cols-2 gap-4 border-t border-white/10 pt-5 sm:grid-cols-3">
            <div>
              <p className="font-mono text-[10px] uppercase tracking-[0.05em] text-[#a3a2a1]">Daily Capacity</p>
              <p className="mt-1 text-[20px] font-normal text-white tabular-nums">{ent.dailyTokenCap}</p>
            </div>
            <div>
              <p className="font-mono text-[10px] uppercase tracking-[0.05em] text-[#a3a2a1]">Doctor Seats</p>
              <p className="mt-1 text-[20px] font-normal text-white tabular-nums">{ent.maxDoctors}</p>
            </div>
            <div className="col-span-2 sm:col-span-1">
              <p className="font-mono text-[10px] uppercase tracking-[0.05em] text-[#a3a2a1]">Renews on</p>
              <p className="mt-1 text-[20px] font-normal text-white tabular-nums">{renews}</p>
            </div>
          </div>
        </div>
        )}

        {/* Plan Comparison Grid */}
        <div className="space-y-3">
          <h2 className="font-mono text-[10px] uppercase tracking-[0.05em] text-[#6d6c6b]">
            Compare Plans
          </h2>
          <div className="grid gap-3 sm:grid-cols-3">
            {PLANS.map((plan) => {
              const e = PLAN_ENTITLEMENTS[plan.key];
              const isCurrent = Boolean(current && plan.key === current);
              const isUltra = plan.key === 'ULTRA';
              const isUpgrade = plan.key === 'PRO' && current === 'BASIC';
              return (
                <Card
                  key={plan.key}
                  surface="white"
                  className={cn(
                    'flex h-full flex-col justify-between p-5',
                    isCurrent ? 'border-beam-card' : 'border-[#e5e7eb]'
                  )}
                >
                  <div>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-[18px] font-normal text-[#0c0a08]">{planLabel(plan.key)}</span>
                      {isCurrent ? (
                        <span className="inline-flex items-center rounded-[6px] bg-[#e4f222] px-2 py-0.5 font-mono text-[10px] uppercase tracking-[0.05em] text-[#0c0a08]">
                          Current
                        </span>
                      ) : isUltra ? (
                        <Badge variant="neutral">Coming Soon</Badge>
                      ) : null}
                    </div>

                    <p className="mt-1.5 text-[13px] leading-[1.4] text-[#6d6c6b]">{plan.tagline}</p>

                    <div className="mt-5 flex items-baseline gap-1 border-b border-[#e5e7eb] pb-4">
                      <span className="text-[28px] font-normal leading-none tracking-[-0.02em] text-[#0c0a08] tabular-nums">
                        ₹{e.priceMonthlyInr.toLocaleString('en-IN')}
                      </span>
                      <span className="text-[13px] text-[#6d6c6b]">/month</span>
                    </div>

                    <ul className="mt-4 space-y-2.5 text-[13px] text-[#3f3d3b]">
                      {plan.features.map((f) => (
                        <li key={f} className="flex items-start gap-2.5">
                          <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#0c0a08]" strokeWidth={1.6} />
                          <span>{f}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div className="mt-6">
                    {isUpgrade ? (
                      <a
                        href={upgradeHref}
                        className="flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-[6px] bg-[#e4f222] px-4 text-[14px] font-normal text-[#0c0a08] transition-colors hover:bg-[#d8e61e]"
                      >
                        Upgrade to Pro
                        <ArrowUpRight className="h-4 w-4" strokeWidth={1.6} />
                      </a>
                    ) : (
                      <button
                        type="button"
                        disabled
                        className={cn(
                          'flex min-h-[44px] w-full items-center justify-center rounded-[6px] border px-4 text-[13px] font-normal',
                          isCurrent
                            ? 'border-[#0c0a08] bg-[#f4f2f0] text-[#0c0a08]'
                            : 'border-[#e5e7eb] bg-[#f4f2f0] text-[#6d6c6b]'
                        )}
                      >
                        {isCurrent ? 'Current Plan' : isUltra ? 'Coming Soon' : 'Included in your plan'}
                      </button>
                    )}
                  </div>
                </Card>
              );
            })}
          </div>
        </div>

        {/* Footnote */}
        <div className="rounded-[12px] border border-[#e5e7eb] bg-[#f4f2f0] px-4 py-3 text-[13px] leading-[1.5] text-[#6d6c6b]">
          Upgrade is manual: tap Upgrade and we will activate Pro for your clinic after payment verification. Your queue
          history, patient records, and clinic logins remain unchanged — only daily capacity and reporting access change.
        </div>
      </div>
    </AppShell>
  );
}
