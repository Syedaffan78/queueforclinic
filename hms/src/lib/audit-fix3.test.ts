import { describe, expect, it } from 'vitest';
import fs from 'fs';
import { currentShiftForClinic, DEFAULT_SHIFT_TIMINGS } from './domain';
const read=(f:string)=>fs.readFileSync(f,'utf8');
describe('audit fix 2/3/5',()=>{
 it('auto shift IST both screens same hook',()=>{
  expect(currentShiftForClinic(DEFAULT_SHIFT_TIMINGS,new Date('2026-12-23T04:00:00Z'))).toBe('Morning'); // 09:30 IST
  expect(currentShiftForClinic(DEFAULT_SHIFT_TIMINGS,new Date('2026-12-23T12:00:00Z'))).toBe('Evening'); // 17:30 IST
  expect(currentShiftForClinic({Morning:{start:'09:00',end:'13:00',enabled:true},Evening:{start:'17:00',end:'20:00',enabled:false}},new Date('2026-12-23T14:00:00Z'))).toBe('Morning');
  for(const f of ['src/app/(shell)/app/desk/page.tsx','src/app/(shell)/app/doctor/page.tsx']){expect(read(f)).toContain('useAutoShift');expect(read(f)).not.toContain("useState<'Morning' | 'Evening'>('Morning')");}
 });
 it('logo out of poll, cached endpoint',()=>{
  const q=read('src/app/api/public/queue/route.ts');expect(q).toContain('/api/public/clinic-logo?slug=');expect(q).not.toContain('logoUrl: clinic.logoUrl,');
  const logo=read('src/app/api/public/clinic-logo/route.ts');expect(logo).toContain('ETag');expect(logo).toContain('max-age=3600');expect(logo).toContain('304');
 });
 it('paused patient page + gated deduped renewal cron',()=>{
  expect(read('src/app/api/public/queue/route.ts')).toContain('clinicPaused: true');
  const track=read('src/app/(shell)/track/[slug]/page.tsx');
  expect(track).toContain('Clinic queue is');
  expect(track).toContain('Please call reception for help.');
  // Paused page keeps the patient/completed shell: hospital top bar with
  // logo or default illustration, OPD timings, theme colours, call capsule.
  expect(track).toContain('data.clinic.opdHours');
  expect(track).toContain('color-token-mint');
  expect(track).toContain('color-token-green');
  const cron=read('src/app/api/cron/renewal-reminders/route.ts');expect(cron).toContain('CRON_SECRET');expect(cron).toContain('isRenewalReminderEmailEnabled');expect(cron).toContain('RENEWAL_REMINDER_EMAIL');expect(cron).toContain('dedupeKey');
  expect(read('vercel.json')).toContain('/api/cron/renewal-reminders');
 });
});
