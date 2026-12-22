import { describe, it, expect } from 'vitest';
import fs from 'fs';
const read = (p: string) => fs.readFileSync(p, 'utf8');
describe('one Send WhatsApp booking', () => {
  const desk = read('src/app/(shell)/app/desk/page.tsx');
  it('single green button books + sends welcome, payment pills track type', () => {
    expect(desk).toContain('onSubmit={(e) => handleEnqueueBooking(e, true)}');
    expect(desk).toContain("{ label: 'Unpaid', method: null }");
    expect(desk).toContain("{ label: 'Cash', method: 'CASH' }");
    expect(desk).toContain("paymentStatus === 'PAID' ? paymentMethod : 'Unpaid'");
    expect(desk).not.toContain('Book +');
    expect(desk.match(/Send WhatsApp/g)).toHaveLength(3); // top button + list recovery + banner hint
  });
  it('list: welcome recovery only if unsent, reminder after sent, hidden serving/done', () => {
    expect(desk).not.toContain('Send on WhatsApp');
    expect(desk).not.toContain('Thank you for booking');
    expect(desk).toContain('waActionForToken(t.status, waSentIds.has(t.id))');
    expect(desk).toContain("waAction === 'welcome' ? 'Send WhatsApp' : 'WhatsApp Reminder'");
    expect(desk).toContain('reminderContextFor(t.status, waiting[0]?.id === t.id)');
  });
});
