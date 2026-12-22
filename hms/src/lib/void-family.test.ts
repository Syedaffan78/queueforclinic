import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const read = (p: string) => readFileSync(new URL(p, import.meta.url), 'utf8');

describe('VOID invoice never asks for money', () => {
  it('PDF QR only for UNPAID/PARTIAL, in service and document', () => {
    const svc = read('./invoice-service.ts');
    expect(svc).toContain("invoice.status === 'UNPAID' || invoice.status === 'PARTIAL'");
    expect(svc).not.toContain("invoice.status !== 'PAID'");
    const pdf = read('./invoice-pdf.tsx');
    expect(pdf).toContain("data.status === 'UNPAID' || data.status === 'PARTIAL'");
    expect(pdf).not.toContain("data.qrDataUrl && data.status !== 'PAID'");
    expect(pdf).toContain("data.status !== 'VOID'");
  });
  it('dashboard unpaid count excludes VOID', () => {
    const dash = read('../app/api/dashboard/route.ts');
    expect(dash).toContain("status: { notIn: ['PAID', 'VOID'] }");
    expect(dash).not.toContain("status: { not: 'PAID' }");
  });
  it('billing offers mark-paid only for UNPAID/PARTIAL and knows VOID', () => {
    const billing = read('../app/(shell)/app/billing/page.tsx');
    expect(billing).toContain("'UNPAID' | 'PARTIAL' | 'PAID' | 'VOID'");
    expect(billing.match(/inv\.status === 'UNPAID' \|\| inv\.status === 'PARTIAL'/g)).toHaveLength(2);
    expect(billing).not.toContain("inv.status !== 'PAID'");
    // server settle already refused VOID; keep it that way
    expect(read('../app/api/billing/route.ts')).toContain("status: { notIn: ['PAID', 'VOID'] }");
  });
  it('payment-intent upgrade cannot revive a VOID invoice', () => {
    expect(read('./payment-intent.ts')).toContain("status: { notIn: ['PAID', 'VOID'] }");
  });
});

describe('family member picker', () => {
  it('lookup returns every family member, health fields doctor-only', () => {
    const lookup = read('../app/api/patients/lookup/route.ts');
    expect(lookup).toContain('db.patient.findMany');
    expect(lookup).not.toContain('findFirst');
    expect(lookup).toContain('patients: safe');
    expect(lookup).toContain('patients: visible');
  });
  it('phone input never auto-fills first of many; picker + new person', () => {
    const input = read('../components/ui/phone-input.tsx');
    expect(input).toContain('list.length === 1');
    expect(input).toContain('Who is this for? Pick one:');
    expect(input).toContain('New person');
    expect(input).toContain('allowNewPerson');
    // family branch clears via null, not first member
    expect(input).toContain('needsPick: list.length > 1');
  });
  it('desk clears health fields on no-pick, new person and name edit', () => {
    const desk = read('../app/(shell)/app/desk/page.tsx');
    expect(desk).toContain('clearHealthFields');
    expect(desk).toContain("setAge(p.age != null ? String(p.age) : '');");
    expect(desk).toContain('handlePatientNameChange');
    expect(desk).toContain('resetSelectionKey={pickerResetKey}');
    expect(desk).not.toContain('if (p.allergies) setAllergies(p.allergies);');
  });
  it('patients page clears age/allergies for a new person', () => {
    const patients = read('../app/(shell)/app/patients/page.tsx');
    expect(patients).toContain("setAllergies(p.allergies ?? '');");
    expect(patients).toContain('meta?.newPerson');
  });
  it('billing picker has no new-person option (needs existing patient)', () => {
    expect(read('../app/(shell)/app/billing/page.tsx')).toContain('allowNewPerson={false}');
  });
});
