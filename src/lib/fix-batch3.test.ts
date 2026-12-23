import {describe,it,expect} from 'vitest';import fs from 'fs';
const read=(p:string)=>fs.readFileSync(p,'utf8');
describe('fix batch3',()=>{
 it('patient top call removed, serving stacks',()=>{const s=read('src/app/(shell)/track/[slug]/page.tsx');expect(s.match(/tel:/g)?.length).toBe(1);expect(s).toContain('truncate text-[10px]');});
 it('desk Mark Done always while serving, serving no wa, banner clear, new token welcome',()=>{const s=read('src/app/(shell)/app/desk/page.tsx');expect(s).not.toContain('waiting.length===0 && onHold.length===0');expect(s).toContain("t.status === 'SERVING'");expect(s).toContain('Mark Done');expect(s).toContain('waActionForToken(t.status');expect(s).toContain('setLastIssued(null)');expect(s).toContain('handleEnqueueBooking(e, true)');});
 it('logo everywhere no QF, superadmin header',()=>{for(const f of ['src/app/page.tsx','src/app/(shell)/track/page.tsx','src/components/ui/error-state.tsx','src/components/layout/AppShell.tsx'])expect(read(f)).not.toContain('QF');const a=read('src/components/layout/AppShell.tsx');expect(a).toContain('isSuperAdmin && \'md:hidden\'');expect(a).toContain('<Power');expect(a).toContain('Super Admin</span>');});
 it('superadmin clear + suggestions',()=>{const s=read('src/app/(shell)/superadmin/page.tsx');expect(s).toContain('INDIA_CITIES');expect(s).toContain('degree-options');expect(s).toContain("setQuick({ name: ''");});
});
