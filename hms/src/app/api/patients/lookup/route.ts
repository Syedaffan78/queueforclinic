import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { isValidPhone10, normalizePhone10 } from '@/lib/domain';
import { requireTenantSession } from '@/lib/guard';
import { isAdminPinUnlocked } from '@/lib/admin-pin';
import { apiError } from '@/lib/http';

export async function GET(req: NextRequest) {
  try {
    const { clinicId } = await requireTenantSession('PATIENT_MASTER', 'canRead');
    const rawPhone = req.nextUrl.searchParams.get('phone') || '';
    const phone = normalizePhone10(rawPhone);

    if (!isValidPhone10(phone)) {
      return NextResponse.json({ found: false, valid: false });
    }

    const patient = await db.patient.findUnique({
      where: { clinicId_phone: { clinicId, phone } },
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

    if (!(await isAdminPinUnlocked(req, clinicId))) return NextResponse.json({ found: true, valid: true, patient: { id: patient.id, name: patient.name, phone: patient.phone, preferredLang: patient.preferredLang } });
    return NextResponse.json({ found: true, valid: true, patient });
  } catch (err) {
    return apiError(err);
  }
}
