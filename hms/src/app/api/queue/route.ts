import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { InvoiceStatus, PaymentMethod } from '@prisma/client';
import { acquireTxLock, db } from '@/lib/db';
import { computeAvgMins, hasReportsPlan, isCloudApiEnabled, isPaymentEnabled, planEntitlements, todayKey } from '@/lib/domain';
import { emitClinicEvent } from '@/lib/events';
import { requireTenantSession } from '@/lib/guard';
import { apiError } from '@/lib/http';
import { allocateTokenTx } from '@/lib/queue';
import { generateInvoicePdfById } from '@/lib/invoice-service';
import {
  buildBookingWhatsAppPayload,
  dispatchWhatsAppBookingConfirmation,
  isWhatsAppCloudConfigured,
  resolvePublicBaseUrl,
} from '@/lib/whatsapp';

export const preferredRegion = 'sin1';
export const maxDuration = 30;

const createTokenSchema = z.object({
  doctorId: z.string().min(1),
  patientName: z.string().min(1).max(80),
  patientPhone: z.string().regex(/^[6-9]\d{9}$/, 'Enter a valid Indian mobile number (10 digits starting 6, 7, 8 or 9)'),
  preferredLang: z.string().optional(),
  gender: z.string().max(20).optional(),
  age: z.number().int().min(0).max(120).nullable().optional(),
  bloodGroup: z.string().max(10).optional(),
  allergies: z.string().max(200).optional(),
  notes: z.string().max(200).optional(),
  shift: z.enum(['Morning', 'Evening']).optional(),
  paymentMethod: z.nativeEnum(PaymentMethod).optional(),
  paymentStatus: z.nativeEnum(InvoiceStatus).optional(),
  discount: z.number().int().min(0).max(50000).optional(),
});

const patchQueueSchema = z.object({
  action: z.enum([
    'CALL_NEXT',
    'HOLD_AND_CALL_NEXT',
    'CALL_SPECIFIC',
    'MARK_DONE',
    'SKIP',
    'CANCEL',
    'RECALL',
    'DOCTOR_STATE',
    'TOGGLE_OPD_BOOKING',
  ]),
  tokenId: z.string().optional(),
  doctorId: z.string().optional(),
  shift: z.enum(['Morning', 'Evening']).optional(),
  doctorState: z.enum(['in', 'break', 'paused', 'away', 'out']).optional(),
  opdBookingOpen: z.boolean().optional(),
  holdPreceding: z.boolean().optional(),
  expectedServingId: z.string().nullable().optional(),
});

export async function GET(req: NextRequest) {
  try {
    const { clinicId, user } = await requireTenantSession('OPD_QUEUE', 'canRead');
    const doctorId = req.nextUrl.searchParams.get('doctorId') || undefined;
    const shiftParam = req.nextUrl.searchParams.get('shift') || 'Morning';
    const shift = shiftParam === 'Evening' ? 'Evening' : 'Morning';

    const clinic = await db.clinic.findUniqueOrThrow({
      where: { id: clinicId },
      select: {
        id: true,
        slug: true,
        name: true,
        tagline: true,
        address: true,
        logoUrl: true,
        brandColor: true,
        upiId: true,
        opdHours: true,
        shiftTimings: true,
        timezone: true,
        countryCode: true,
        dailyTokenCap: true,
        plan: true,
      },
    });
    const dateKey = todayKey(clinic.timezone);

    const [doctors, tokens] = await Promise.all([
      db.doctor.findMany({ where: { clinicId, isActive: true }, orderBy: { createdAt: 'asc' } }),
      db.queueToken.findMany({
        where: { clinicId, dateKey, shift, ...(doctorId ? { doctorId } : {}) },
        orderBy: { tokenNumber: 'asc' },
        include: {
          patient: {
            select: {
              id: true,
              mrn: true,
              name: true,
              phone: true,
              preferredLang: true,
              gender: true,
              age: true,
            },
          },
          doctor: {
            select: { id: true, name: true, specialty: true, defaultMins: true, consultationFee: true },
          },
          invoice: {
            select: {
              id: true,
              invoiceNo: true,
              status: true,
              paymentMethod: true,
              total: true,
              source: true,
            },
          },
        },
      }),
    ]);

    const targetDoc = doctorId ? doctors.find((d) => d.id === doctorId) : doctors[0];
    const avgMins = computeAvgMins(tokens, targetDoc?.defaultMins ?? 10);

    const reports = hasReportsPlan(clinic.plan);
    return NextResponse.json({
      clinic: { ...clinic, dailyTokenCap: planEntitlements(clinic.plan).dailyTokenCap },
      dateKey,
      shift,
      avgMins,
      doctors,
      tokens: reports ? tokens : tokens.map((t) => ({ ...t, invoice: null })),
      currentUserId: user.id,
      currentUserRole: user.role,
    });
  } catch (err) {
    return apiError(err);
  }
}

export async function POST(req: NextRequest) {
  try {
    const { clinicId } = await requireTenantSession('OPD_QUEUE', 'canCreate');
    const parsed = createTokenSchema.safeParse(await req.json());
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
    }

    const d = parsed.data;
    const result = await allocateTokenTx({
      clinicId,
      doctorId: d.doctorId,
      patientName: d.patientName,
      patientPhone: d.patientPhone,
      preferredLang: d.preferredLang,
      gender: d.gender,
      age: d.age ?? null,
      bloodGroup: d.bloodGroup,
      allergies: d.allergies,
      notes: d.notes,
      shift: d.shift,
      source: 'DESK',
      createInvoice: true,
      paymentMethod: d.paymentMethod ?? 'CASH',
      paymentStatus: d.paymentStatus ?? 'PAID',
      discount: d.discount ?? 0,
    });

    emitClinicEvent(clinicId, 'queue_updated');

    const waInput = {
      clinicName: result.clinic.name,
      clinicSlug: result.clinic.slug,
      countryCode: result.clinic.countryCode,
      patientName: result.token.patient.name,
      patientPhone: result.token.patient.phone,
      doctorName: result.token.doctor.name,
      doctorId: result.token.doctorId,
      tokenNumber: result.token.tokenNumber,
      shift: result.token.shift,
      dateKey: result.dateKey,
      invoiceId: result.invoice?.id,
      invoiceNo: result.invoice?.invoiceNo,
      amountPaid: result.invoice?.total,
      paymentMethod: result.invoice?.paymentMethod ?? result.invoice?.status,
      baseUrl: resolvePublicBaseUrl(req.nextUrl.origin),
      includeInvoice: isPaymentEnabled(result.clinic),
    };

    const payload = buildBookingWhatsAppPayload(waInput);
    const hasAutoBridge = isCloudApiEnabled(result.clinic) && isWhatsAppCloudConfigured();

    if (hasAutoBridge) {
      void (async () => {
        try {
          let invoicePdfBase64: string | null = null;
          if (result.invoice?.id) {
            const pdf = await generateInvoicePdfById(result.invoice.id, clinicId).catch(() => null);
            if (pdf) invoicePdfBase64 = pdf.buffer.toString('base64');
          }
          await dispatchWhatsAppBookingConfirmation({ ...waInput, invoicePdfBase64 });
        } catch (err) {
          console.error('[async-whatsapp-dispatch]', err);
        }
      })();
    }

    return NextResponse.json(
      { ...result, whatsapp: { ...payload, autoSent: hasAutoBridge, messagingMode: isCloudApiEnabled(result.clinic) ? 'CLOUD_API' : 'WA_ME' } },
      { status: 201 }
    );
  } catch (err) {
    return apiError(err);
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const { clinicId, user } = await requireTenantSession('OPD_QUEUE', 'canUpdate');
    const parsed = patchQueueSchema.safeParse(await req.json());
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
    }

    const d = parsed.data;
    const clinic = await db.clinic.findUniqueOrThrow({
      where: { id: clinicId },
      select: { timezone: true },
    });
    const dateKey = todayKey(clinic.timezone);

    if (d.action === 'TOGGLE_OPD_BOOKING' && typeof d.opdBookingOpen === 'boolean') {
      if (user.role === 'DOCTOR') {
        return NextResponse.json({ error: 'Only reception or clinic admin can toggle OPD booking.' }, { status: 403 });
      }
      const updated = await db.clinic.update({
        where: { id: clinicId },
        data: { opdBookingOpen: d.opdBookingOpen },
        select: { id: true, opdBookingOpen: true },
      });
      emitClinicEvent(clinicId, 'opd_status_changed');
      return NextResponse.json({ clinic: updated });
    }

    const assertDoctorOwns = async (targetDoctorId: string, errorMessage: string) => {
      if (user.role !== 'DOCTOR') return null;
      const ownDoc = await db.doctor.findFirst({
        where: { clinicId, userId: user.id, isActive: true },
        select: { id: true },
      });
      if (!ownDoc || ownDoc.id !== targetDoctorId) {
        return NextResponse.json({ error: errorMessage }, { status: 403 });
      }
      return null;
    };

    if (d.action === 'DOCTOR_STATE' && d.doctorId && d.doctorState) {
      const denied = await assertDoctorOwns(d.doctorId, 'Doctors can only update their own OPD status.');
      if (denied) return denied;
      const updated = await db.doctor.updateMany({
        where: { id: d.doctorId, clinicId },
        data: { doctorState: d.doctorState },
      });
      emitClinicEvent(clinicId, 'opd_status_changed');
      return NextResponse.json({ updated });
    }

    if (d.action === 'CALL_NEXT' && d.doctorId) {
      const denied = await assertDoctorOwns(d.doctorId, 'Doctors can only call patients from their own queue.');
      if (denied) return denied;
      const shift = d.shift ?? 'Morning';
      const result = await db.$transaction(async (tx) => {
        await acquireTxLock(tx, `call:${clinicId}:${d.doctorId}:${dateKey}:${shift}`);
        const current = await tx.queueToken.findFirst({
          where: { clinicId, doctorId: d.doctorId, dateKey, shift, status: 'SERVING' },
          orderBy: { tokenNumber: 'asc' },
          include: { patient: true, doctor: true },
        });
        if (d.expectedServingId !== undefined && (current?.id ?? null) !== d.expectedServingId) {
          return { conflict: true as const, serving: null };
        }
        const next = await tx.queueToken.findFirst({
          where: { clinicId, doctorId: d.doctorId, dateKey, shift, status: 'WAITING' },
          orderBy: { tokenNumber: 'asc' },
        });
        if (!next) return { conflict: false as const, serving: current };
        await tx.queueToken.updateMany({
          where: { clinicId, doctorId: d.doctorId, dateKey, shift, status: 'SERVING' },
          data: { status: 'DONE', doneAt: new Date() },
        });
        const serving = await tx.queueToken.update({
          where: { id: next.id },
          data: { status: 'SERVING', calledAt: new Date() },
          include: { patient: true, doctor: true },
        });
        return { conflict: false as const, serving };
      });
      if (result.conflict) {
        return NextResponse.json({ error: 'Queue changed. Refresh and try again.' }, { status: 409 });
      }
      emitClinicEvent(clinicId, 'queue_updated');
      return NextResponse.json({ serving: result.serving });
    }

    if (d.action === 'HOLD_AND_CALL_NEXT' && d.doctorId) {
      const denied = await assertDoctorOwns(d.doctorId, 'Doctors can only manage their own queue.');
      if (denied) return denied;
      const shift = d.shift ?? 'Morning';
      const result = await db.$transaction(async (tx) => {
        await acquireTxLock(tx, `call:${clinicId}:${d.doctorId}:${dateKey}:${shift}`);
        const current = await tx.queueToken.findFirst({
          where: { clinicId, doctorId: d.doctorId, dateKey, shift, status: 'SERVING' },
          orderBy: { tokenNumber: 'asc' },
          include: { patient: true, doctor: true },
        });
        if (d.expectedServingId !== undefined && (current?.id ?? null) !== d.expectedServingId) {
          return { conflict: true as const, heldCount: 0, serving: null };
        }
        const next = await tx.queueToken.findFirst({
          where: { clinicId, doctorId: d.doctorId, dateKey, shift, status: 'WAITING' },
          orderBy: { tokenNumber: 'asc' },
        });
        if (!next) return { conflict: false as const, heldCount: 0, serving: current };
        const held = await tx.queueToken.updateMany({
          where: { clinicId, doctorId: d.doctorId, dateKey, shift, status: 'SERVING' },
          data: { status: 'SKIPPED' },
        });
        const serving = await tx.queueToken.update({
          where: { id: next.id },
          data: { status: 'SERVING', calledAt: new Date() },
          include: { patient: true, doctor: true },
        });
        return { conflict: false as const, heldCount: held.count, serving };
      });
      if (result.conflict) {
        return NextResponse.json({ error: 'Queue changed. Refresh and try again.' }, { status: 409 });
      }
      emitClinicEvent(clinicId, 'queue_updated');
      return NextResponse.json({ heldCount: result.heldCount, serving: result.serving });
    }

    if (d.action === 'CALL_SPECIFIC' && d.tokenId) {
      const target = await db.queueToken.findFirst({
        where: { id: d.tokenId, clinicId },
        select: { id: true, doctorId: true, dateKey: true, shift: true, tokenNumber: true, status: true },
      });
      if (!target) {
        return NextResponse.json({ error: 'Token not found.' }, { status: 404 });
      }
      if (target.status !== 'WAITING' && target.status !== 'SKIPPED') {
        return NextResponse.json({ error: 'Only waiting or on-hold tokens can be called.' }, { status: 409 });
      }
      const denied = await assertDoctorOwns(target.doctorId, 'Doctors can only call patients from their own queue.');
      if (denied) return denied;

      const result = await db.$transaction(async (tx) => {
        await acquireTxLock(tx, `call:${clinicId}:${target.doctorId}:${dateKey}:${target.shift}`);
        // Re-check + claim the target first: no serving/preceding token is
        // touched unless this conditional update passes.
        const fresh = await tx.queueToken.findFirst({
          where: { id: target.id, clinicId },
          select: { doctorId: true, dateKey: true, shift: true, tokenNumber: true, status: true },
        });
        if (
          !fresh ||
          fresh.doctorId !== target.doctorId ||
          fresh.dateKey !== dateKey ||
          (fresh.status !== 'WAITING' && fresh.status !== 'SKIPPED')
        ) {
          return { conflict: true as const, serving: null, heldCount: 0 };
        }
        const claimed = await tx.queueToken.updateMany({
          where: {
            id: target.id,
            clinicId,
            doctorId: target.doctorId,
            dateKey,
            shift: fresh.shift,
            status: { in: ['WAITING', 'SKIPPED'] },
          },
          data: { status: 'SERVING', calledAt: new Date() },
        });
        if (claimed.count === 0) {
          return { conflict: true as const, serving: null, heldCount: 0 };
        }

        // Complete any other currently serving patient
        await tx.queueToken.updateMany({
          where: {
            clinicId,
            doctorId: target.doctorId,
            dateKey,
            shift: fresh.shift,
            status: 'SERVING',
            id: { not: target.id },
          },
          data: { status: 'DONE', doneAt: new Date() },
        });

        let heldCount = 0;
        if (d.holdPreceding !== false && fresh.status === 'WAITING') {
          const held = await tx.queueToken.updateMany({
            where: {
              clinicId,
              doctorId: target.doctorId,
              dateKey,
              shift: fresh.shift,
              status: 'WAITING',
              tokenNumber: { lt: fresh.tokenNumber },
            },
            data: { status: 'SKIPPED' },
          });
          heldCount = held.count;
        }

        const serving = await tx.queueToken.findUniqueOrThrow({
          where: { id: target.id },
          include: { patient: true, doctor: true },
        });
        return { conflict: false as const, serving, heldCount };
      });
      if (result.conflict) {
        return NextResponse.json({ error: 'Only waiting or on-hold tokens from today can be called.' }, { status: 409 });
      }
      emitClinicEvent(clinicId, 'queue_updated');
      return NextResponse.json({ serving: result.serving, heldCount: result.heldCount });
    }

    const doctorScopeWhere =
      user.role === 'DOCTOR'
        ? await (async () => {
            const ownDoc = await db.doctor.findFirst({
              where: { clinicId, userId: user.id, isActive: true },
              select: { id: true },
            });
            return ownDoc ? { doctorId: ownDoc.id } : null;
          })()
        : {};

    if (d.action === 'MARK_DONE' && d.tokenId) {
      if (!doctorScopeWhere) {
        return NextResponse.json({ error: 'Doctors can only update tokens in their own queue.' }, { status: 403 });
      }
      const updated = await db.queueToken.updateMany({
        where: { id: d.tokenId, clinicId, ...doctorScopeWhere, status: { in: ['SERVING', 'WAITING'] } },
        data: { status: 'DONE', doneAt: new Date() },
      });
      if (updated.count === 0) {
        return NextResponse.json({ error: 'Token cannot be marked done from its current state.' }, { status: 409 });
      }
      emitClinicEvent(clinicId, 'queue_updated');
      return NextResponse.json({ updated });
    }

    if (d.action === 'SKIP' && d.tokenId) {
      if (!doctorScopeWhere) {
        return NextResponse.json({ error: 'Doctors can only update tokens in their own queue.' }, { status: 403 });
      }
      const updated = await db.queueToken.updateMany({
        where: { id: d.tokenId, clinicId, ...doctorScopeWhere, status: { in: ['WAITING', 'SERVING'] } },
        data: { status: 'SKIPPED' },
      });
      if (updated.count === 0) {
        return NextResponse.json({ error: 'Token cannot be skipped from its current state.' }, { status: 409 });
      }
      emitClinicEvent(clinicId, 'queue_updated');
      return NextResponse.json({ updated });
    }

    if (d.action === 'RECALL' && d.tokenId) {
      if (!doctorScopeWhere) {
        return NextResponse.json({ error: 'Doctors can only update tokens in their own queue.' }, { status: 403 });
      }
      const updated = await db.queueToken.updateMany({
        where: { id: d.tokenId, clinicId, ...doctorScopeWhere, status: 'SKIPPED' },
        data: { status: 'WAITING' },
      });
      if (updated.count === 0) {
        return NextResponse.json({ error: 'Only skipped tokens can be recalled.' }, { status: 409 });
      }
      emitClinicEvent(clinicId, 'queue_updated');
      return NextResponse.json({ updated });
    }

    if (d.action === 'CANCEL' && d.tokenId) {
      if (!doctorScopeWhere) {
        return NextResponse.json({ error: 'Doctors can only update tokens in their own queue.' }, { status: 403 });
      }
      const updated = await db.$transaction(async (tx) => {
        const cancelled = await tx.queueToken.updateMany({
          where: { id: d.tokenId, clinicId, ...doctorScopeWhere, status: { in: ['WAITING', 'SKIPPED'] } },
          data: { status: 'CANCELLED' },
        });
        if (cancelled.count === 0) return cancelled;
        // Void the invoice in the same tx (no VOID enum: zero it out).
        await tx.invoice.updateMany({
          where: { queueTokenId: d.tokenId, clinicId },
          data: {
            status: 'UNPAID',
            total: 0,
            subtotal: 0,
            discount: 0,
            paidAt: null,
            paymentMethod: null,
          },
        });
        return cancelled;
      });
      if (updated.count === 0) {
        return NextResponse.json({ error: 'Only waiting or skipped tokens can be cancelled.' }, { status: 409 });
      }
      emitClinicEvent(clinicId, 'queue_updated');
      return NextResponse.json({ updated });
    }

    return NextResponse.json({ error: 'Invalid queue action' }, { status: 400 });
  } catch (err) {
    return apiError(err);
  }
}
