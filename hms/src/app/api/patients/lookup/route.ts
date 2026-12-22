import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { hasReportsPlan, isValidPhone10, normalizePhone10 } from '@/lib/domain';
import { requireTenantSession, isDoctorRole } from '@/lib/guard';
import { apiError } from '@/lib/http';

export async function GET(req: NextRequest) {
  try {
    const { clinicId, user } = await requireTenantSession('OPD_QUEUE', 'canRead');
    const rawPhone = req.nextUrl.searchParams.get('phone') || '';
    const phone = normalizePhone10(rawPhone);

    if (!isValidPhone10(phone)) {
      return NextResponse.json({ found: false, valid: false });
    }

    const patient = await db.patient.findFirst({
      where: { clinicId, phone },
      orderBy: { createdAt: 'asc' },
      select: {
        id: true,
        mrn: true,
        name: true,
        phone: true,
        gender: true,
        age: true,
        bloodGroup: true,
        allergies: true,
        preferredLang: true,
        _count: { select: { queueTokens: true, invoices: true } },
      },
    });

    if (!patient) {
      return NextResponse.json({ found: false, valid: true, phone });
    }

    if (!isDoctorRole(user.role)) return NextResponse.json({ found: true, valid: true, patient: { id: patient.id, name: patient.name, phone: patient.phone, preferredLang: patient.preferredLang } });
    const clinic = await db.clinic.findUnique({ where: { id: clinicId }, select: { plan: true } });
    return NextResponse.json({ found: true, valid: true, patient: hasReportsPlan(clinic?.plan) ? patient : { ...patient, _count: { ...patient._count, invoices: 0 } } });
  } catch (err) {
    return apiError(err);
  }
}
