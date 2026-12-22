import { describe, expect, it } from 'vitest';
import fs from 'fs';
import { loginUrlFor401 } from './fetch-json';
import { renderInvoicePdfBuffer } from './invoice-pdf';

const read = (f: string) => fs.readFileSync(f, 'utf8');
const desk = () => read('src/app/(shell)/app/desk/page.tsx');
const doctor = () => read('src/app/(shell)/app/doctor/page.tsx');
const billing = () => read('src/app/(shell)/app/billing/page.tsx');

describe('audit-fix4 item 1 payment', () => {
  it('Unpaid default everywhere, Cash/UPI/Card chips, UTR optional, undo paid', () => {
    expect(desk()).toContain("useState<'PAID' | 'UNPAID'>('UNPAID')");
    expect(desk()).toContain("{ label: 'Unpaid', method: null }");
    expect(desk()).toContain("{ label: 'Cash', method: 'CASH' }");
    expect(desk()).toContain("{ label: 'Card', method: 'CARD' }");
    expect(desk()).toContain('UTR / payment reference (optional)');
    expect(desk()).toContain('Undo paid');
    expect(read('src/app/api/queue/route.ts')).toContain("paymentStatus: d.paymentStatus ?? 'UNPAID'");
    expect(read('src/lib/queue.ts')).toContain("paymentStatus = 'UNPAID'");
    // UTR stored only for paid UPI/Card, never required
    expect(read('src/lib/queue.ts')).toContain(
      "paymentStatus === 'PAID' && (paymentMethod === 'UPI' || paymentMethod === 'CARD')"
    );
    const q = read('src/app/api/queue/route.ts');
    expect(q).toContain("'MARK_PAID'");
    expect(q).toContain("'UNDO_PAID'");
    expect(q).toContain("data: { status: 'UNPAID', paymentMethod: null, paymentRef: '', paidAt: null }");
    const b = read('src/app/api/billing/route.ts');
    expect(b).toContain('undoPaid');
    expect(b).toContain('INVOICE_UNPAID');
    expect(billing()).toContain('Undo paid');
    expect(billing()).toContain("paymentMethod: 'CARD'");
  });
});

describe('audit-fix4 items 2/20/21 lookup + phone + family', () => {
  it('lookup never clears typed name', () => {
    const d = desk();
    expect(d).toContain('never clear a typed name');
    expect(d).toContain('Name typed by hand wins');
    expect(d).not.toContain("if (meta?.cleared || (meta?.newPerson && !meta.keepName)) setPatientName('')");
    expect(d).toContain('if (typedIsPick) setPatientName(\'\')');
  });
  it('one phone error: inline only, form error only when empty', () => {
    const d = desk();
    expect(d).toContain("if (!patientPhone) setFormError('Enter the patient mobile number.')");
    expect(d).not.toContain("setFormError('Please enter a valid Indian mobile number");
    expect(read('src/components/ui/phone-input.tsx')).toContain(
      'Enter a valid Indian mobile number (10 digits starting 6, 7, 8 or 9).'
    );
  });
  it('family pick feedback: selected / new person / not found', () => {
    const ph = read('src/components/ui/phone-input.tsx');
    expect(ph).toContain('Selected: ${selected.name}');
    expect(ph).toContain('New person selected');
    expect(ph).toContain('Who is this for? Pick one:');
    expect(ph).toContain('No patient on this number yet');
    expect(ph).toContain('No registered patient on this number.');
  });
});

describe('audit-fix4 item 3 Mark Done always while SERVING', () => {
  it('desk + doctor, top card and row, no waiting/on-hold condition', () => {
    expect(desk()).not.toContain('waiting.length===0 && onHold.length===0');
    expect(desk()).toContain("t.status === 'SERVING'");
    expect(desk().match(/Mark Done/g)?.length).toBeGreaterThanOrEqual(3);
    expect(doctor()).toContain("t.status === 'SERVING'");
    expect(doctor().match(/Mark Done/g)?.length).toBeGreaterThanOrEqual(2);
  });
});

describe('audit-fix4 item 8 permission matrix enforcement', () => {
  it('settings matrix syncs seeded per-user rows the guard prefers', () => {
    const s = read('src/app/api/settings/route.ts');
    expect(s).toContain('tx.userPermission.updateMany');
    expect(s).toContain('matrix toggles never apply');
    // shift timings gated by matrix SETTINGS canUpdate, not doctor-only
    expect(s).toContain("const { clinicId } = await requireTenantSession('SETTINGS', 'canUpdate');");
    const g = read('src/lib/guard.ts');
    expect(g).not.toContain("role!=='RECEPTIONIST' || m.moduleKey==='OPD_QUEUE'");
    expect(g).toContain('const userPerm = dbUser.userPermissions?.[0];');
  });
});

describe('audit-fix4 item 12 401 redirect login return', () => {
  it('login url keeps app path + search, rejects others', () => {
    expect(loginUrlFor401('/app/desk', '?shift=Evening')).toBe(
      '/login?callbackUrl=%2Fapp%2Fdesk%3Fshift%3DEvening'
    );
    expect(loginUrlFor401('/superadmin')).toBe('/login?callbackUrl=%2Fsuperadmin');
    expect(loginUrlFor401('/track/x')).toBe('/login?callbackUrl=%2Fapp%2Fdashboard');
    expect(read('src/lib/fetch-json.ts')).toContain('redirectToLoginOn401(res.status)');
    expect(read('src/lib/use-permissions.ts')).toContain('redirectToLoginOn401(res.status)');
    expect(read('src/middleware.ts')).toContain('pathname + req.nextUrl.search');
    const login = read('public/login-assets/login.js');
    expect(login).toContain("get('callbackUrl')");
    expect(login).toContain('? callbackUrl');
  });
});

describe('audit-fix4 item 4 invoice PDF render', () => {
  const base = {
    invoiceNo: 'INV-1',
    createdAt: new Date().toISOString(),
    status: 'PAID',
    paymentMethod: 'UPI',
    paymentRef: '123456789012',
    subtotal: 500,
    discount: 0,
    total: 500,
    items: [{ label: 'OPD Consultation — Dr X', qty: 1, rate: 500 }],
    clinic: { name: 'Test Clinic', phone: '9845011223', upiId: 'clinic@okaxis' },
    patient: { name: 'Patient', mrn: 'MRN-00001', phone: '9845011223' },
    tokenInfo: { tokenNumber: 1, shift: 'Morning', doctorName: 'Dr X' },
  };
  it('renders %PDF: paid+UTR, unpaid+QR, unicode names, many items, empty items', async () => {
    for (const data of [
      base,
      { ...base, status: 'UNPAID', paymentMethod: null, paymentRef: '', qrDataUrl: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8Xw8AAwMCAO+ip1sAAAAASUVORK5CYII=' },
      { ...base, clinic: { ...base.clinic, name: 'शर्मा क्लिनिक' }, patient: { ...base.patient, name: 'आरव कुमार ₹' } },
      { ...base, items: Array.from({ length: 40 }, (_, i) => ({ label: `Item ${i} ${'long '.repeat(8)}`, qty: 1, rate: 10 })) },
      { ...base, items: [] },
    ]) {
      const buf = await renderInvoicePdfBuffer(data as never);
      expect(buf.subarray(0, 4).toString()).toBe('%PDF');
      expect(buf.length).toBeGreaterThan(1000);
    }
  }, 30000);
});

describe('audit-fix4 items 5/24 profile save + billing new invoice', () => {
  it('clinic profile Save button visible, validated, typed edits kept', () => {
    const s = read('src/app/(shell)/app/settings/page.tsx');
    expect(s).toContain('Save Profile');
    expect(s).not.toContain('{false && (\n                  <div className="flex items-center gap-3 pt-1">');
    expect(s).toContain('Clinic profile saved');
    expect(s).toContain('clinicFormInit');
    expect(read('src/app/api/settings/route.ts')).toContain('isValidPhone10(v)');
  });
  it('billing new invoice states, refresh, label, total, unpaid default', () => {
    const b = billing();
    expect(b).toContain('<SheetTitle>New Invoice</SheetTitle>');
    expect(b).toContain("'Pick a patient first'");
    expect(b).toContain("'Add an item first'");
    expect(b).toContain('Create Invoice · ₹${invoiceTotal}');
    expect(b).toContain("useState<'CASH' | 'UPI' | 'CARD' | null>(null)");
    expect(b).toContain("await qc.invalidateQueries({ queryKey: ['billing'] })");
    expect(b).toContain("await qc.refetchQueries({ queryKey: ['billing'] })");
    expect(b).toContain('Selected: {selectedPatient.name}');
  });
});

describe('audit-fix4 contact endpoint + payment hardening', () => {
  it('POST /api/contact validates, caps message 1500, Indian phone, rate-limit, Resend', () => {
    const c = read('src/app/api/contact/route.ts');
    expect(c).toContain('export async function POST');
    expect(c).toContain('.max(1500');
    expect(c).toContain('isValidPhone10(v)');
    expect(c).toContain('checkSharedRateLimit(`contact:${ip}`');
    expect(c).toContain("const CONTACT_TO = 'hello@tasweekind.com'");
    expect(c).toContain('new Resend(apiKey)');
    expect(c).toContain('status: 201');
    expect(c).toContain('status: 429');
    expect(c).toContain('status: 400');
  });
  it('UTR validated, duplicate 409, cleared for Cash/Unpaid; Basic sees status only', () => {
    const q = read('src/lib/queue.ts');
    expect(q).toContain('isValidPaymentRef(paymentMethod, cleanRef)');
    expect(q).toContain('has already been used for another booking');
    expect(q).toContain('409');
    const api = read('src/app/api/queue/route.ts');
    expect(api).toContain('{ status: t.invoice.status, paymentMethod: t.invoice.paymentMethod }');
    expect(api).toContain('paymentRef: d.paymentRef');
    const b = read('src/app/api/billing/route.ts');
    expect(b).toContain("method === 'UPI' || method === 'CARD' ? (raw ?? '').trim() : ''");
  });
});
