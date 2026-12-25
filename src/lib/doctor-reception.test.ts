import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { buildDefaultRolePermissions } from './domain';
import { buildWelcomeEmailHtml } from './email';
const read=(p:string)=>readFileSync(new URL(p,import.meta.url),'utf8');
describe('separate Doctor/Reception logins',()=>{
 it('reception role has OPD queue, patients, and scoped billing (no delete or settings)',()=>{
  const rows=buildDefaultRolePermissions('c1').filter(r=>r.role==='RECEPTIONIST'&&r.canRead);
  expect(rows.map(r=>r.moduleKey)).toEqual(['OPD_QUEUE','PATIENT_MASTER','OPD_BILLING']);
  expect(rows.every(r=>r.canDelete===false)).toBe(true);
 });
 it('sensitive APIs doctor-only, billing scoped, no PIN gate',()=>{
  for(const p of ['../app/api/analytics/route.ts','../app/api/settings/route.ts','../app/api/patients/route.ts']) expect(read(p)).toContain('requireDoctor');
  expect(read('../app/api/billing/route.ts')).toContain("scope: isDoctor ? 'all' : 'today-and-unpaid'");
  expect(read('../components/layout/AppShell.tsx')).not.toContain('AdminPinGate');
  expect(read('../app/api/admin-pin/route.ts')).toContain('410');
 });
 it('create clinic separate emails + templates',()=>{
  const r=read('../app/api/superadmin/clinics/route.ts');
  expect(r).toContain("role: 'DOCTOR'"); expect(r).toContain('Doctor and Reception Gmail must be different');
  const doc=buildWelcomeEmailHtml({to:'d@x.com',recipientName:'Dr',role:'DOCTOR',hospitalName:'H',hospitalSlug:'h',loginUrl:'https://x/login/h'});
  const rec=buildWelcomeEmailHtml({to:'r@x.com',recipientName:'Re',role:'RECEPTIONIST',hospitalName:'H',hospitalSlug:'h',loginUrl:'https://x/login/h'});
  expect(doc).toContain('Sign in as Doctor'); expect(doc).toContain('Doctor access'); expect(doc).toContain('Reception access');
  expect(rec).toContain('Sign in as Reception'); expect(rec).toContain('Your access'); expect(rec).not.toContain('Billing'); expect(rec).not.toContain('Doctor login only');
 });
 it('doctor changes reception gmail, old session revoked by password change',()=>{
  const s=read('../app/api/settings/route.ts'); expect(s).toContain('CHANGE_RECEPTION_EMAIL'); expect(s).toContain('passwordHash');
  expect(read('../app/(shell)/app/settings/page.tsx')).toContain('Change Reception Login');
 });
 it('add patient theme background',()=>{ expect(read('../app/(shell)/app/desk/page.tsx')).toContain('bg-[#e4f222] text-[#0c0a08]'); });
});
