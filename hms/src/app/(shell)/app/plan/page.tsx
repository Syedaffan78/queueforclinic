'use client';

import { Check, Sparkles } from 'lucide-react';
import { AppShell } from '@/components/layout/AppShell';
import { Badge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { PLAN_ENTITLEMENTS, planLabel } from '@/lib/domain';
import { usePermissions } from '@/lib/use-permissions';

const PLANS = [
  {
    key: 'BASIC',
    features: ['1 doctor', '70 patients/day', 'OPD Queue + Queue Desk', 'Patients & WhatsApp token link'],
  },
  {
    key: 'PRO',
    features: ['1 doctor', '150 patients/day', 'OPD Queue + Queue Desk', 'Advanced reports, Billing & Analytics'],
  },
  {
    key: 'ULTRA',
    features: ['400 patients/day', 'Advanced reports', 'Online payment & automatic WhatsApp (later)'],
  },
] as const;

export default function YourPlanPage() {
  const { data, isLoading } = usePermissions();
  const clinic = data?.clinic;
  if (isLoading || !clinic) {
    return (
      <AppShell>
        <div className="mx-auto w-full max-w-3xl space-y-5">
          <div className="space-y-2">
            <h1 className="text-[26px] font-semibold tracking-[-0.02em]">Your Plan</h1>
            <Skeleton className="h-4 w-48 rounded" />
          </div>
          <Skeleton className="h-28 w-full rounded-[14px]" />
          <div className="grid gap-3 sm:grid-cols-3">
            <Skeleton className="h-60 rounded-[14px]" />
            <Skeleton className="h-60 rounded-[14px]" />
            <Skeleton className="h-60 rounded-[14px]" />
          </div>
        </div>
      </AppShell>
    );
  }
  const current = clinic.plan === 'PRO' || clinic.plan === 'ULTRA' ? clinic.plan : 'BASIC';
  const ent = PLAN_ENTITLEMENTS[current];
  const renews = clinic.renewsAt
    ? new Date(clinic.renewsAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })
    : 'Not scheduled';
  const upgradeHref = `mailto:hello@tasweekind.com?subject=${encodeURIComponent(
    `QueueForClinic upgrade to Pro — ${clinic.name}`
  )}&body=${encodeURIComponent(`Hello, please upgrade our clinic (${clinic.name}) to the Pro plan.`)}`;

  return (
    <AppShell>
      <div className="mx-auto w-full max-w-3xl space-y-5">
        <div>
          <h1 className="text-[26px] font-semibold tracking-[-0.02em]">Your Plan</h1>
          <p className="mt-1 text-[14px] text-[#615d59]">
            {clinic.name} ({planLabel(current)})
          </p>
        </div>

        <Card surface="white" className="border-l-4 border-l-[#0f766e]">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[20px] font-semibold">{planLabel(current)} Plan</span>
                <Badge variant="success">Current</Badge>
              </div>
              <p className="mt-1 text-[14px] text-[#615d59]">
                ₹{ent.priceMonthlyInr.toLocaleString('en-IN')}/month · 1 doctor · {ent.dailyTokenCap} patients/day
              </p>
              <p className="mt-1 text-[14px] text-[#615d59]">Renews on {renews}</p>
            </div>
            <Sparkles className="h-6 w-6 shrink-0 text-[#0f766e]" />
          </div>
        </Card>

        <div className="grid gap-3 sm:grid-cols-3">
          {PLANS.map((plan) => {
            const e = PLAN_ENTITLEMENTS[plan.key];
            const isCurrent = plan.key === current;
            const isUltra = plan.key === 'ULTRA';
            return (
              <Card key={plan.key} surface="white" className={isCurrent ? 'ring-2 ring-[#0f766e]/40' : undefined}>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[17px] font-semibold">{planLabel(plan.key)}</span>
                  {isCurrent && <Badge variant="success">Current</Badge>}
                  {isUltra && <Badge variant="marigold">Coming Soon</Badge>}
                </div>
                <p className="mt-2 text-[22px] font-semibold">
                  ₹{e.priceMonthlyInr.toLocaleString('en-IN')}
                  <span className="text-[13px] font-normal text-[#615d59]">/month</span>
                </p>
                <ul className="mt-3 space-y-2 text-[13px] text-[#3f3a36]">
                  {plan.features.map((f) => (
                    <li key={f} className="flex gap-2">
                      <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#0f766e]" />
                      <span>{f}</span>
                    </li>
                  ))}
                </ul>
                {plan.key === 'PRO' && current === 'BASIC' ? (
                  <a
                    href={upgradeHref}
                    className="mt-4 flex min-h-[44px] w-full items-center justify-center rounded-full bg-[#0075de] px-4 text-[15px] font-semibold text-white"
                  >
                    Upgrade to Pro
                  </a>
                ) : (
                  <button
                    type="button"
                    disabled
                    className="mt-4 min-h-[44px] w-full rounded-full bg-[#f0efed] px-4 text-[15px] font-semibold text-[#8a8580]"
                  >
                    {isUltra ? 'Coming Soon' : isCurrent ? 'Current Plan' : 'Included in Pro'}
                  </button>
                )}
              </Card>
            );
          })}
        </div>

        <p className="text-[13px] leading-relaxed text-[#615d59]">
          Upgrade is manual: tap Upgrade and we will activate Pro for your clinic after payment. Your queue, patients and
          login stay the same — only the daily limit and reports change.
        </p>
      </div>
    </AppShell>
  );
}
