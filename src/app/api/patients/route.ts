import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { acquireTxLock, db } from '@/lib/db';
import { hasReportsPlan, isValidPhone10, normalizePhone10, pickPatientByName } from '@/lib/domain';
import { isDoctorRole, requireTenantSession, requireDoctor } from '@/lib/guard';
import { apiError } from '@/lib/http';
import { nextClinicMrn } from '@/lib/queue';

const createPatientSchema = z.object({
  name: z.string().min(1).max(80),
  phone: z.string().min(6).max(20),
  gender: z.string().optional(),
  age: z.number().int().min(0).max(130).optional(),
  bloodGroup: z.string().optional(),
  allergies: z.string().optional(),
  preferredLang: z.string().optional(),
});

export async function GET(req: NextRequest) {
  try {
    const { clinicId, user } = await requireTenantSession('PATIENT_MASTER', 'canRead');
    const q = (req.nextUrl.searchParams.get('q') || '').trim();
    const isDoctor = isDoctorRole(user.role);

    const clinic = await db.clinic.findUnique({ where: { id: clinicId }, select: { plan: true } });
    const patients = await db.patient.findMany({
      where: {
        clinicId,
        ...(q
          ? {
              OR: [
                { name: { contains: q, mode: 'insensitive' } },
                { phone: { contains: q } },
                ...(isDoctor ? [{ mrn: { contains: q, mode: 'insensitive' as const } }] : []),
              ],
            }
          : {}),
      },
      orderBy: { updatedAt: 'desc' },
      take: 25,
      include: {
        _count: { select: { queueTokens: true, invoices: true } },
      },
    });

    const reports = hasReportsPlan(clinic?.plan);
    const result = isDoctor
      ? reports
        ? patients
        : patients.map((p) => ({ ...p, _count: { ...p._count, invoices: 0 } }))
      : patients.map((p) => ({
          id: p.id,
          name: p.name,
          phone: p.phone,
          preferredLang: p.preferredLang,
          createdAt: p.createdAt,
          updatedAt: p.updatedAt,
          _count: { queueTokens: p._count.queueTokens, invoices: reports ? p._count.invoices : 0 },
        }));

    return NextResponse.json({ patients: result });
  } catch (err) {
    return apiError(err);
  }
}

export async function POST(req: NextRequest) {
  try {
    const { clinicId } = await requireTenantSession('PATIENT_MASTER', 'canCreate');
    const parsed = createPatientSchema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
    }
    const d = parsed.data;
    const cleanPhone = normalizePhone10(d.phone);
    if (!isValidPhone10(cleanPhone)) {
      return NextResponse.json({ error: 'Enter a valid Indian mobile number (10 digits starting 6, 7, 8 or 9)' }, { status: 400 });
    }

    const patient = await db.$transaction(async (tx) => {
      await acquireTxLock(tx, `queue:${clinicId}`);
      const samePhone = await tx.patient.findMany({
        where: { clinicId, phone: cleanPhone },
        orderBy: { createdAt: 'asc' },
      });
      const existing = pickPatientByName(samePhone, d.name);
      if (existing) {
        return tx.patient.update({
          where: { id: existing.id },
          data: {
            name: d.name,
            gender: d.gender ?? undefined,
            age: d.age ?? undefined,
            bloodGroup: d.bloodGroup ?? undefined,
            allergies: d.allergies ?? undefined,
            preferredLang: d.preferredLang ?? undefined,
          },
        });
      }
      const mrn = await nextClinicMrn(tx, clinicId);
      return tx.patient.create({
        data: {
          clinicId,
          mrn,
          name: d.name,
          phone: cleanPhone,
          gender: d.gender ?? '',
          age: d.age,
          bloodGroup: d.bloodGroup ?? '',
          allergies: d.allergies ?? '',
          preferredLang: d.preferredLang ?? 'en',
        },
      });
    });
    return NextResponse.json({ patient }, { status: 201 });
  } catch (err) {
    return apiError(err);
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const { clinicId, user } = await requireTenantSession('PATIENT_MASTER', 'canDelete'); requireDoctor(user);
    const id = req.nextUrl.searchParams.get('id') || '';
    if (!id) {
      return NextResponse.json({ error: 'Patient id is required' }, { status: 400 });
    }
    const [invoiceCount, tokenCount] = await Promise.all([
      db.invoice.count({ where: { clinicId, patientId: id } }),
      db.queueToken.count({ where: { clinicId, patientId: id } }),
    ]);
    if (invoiceCount > 0 || tokenCount > 0) {
      return NextResponse.json(
        { error: 'Cannot delete patient with existing billing or OPD visit records.' },
        { status: 409 }
      );
    }

    const deleted = await db.patient.deleteMany({
      where: { id, clinicId },
    });
    if (deleted.count === 0) {
      return NextResponse.json({ error: 'Patient not found' }, { status: 404 });
    }
    await db.auditLog.create({
      data: {
        clinicId,
        userId: user.id,
        action: 'PATIENT_DELETED',
        entityType: 'Patient',
        entityId: id,
        metadata: {},
      },
    }).catch(() => undefined);
    return NextResponse.json({ deleted: true });
  } catch (err) {
    return apiError(err);
  }
}
