import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { capPhoneInput, isValidPhone10, trackTokenView } from './domain';
import { renderInvoicePdfBuffer } from './invoice-pdf';
import { TRACK_STRINGS } from './track-i18n';

const read = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8');

describe('fix-batch2 phone hard cap', () => {
  it('typing extra digits never slides/replaces', () => {
    expect(capPhoneInput('9845011223')).toBe('9845011223');
    expect(capPhoneInput('98450112234')).toBe('9845011223');
    expect(capPhoneInput('984501122345678')).toBe('9845011223');
  });
  it('paste +91 / 0 prefix still works, cursor edit values pass through', () => {
    expect(capPhoneInput('+91 98450 11223')).toBe('9845011223');
    expect(capPhoneInput('09845011223')).toBe('9845011223');
    expect(capPhoneInput('984501122')).toBe('984501122');
    expect(isValidPhone10('5845011223')).toBe(false);
    expect(isValidPhone10('9845011223')).toBe(true);
  });
  it('phone input maxLength 10', () => {
    const c = read('../components/ui/phone-input.tsx');
    expect(c).toContain('maxLength={10}');
    expect(c).toContain('capPhoneInput');
  });
});

describe('fix-batch2 track expiry', () => {
  const tokens = [
    { t: 1, s: 'DONE' }, { t: 2, s: 'CANCELLED' }, { t: 3, s: 'SKIPPED' }, { t: 4, s: 'WAITING' },
  ];
  it('done/cancelled/skipped distinct', () => {
    expect(trackTokenView(1, tokens, null, 1).state).toBe('done');
    expect(trackTokenView(2, tokens, null, 1).state).toBe('cancelled');
    expect(trackTokenView(3, tokens, null, 1).state).toBe('skipped');
    expect(trackTokenView(99, tokens, null, 1).state).toBe('not-found');
  });
  it('no shift toggle, expired screen, all languages have strings', () => {
    const page = read('../app/(shell)/track/[slug]/page.tsx');
    expect(page).not.toContain('setShift');
    expect(page).toContain('t.metDoctor');
    expect(page).toContain('whitespace-normal break-words');
    for (const s of Object.values(TRACK_STRINGS)) {
      expect(s.metDoctor.length).toBeGreaterThan(3);
      expect(s.metDoctorSub.length).toBeGreaterThan(3);
      expect(s.tokenCancelled.length).toBeGreaterThan(3);
    }
    expect(TRACK_STRINGS.en.metDoctor).toBe('You have met the doctor');
    expect(TRACK_STRINGS.en.metDoctorSub).toContain('Get well soon');
    expect(TRACK_STRINGS.en.metDoctorSub).toContain('expired');
  });
});

describe('fix-batch2 fee + desk UI', () => {
  it('fee editable via Doctor-only settings, validated int >=0, fee 0 respected', () => {
    const api = read('../app/api/settings/route.ts');
    expect(api).toContain("kind: z.literal('UPDATE_DOCTOR_FEE')");
    expect(api).toContain('consultationFee: z.number().int().min(0).max(50000)');
    expect(api).toContain('requireDoctor');
    expect(read('../app/(shell)/app/settings/page.tsx')).toContain('Save Fee');
    expect(read('./queue.ts')).toContain('doctor.consultationFee ?? 500');
    expect(read('../app/(shell)/app/desk/page.tsx')).toContain('activeDoc?.consultationFee ?? 500');
  });
  it('shift modal fits, actions stacked labelled', () => {
    const desk = read('../app/(shell)/app/desk/page.tsx');
    expect(desk).toContain('w-[calc(100vw-2rem)] max-w-md overflow-x-hidden');
    expect(desk).toContain('min-w-0 max-w-full px-2');
    expect(desk).toContain('flex flex-col items-end gap-1.5');
    expect(desk).toContain('flex-wrap items-center justify-end gap-1.5');
    expect(desk).toContain('> Hold');
    expect(desk).not.toContain('text-right space-x-1');
  });
});

describe('fix-batch2 invoice pdf', () => {
  const base = {
    invoiceNo: 'INV-1', createdAt: new Date().toISOString(), status: 'PAID', paymentMethod: 'CASH',
    subtotal: 300, discount: 0, total: 300,
    items: [{ label: 'OPD Consultation', qty: 1, rate: 300 }],
    clinic: { name: 'Test Clinic', phone: '9845011223', upiId: '', brandColor: 'bad' },
    patient: { name: 'Patient', mrn: 'P1', phone: '9845011223' },
    tokenInfo: { tokenNumber: 1, shift: 'Morning', doctorName: 'Dr X' },
  };
  it('renders %PDF, bad logo/rate data never crashes', async () => {
    const ok = await renderInvoicePdfBuffer(base as never);
    expect(ok.subarray(0, 4).toString()).toBe('%PDF');
    const bad = await renderInvoicePdfBuffer({
      ...base,
      items: [{ label: 'X', qty: 'a', rate: '300' }],
      clinic: { ...base.clinic, logoUrl: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8Xw8AAwMCAO+ip1sAAAAASUVORK5CYII=' },
    } as never);
    expect(bad.subarray(0, 4).toString()).toBe('%PDF');
    const webp = await renderInvoicePdfBuffer({
      ...base, clinic: { ...base.clinic, logoUrl: 'data:image/webp;base64,UklGRiIAAABXRUJQVlA4IBYAAAAwAQCdASoBAAEADsD+JaQAA3AAAAAA' },
    } as never);
    expect(webp.subarray(0, 4).toString()).toBe('%PDF');
  });
  it('friendly html error, no raw json for browser', () => {
    const route = read('../app/api/billing/[invoiceId]/pdf/route.ts');
    expect(route).toContain('Invoice unavailable');
    expect(route).toContain('Doctor login required');
  });
});

import { buildBookingWhatsAppPayload, buildReminderWhatsAppPayload } from './whatsapp';
describe('whatsapp reminder second message', () => {
  const p = { clinicName:'Sharma Clinic', clinicSlug:'sharma', countryCode:'91', patientName:'Aarav', patientPhone:'9845011223', doctorName:'Dr X', doctorId:'d1', tokenNumber:4, shift:'Morning', dateKey:'2026-12-21', baseUrl:'https://x.example' };
  it('first exact 4 lines, reminder different you-are-next', () => {
    const first = buildBookingWhatsAppPayload(p);
    expect(first.messageText.split('\n')).toHaveLength(4);
    expect(first.messageText.startsWith('Thank you for visiting Sharma Clinic')).toBe(true);
    expect(first.reminderMessageText).toContain('Reminder from Sharma Clinic: your token is in the queue.');
    expect(buildReminderWhatsAppPayload({ ...p, context: 'called-next', othersOnHold: true }).messageText).toContain('Reception is calling you next at Sharma Clinic. Other patients are on hold. Please come to OPD now, or your token may be put on hold.');
    expect(first.reminderMessageText).toContain('Name: Aarav'); expect(first.reminderMessageText).toContain('Token: #004');
    expect(first.reminderMessageText).toContain(first.trackUrl); expect(first.reminderMessageText).not.toContain('Thank you for booking');
    expect(decodeURIComponent(first.reminderWhatsappUrl)).not.toContain('calling you next');
    expect(buildReminderWhatsAppPayload(p).messageText).toContain('Link: https://x.example/track/sharma?token=4&dt=2026-12-21&shift=Morning&doctorId=d1');
  });
  it('desk list reminder only, no duplicate welcome', () => {
    const desk = read('../app/(shell)/app/desk/page.tsx');
    expect(desk).toContain("'WhatsApp Reminder'"); expect(desk).not.toContain('WhatsApp: You Are Next');
    expect(desk).not.toContain('Send on WhatsApp');
    expect(desk).toContain('&dt=${data?.dateKey'); // desk WhatsApp link carries dt
  });
});
