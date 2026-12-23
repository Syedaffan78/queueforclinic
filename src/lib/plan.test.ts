import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { PLAN_ENTITLEMENTS, dailyLimitMessage, hasReportsPlan, planEntitlements, planLabel } from './domain';

const read = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8');

describe('plan entitlements (Syed 2026-12-21)', () => {
  it('Basic: 1 doctor, 70/day, no billing module, no reports', () => {
    expect(PLAN_ENTITLEMENTS.BASIC).toMatchObject({ priceMonthlyInr: 2499, maxDoctors: 1, dailyTokenCap: 70 });
    expect(PLAN_ENTITLEMENTS.BASIC.defaultModules).not.toContain('OPD_BILLING');
    expect(hasReportsPlan('BASIC')).toBe(false);
  });
  it('Pro: 1 doctor, 150/day, reports/billing', () => {
    expect(PLAN_ENTITLEMENTS.PRO).toMatchObject({ priceMonthlyInr: 4999, maxDoctors: 1, dailyTokenCap: 150 });
    expect(PLAN_ENTITLEMENTS.PRO.defaultModules).toContain('OPD_BILLING');
    expect(hasReportsPlan('PRO')).toBe(true);
  });
  it('Ultra coming soon pricing/cap kept', () => {
    expect(PLAN_ENTITLEMENTS.ULTRA).toMatchObject({ priceMonthlyInr: 8999, dailyTokenCap: 400 });
  });
  it('labels and effective entitlements ignore stale stored caps', () => {
    expect(planLabel('BASIC')).toBe('Basic');
    expect(planLabel('PRO')).toBe('Pro');
    expect(planLabel('ULTRA')).toBe('Ultra');
    expect(planEntitlements('BASIC').dailyTokenCap).toBe(70);
    expect(planEntitlements('PRO').maxDoctors).toBe(1);
    expect(planEntitlements(null).dailyTokenCap).toBe(70);
  });
  it('71st/151st limit message names plan, cap and upgrade', () => {
    expect(dailyLimitMessage('BASIC')).toContain('70 patients per day');
    expect(dailyLimitMessage('BASIC')).toContain('Upgrade');
    expect(dailyLimitMessage('PRO')).toContain('150 patients per day');
  });
  it('server blocks Basic reports/billing/analytics/invoice/dashboard revenue', () => {
    for (const f of ['../app/api/analytics/route.ts', '../app/api/billing/route.ts', '../app/api/billing/[invoiceId]/pdf/route.ts']) {
      expect(read(f)).toContain('requireReportsPlan');
    }
    expect(read('../app/api/billing/route.ts').match(/requireReportsPlan\(clinicId\)/g)).toHaveLength(3);
    expect(read('../app/api/dashboard/route.ts')).toContain('hasReportsPlan(clinic.plan)');
    expect(read('../lib/queue.ts')).toContain("'DAILY_LIMIT_EXCEEDED'");
    expect(read('../lib/queue.ts')).toContain('planEntitlements(clinic.plan).dailyTokenCap');
  });
  it('nav: Your Plan present, Billing/Analytics gated, plan badge beside hospital name', () => {
    const shell = read('../components/layout/AppShell.tsx');
    expect(shell).toContain("label: 'Your Plan'");
    expect(shell).toContain('planLabel(data.clinic.plan)');
    const perms = read('./use-permissions.ts');
    const routePerms = JSON.parse(read('./route-permissions.json'));
    const byPath = new Map(routePerms.routes.map((r: { path: string; moduleKey: string | null; requiresReportsPlan: boolean }) => [r.path, r]));
    expect(perms).toContain('route-permissions.json');
    expect(perms).toContain('rule.requiresReportsPlan && !hasReportsPlan(query.data?.clinic?.plan)');
    expect(byPath.get('/app/billing')).toMatchObject({ moduleKey: 'OPD_BILLING', requiresReportsPlan: true });
    expect(byPath.get('/app/analytics')).toMatchObject({ moduleKey: 'OPD_QUEUE', requiresReportsPlan: true });
    expect(byPath.has('/app/plan')).toBe(true);
  });
  it('Your Plan page: current, renewal, other plans, manual upgrade, Ultra coming soon', () => {
    const page = read('../app/(shell)/app/plan/page.tsx');
    for (const t of ['Your Plan', 'Renews on', '70 patients/day', '150 patients/day', 'Upgrade to Pro', 'Coming Soon', 'Upgrade is manual', 'hello@tasweekind.com']) {
      expect(page).toContain(t);
    }
    // responsive: single column mobile, 3-col sm+, wrapping header
    expect(page).toContain('grid gap-3 sm:grid-cols-3');
    expect(page).toContain('flex flex-wrap');
    expect(page).toContain('min-h-[44px]');
  });
  it('desk limit failure shows Upgrade button to Your Plan', () => {
    const desk = read('../app/(shell)/app/desk/page.tsx');
    expect(desk).toContain("j.errorCode === 'DAILY_LIMIT_EXCEEDED'");
    expect(desk).toContain('href="/app/plan"');
    expect(desk).toContain('>Upgrade</a>');
  });
});
