import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
const read=(p:string)=>readFileSync(new URL(p,import.meta.url),'utf8');
describe('welcome email crash fix',()=>{
 it('no pdf attachment path',()=>{const s=read('./email.ts');expect(s).not.toContain('subscription-pdf');expect(s).not.toContain('attachments');expect(s).not.toContain('invoice PDF is attached');});
 it('clinic creation awaits both and reports',()=>{const s=read('../app/api/superadmin/clinics/route.ts');expect(s).toContain('await Promise.allSettled([sendWelcomeEmail');expect(s).toContain('emailSent');expect(s).not.toContain('void Promise.all([sendWelcomeEmail');});
 it('reception change awaits and reports',()=>{const s=read('../app/api/settings/route.ts');expect(s).toContain('await sendWelcomeEmail');expect(s).toContain('emailSent: emailResult.sent');});
});
