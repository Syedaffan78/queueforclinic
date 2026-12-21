import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { PaymentMethod } from '@prisma/client';
import { acquireTxLock, db } from '@/lib/db';
import { todayKey } from '@/lib/domain';
import { emitClinicEvent } from '@/lib/events';
import { requireReportsPlan, requireTenantSession } from '@/lib/guard';
import { requireAdminPin } from '@/lib/admin-pin';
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
  paymentMethod: z.nativeEnum(PaymentMethod).optional(),
  markPaid: z.boolean().optional(),
});

const settleInvoiceSchema = z.object({
  invoiceId: z.string().min(1),
  paymentMethod: z.nativeEnum(PaymentMethod),
});

export async function GET(req: NextRequest) {
  try {
    const { clinicId } = await requireTenantSession('OPD_BILLING', 'canRead'); await requireReportsPlan(clinicId); await requireAdminPin(req, clinicId);
    const [clinic, invoices] = await Promise.all([
      db.clinic.findUniqueOrThrow({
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
        },
      }),
      db.invoice.findMany({
        where: { clinicId },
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
      }),
    ]);

    return NextResponse.json({ clinic, invoices });
  } catch (err) {
    return apiError(err);
  }
}

export async function POST(req: NextRequest) {
  try {
    const { clinicId } = await requireTenantSession('OPD_BILLING', 'canCreate'); await requireReportsPlan(clinicId); await requireAdminPin(req, clinicId);
    const parsed = createInvoiceSchema.safeParse(await req.json());
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
    }
    const d = parsed.data;
    const subtotal = d.items.reduce((acc, i) => acc + i.qty * i.rate, 0);
    const discount = Math.min(subtotal, d.discount); const total = subtotal - discount;
    const isPaid = Boolean(d.markPaid && d.paymentMethod);

    const invoice = await db.$transaction(async (tx) => {
      await acquireTxLock(tx, `queue:${clinicId}`);
      const [clinic, patient] = await Promise.all([
        tx.clinic.findUniqueOrThrow({ where: { id: clinicId }, select: { name: true, timezone: true } }),
        tx.patient.findFirst({ where: { id: d.patientId, clinicId }, select: { id: true, mrn: true } }),
      ]);
      if (!patient) {
        throw new QueueError('Patient not found in clinic', 404);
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
          paidAt: isPaid ? new Date() : null,
        },
      });
    });

    emitClinicEvent(clinicId, 'billing_updated');
    return NextResponse.json({ invoice }, { status: 201 });
  } catch (err) {
    return apiError(err);
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const { clinicId, user } = await requireTenantSession('OPD_BILLING', 'canUpdate'); await requireReportsPlan(clinicId); await requireAdminPin(req, clinicId);
    const parsed = settleInvoiceSchema.safeParse(await req.json());
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
    }

    const updated = await db.invoice.updateMany({
      where: { id: parsed.data.invoiceId, clinicId, status: { not: 'PAID' } },
      data: {
        status: 'PAID',
        paymentMethod: parsed.data.paymentMethod,
        paidAt: new Date(),
      },
    });

    if (updated.count === 0) {
      return NextResponse.json(
        { error: 'Invoice not found or already marked as PAID.' },
        { status: 409 }
      );
    }

    await db.auditLog.create({
      data: {
        clinicId,
        userId: user.id,
        action: 'INVOICE_SETTLED',
        entityType: 'Invoice',
        entityId: parsed.data.invoiceId,
        metadata: { paymentMethod: parsed.data.paymentMethod },
      },
    });

    emitClinicEvent(clinicId, 'billing_updated');
    return NextResponse.json({ updated });
  } catch (err) {
    return apiError(err);
  }
}
