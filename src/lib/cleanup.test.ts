import {describe,it,expect} from 'vitest';import fs from 'node:fs';
describe('cleanup',()=>{
 it('whatsapp inbound gated Ultra cloud only',()=>{expect(fs.readFileSync('src/app/api/whatsapp/route.ts','utf8')).toContain('isCloudApiEnabled(clinic)');});
 it('no SSE stream routes/events/bridge card',()=>{for(const p of ['src/app/api/queue/stream/route.ts','src/app/api/public/queue/stream/route.ts','src/lib/events.ts','src/components/whatsapp/WhatsAppBridgeCard.tsx'])expect(fs.existsSync(p)).toBe(false);expect(fs.readFileSync('src/lib/use-queue-stream.ts','utf8')).not.toContain('EventSource');});
});
