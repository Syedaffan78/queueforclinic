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
      return NextResponse.json({ found: false, valid: false, patients: [] });
    }

    // One phone can belong to a whole family: return every member so the
    // desk picks the right person instead of auto-filling the first one.
    const patients = await db.patient.findMany({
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

    if (patients.length === 0) {
      return NextResponse.json({ found: false, valid: true, phone, patients: [] });
    }

    if (!isDoctorRole(user.role)) {
      const safe = patients.map((p) => ({ id: p.id, name: p.name, phone: p.phone, preferredLang: p.preferredLang }));
      return NextResponse.json({ found: true, valid: true, patient: safe[0], patients: safe });
    }
    const clinic = await db.clinic.findUnique({ where: { id: clinicId }, select: { plan: true } });
    const visible = hasReportsPlan(clinic?.plan)
      ? patients
      : patients.map((p) => ({ ...p, _count: { ...p._count, invoices: 0 } }));
    return NextResponse.json({ found: true, valid: true, patient: visible[0], patients: visible });
  } catch (err) {
    return apiError(err);
  }
}
