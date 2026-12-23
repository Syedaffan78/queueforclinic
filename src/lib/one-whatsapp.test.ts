import { describe, it, expect } from 'vitest';
import fs from 'fs';
const read = (p: string) => fs.readFileSync(p, 'utf8');
describe('one Send WhatsApp booking', () => {
  const desk = read('src/app/(shell)/app/desk/page.tsx');
  it('single green button books + sends welcome, payment pills track type', () => {
    expect(desk).toContain('onSubmit={(e) => handleEnqueueBooking(e, true)}');
    expect(desk).toContain("(['CASH', 'UPI', 'CARD'] as const)");
    expect(desk).toContain('Send WhatsApp · ${paymentMethod}');
    expect(desk).not.toContain('Book +');
    expect(desk.match(/Send WhatsApp/g)).toHaveLength(1);
  });
  it('no duplicate welcome below: banner and list are reminder only', () => {
    expect(desk).not.toContain('Send on WhatsApp');
    expect(desk).not.toContain('Thank you for booking');
    expect(desk).not.toContain('WhatsApp not sent');
    expect(desk).toContain("const waLabel = 'WhatsApp Reminder'");
    expect(desk).toContain('Reception is calling you next at');
    expect(desk).toContain('Other patients are on hold. Please come to OPD now');
  });
});
