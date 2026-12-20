import { NextRequest, NextResponse } from 'next/server';
import { requireTenantSession } from '@/lib/guard';
import { requireAdminPin } from '@/lib/admin-pin';
import { apiError } from '@/lib/http';
import { generateInvoicePdfById } from '@/lib/invoice-service';
import { verifyInvoicePublicAccess } from '@/lib/whatsapp';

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
      const session = await requireTenantSession('OPD_BILLING', 'canRead');
      clinicId = session.clinicId; await requireAdminPin(req, clinicId);
    }

    const pdf = await generateInvoicePdfById(invoiceId, clinicId);
    if (!pdf) {
      return NextResponse.json({ error: 'Invoice not found' }, { status: 404 });
    }

    const safeFilename = pdf.invoiceNo.replace(/[^A-Za-z0-9._-]/g, '_') || 'invoice';
    return new NextResponse(new Uint8Array(pdf.buffer), {
      status: 200,
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition': `inline; filename="${safeFilename}.pdf"`,
        'Cache-Control': 'private, no-store',
      },
    });
  } catch (err) {
    return apiError(err);
  }
}
