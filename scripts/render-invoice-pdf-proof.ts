/**
 * Branch proof: render a real invoice PDF end to end (same renderer and
 * UPI-QR step as src/lib/invoice-service.ts) and write it to a file.
 * Usage: npx tsx scripts/render-invoice-pdf-proof.ts [out.pdf]
 * Exits non-zero unless the output starts with %PDF and ends with %%EOF.
 */
import { createHash } from 'node:crypto';
import { writeFileSync } from 'node:fs';
import QRCode from 'qrcode';
import { renderInvoicePdfBuffer } from '../src/lib/invoice-pdf';

async function main() {
  const out = process.argv[2] || 'invoice-proof.pdf';

  const clinic = {
    name: 'Sharma Clinic',
    phone: '9845011223',
    upiId: 'sharmaclinic@okaxis',
    address: 'MG Road, Bengaluru',
    tagline: 'General Physician',
    brandColor: '#0075de',
  };
  const invoiceNo = 'SHAR-20261223-00001';
  const total = 500;

  const upiUri = `upi://pay?pa=${encodeURIComponent(clinic.upiId)}&pn=${encodeURIComponent(
    clinic.name
  )}&am=${total}&cu=INR&tn=${encodeURIComponent(invoiceNo)}`;
  const qrDataUrl = await QRCode.toDataURL(upiUri, { margin: 1, width: 160 });

  const buffer = await renderInvoicePdfBuffer({
    invoiceNo,
    createdAt: new Date().toISOString(),
    status: 'UNPAID',
    paymentMethod: null,
    paymentRef: '',
    source: 'DESK',
    subtotal: total,
    discount: 0,
    total,
    items: [{ label: 'OPD Consultation — Dr Sharma', qty: 1, rate: total }],
    clinic,
    patient: { name: 'Aarav Kumar', mrn: 'MRN-00001', phone: '9845011223' },
    tokenInfo: { tokenNumber: 1, shift: 'Morning', doctorName: 'Dr Sharma' },
    qrDataUrl,
  });

  const head = buffer.subarray(0, 4).toString('latin1');
  const tail = buffer.subarray(-32).toString('latin1');
  if (head !== '%PDF' || !tail.includes('%%EOF') || buffer.length < 1000) {
    console.error(`FAIL: not a real PDF (head=${JSON.stringify(head)} bytes=${buffer.length})`);
    process.exit(1);
  }

  writeFileSync(out, buffer);
  console.log(
    `OK ${out} head=${head} bytes=${buffer.length} sha256=${createHash('sha256').update(buffer).digest('hex')}`
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
