import { NextRequest, NextResponse } from 'next/server';
import { AuthError, requireTenantSession, requireDoctor } from '@/lib/guard';
import { db } from '@/lib/db';
import { hasReportsPlan } from '@/lib/domain';
import { apiError } from '@/lib/http';
import { generateInvoicePdfById } from '@/lib/invoice-service';
import { verifyInvoicePublicAccess } from '@/lib/whatsapp';

const BILLING_PLAN_DISABLED_MSG = "Billing is not enabled on this clinic's plan";

async function assertBillingEnabled(clinicId: string) {
  const [clinic, billingMod] = await Promise.all([
    db.clinic.findUnique({ where: { id: clinicId }, select: { plan: true } }),
    db.clinicModule.findUnique({
      where: { clinicId_moduleKey: { clinicId, moduleKey: 'OPD_BILLING' } },
      select: { enabled: true },
    }),
  ]);
  if (!hasReportsPlan(clinic?.plan) || !billingMod?.enabled) {
    throw new AuthError(BILLING_PLAN_DISABLED_MSG, 403);
  }
}

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ invoiceId: string }> }
) {
  try {
    const { invoiceId } = await context.params;
    const sig = req.nextUrl.searchParams.get('sig') || '';
    const isPublicSigned = verifyInvoicePublicAccess(invoiceId, sig);

    let clinicId: string | undefined;
    if (!isPublicSigned) {
      const session = await requireTenantSession();
      clinicId = session.clinicId;
      await assertBillingEnabled(clinicId);
      requireDoctor(session.user);
    } else {
      const invClinic = await db.invoice.findUnique({ where: { id: invoiceId }, select: { clinicId: true } });
      if (invClinic) await assertBillingEnabled(invClinic.clinicId);
    }

    const pdf = await generateInvoicePdfById(invoiceId, clinicId);
    if (!pdf) {
      return NextResponse.json({ error: 'Invoice not found' }, { status: 404 });
    }

    const safeFilename = pdf.invoiceNo.replace(/[^A-Za-z0-9._-]/g, '_') || 'invoice';
    // Exact byte view: pdf.buffer may be a pooled Buffer slice, and
    // new Uint8Array(buffer) would ship pool junk before %PDF.
    const bytes = new Uint8Array(pdf.buffer.buffer, pdf.buffer.byteOffset, pdf.buffer.byteLength);
    return new NextResponse(bytes as BodyInit, {
      status: 200,
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition': `inline; filename="${safeFilename}.pdf"`,
        'Cache-Control': 'private, no-store',
      },
    });
  } catch (err) {
    if ((req.headers.get('accept') || '').includes('text/html')) {
      const status = err && typeof err === 'object' && 'status' in err ? Number((err as { status: unknown }).status) || 500 : 500;
      const errMsg = err instanceof Error ? err.message : '';
      const msg = status === 403
        ? (errMsg === BILLING_PLAN_DISABLED_MSG ? BILLING_PLAN_DISABLED_MSG : 'Doctor login required to open this invoice.')
        : 'Invoice could not be opened. Please go back and try again, or ask reception for help.';
      return new NextResponse(
        `<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><body style="font-family:system-ui;padding:32px 20px;text-align:center;color:#111"><h1 style="font-size:22px">Invoice unavailable</h1><p style="color:#555">${msg}</p><p><a href="javascript:history.back()" style="color:#0075de;font-weight:600">Go back</a></p></body>`,
        { status, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'private, no-store' } }
      );
    }
    return apiError(err);
  }
}
