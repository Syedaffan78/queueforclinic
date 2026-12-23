import {describe,it,expect} from 'vitest';import fs from 'fs';
const read=(p:string)=>fs.readFileSync(p,'utf8');
describe('revisit + direct whatsapp',()=>{
 it('small Revisit label under number, no long returning box',()=>{const s=read('src/components/ui/phone-input.tsx');expect(s).toContain('>Revisit</span>');expect(s).not.toContain('Returning Patient');});
 it('queue api marks repeat token revisit only',()=>{const s=read('src/app/api/queue/route.ts');expect(s).toContain('isRevisit: t.createdAt.getTime() >');expect(s).toContain('groupBy');});
 it('desk list revisit label + direct Send WhatsApp one tap',()=>{const s=read('src/app/(shell)/app/desk/page.tsx');expect(s).toContain('t.patient.isRevisit');expect(s).toContain('handleEnqueueBooking(e, true)');expect(s).toContain("window.open('about:blank', '_blank')");expect(s).toContain('win.location.href = waUrl');expect(s).toContain('Send WhatsApp');});
});
