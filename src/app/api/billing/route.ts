import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { PaymentMethod } from '@prisma/client';
import { acquireTxLock, db } from '@/lib/db';
import { dayBoundsUtc, isValidPaymentRef, todayKey } from '@/lib/domain';
import { isDoctorRole, requireReportsPlan, requireTenantSession } from '@/lib/guard';
import { apiError } from '@/lib/http';
import { nextClinicInvoiceNo, QueueError } from '@/lib/queue';

const createInvoiceSchema = z.object({
  patientId: z.string().min(1),
  items: z
    .array(
      z.object({
        label: z.string().trim().min(1).max(120),
        qty: z.number().int().min(1).max(100).default(1),
        rate: z.number().int().min(0).max(1_000_000),
      })
    )
    .min(1)
    .max(50),
  discount: z.number().int().min(0).max(1_000_000).default(0),
  paymentMethod: z.nativeEnum(PaymentMethod).nullable().optional(),
  markPaid: z.boolean().optional(),
  paymentRef: z.string().trim().max(64).optional(),
});

const settleInvoiceSchema = z
  .object({
    invoiceId: z.string().min(1),
    paymentMethod: z.nativeEnum(PaymentMethod).optional(),
    paymentRef: z.string().trim().max(64).optional(),
    undoPaid: z.boolean().optional(),
  })
  .refine((v) => v.undoPaid === true || Boolean(v.paymentMethod), {
    message: 'Pick Cash, UPI or Card, or undo the payment.',
  });

// UTR is optional for UPI/Card, validated when given, cleared for Cash/Unpaid.
function cleanPaymentRef(method: string | null | undefined, raw?: string): string {
  return method === 'UPI' || method === 'CARD' ? (raw ?? '').trim() : '';
}
function assertValidRef(method: string | null | undefined, ref: string) {
  if (ref && (method === 'UPI' || method === 'CARD') && !isValidPaymentRef(method, ref)) {
    throw new QueueError('Enter a valid UTR / payment reference, or leave it blank.', 400);
  }
}

export async function GET(req: NextRequest) {
  try {
    const { clinicId, user } = await requireTenantSession('OPD_BILLING', 'canRead'); await requireReportsPlan(clinicId);
    const isDoctor = isDoctorRole(user.role);
    const clinic = await db.clinic.findUniqueOrThrow({
      where: { id: clinicId },
      select: {
        upiId: true,
        name: true,
        phone: true,
        address: true,
        tagline: true,
        logoUrl: true,
        brandColor: true,
        countryCode: true,
        timezone: true,
      },
    });
    const { start: dayStart, end: dayEnd } = dayBoundsUtc(todayKey(clinic.timezone), clinic.timezone);
    const invoices = await db.invoice.findMany({
      where: isDoctor
        ? { clinicId }
        : {
            clinicId,
            OR: [
              { createdAt: { gte: dayStart, lt: dayEnd } },
              { status: { in: ['UNPAID', 'PARTIAL'] } },
            ],
          },
      orderBy: { createdAt: 'desc' },
      take: 25,
      include: {
        patient: { select: { id: true, mrn: true, name: true, phone: true } },
        queueToken: {
          select: {
            tokenNumber: true,
            shift: true,
            dateKey: true,
            doctor: { select: { name: true } },
          },
        },
      },
    });

    return NextResponse.json({ clinic, invoices, scope: isDoctor ? 'all' : 'today-and-unpaid' });
  } catch (err) {
    return apiError(err);
  }
}

export async function POST(req: NextRequest) {
  try {
    const { clinicId } = await requireTenantSession('OPD_BILLING', 'canCreate'); await requireReportsPlan(clinicId);
    const parsed = createInvoiceSchema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
    }
    const d = parsed.data;
    const subtotal = d.items.reduce((acc, i) => acc + i.qty * i.rate, 0);
    const discount = Math.min(subtotal, d.discount); const total = subtotal - discount;
    const isPaid = Boolean(d.markPaid && d.paymentMethod);
    const paymentRef = isPaid ? cleanPaymentRef(d.paymentMethod, d.paymentRef) : '';
    assertValidRef(d.paymentMethod, paymentRef);

    const invoice = await db.$transaction(async (tx) => {
      await acquireTxLock(tx, `queue:${clinicId}`);
      const [clinic, patient] = await Promise.all([
        tx.clinic.findUniqueOrThrow({ where: { id: clinicId }, select: { name: true, timezone: true } }),
        tx.patient.findFirst({ where: { id: d.patientId, clinicId }, select: { id: true, mrn: true } }),
      ]);
      if (!patient) {
        throw new QueueError('Patient not found in clinic', 404);
      }
      if (paymentRef) {
        const duplicate = await tx.invoice.findFirst({
          where: { clinicId, paymentRef },
          select: { id: true },
        });
        if (duplicate) {
          throw new QueueError('This payment reference / UTR has already been used for another booking.', 409);
        }
      }
      const dateKey = todayKey(clinic.timezone);
      const invoiceNo = await nextClinicInvoiceNo(tx, clinicId, clinic.name, dateKey, patient.mrn);

      return tx.invoice.create({
        data: {
          clinicId,
          patientId: d.patientId,
          invoiceNo,
          items: d.items,
          subtotal,
          discount,
          total,
          status: isPaid ? 'PAID' : 'UNPAID',
          paymentMethod: isPaid ? d.paymentMethod : null,
          paymentRef,
          paidAt: isPaid ? new Date() : null,
        },
      });
    });
    return NextResponse.json({ invoice }, { status: 201 });
  } catch (err) {
    return apiError(err);
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const { clinicId, user } = await requireTenantSession('OPD_BILLING', 'canUpdate'); await requireReportsPlan(clinicId);
    const parsed = settleInvoiceSchema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
    }

    const d = parsed.data;
    const paymentRef = d.undoPaid ? '' : cleanPaymentRef(d.paymentMethod, d.paymentRef);
    assertValidRef(d.paymentMethod, paymentRef);

    const outcome = await db.$transaction(async (tx) => {
      await acquireTxLock(tx, `queue:${clinicId}`);
      if (paymentRef) {
        const duplicate = await tx.invoice.findFirst({
          where: { clinicId, paymentRef, id: { not: d.invoiceId } },
          select: { id: true },
        });
        if (duplicate) {
          throw new QueueError('This payment reference / UTR has already been used for another booking.', 409);
        }
      }
      const updated = d.undoPaid
        ? await tx.invoice.updateMany({
            where: { id: d.invoiceId, clinicId, status: 'PAID' },
            data: { status: 'UNPAID', paymentMethod: null, paymentRef: '', paidAt: null },
          })
        : await tx.invoice.updateMany({
            where: { id: d.invoiceId, clinicId, status: { notIn: ['PAID', 'VOID'] } },
            data: {
              status: 'PAID',
              paymentMethod: d.paymentMethod,
              paymentRef,
              paidAt: new Date(),
            },
          });
      if (updated.count === 0) return updated;
      await tx.auditLog.create({
        data: {
          clinicId,
          userId: user.id,
          action: d.undoPaid ? 'INVOICE_UNPAID' : 'INVOICE_SETTLED',
          entityType: 'Invoice',
          entityId: d.invoiceId,
          metadata: { paymentMethod: d.undoPaid ? null : d.paymentMethod },
        },
      });
      return updated;
    });

    if (outcome.count === 0) {
      return NextResponse.json(
        {
          error: d.undoPaid
            ? 'Invoice not found or not marked as PAID.'
            : 'Invoice not found or already marked as PAID.',
        },
        { status: 409 }
      );
    }
    return NextResponse.json({ updated: outcome });
  } catch (err) {
    return apiError(err);
  }
}
