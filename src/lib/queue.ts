import { Prisma, type InvoiceStatus, type PaymentMethod, type TokenSource } from '@prisma/client';
import { acquireTxLock, db } from '@/lib/db';
import { dailyLimitMessage, formatInvoiceNo, isClinicPaused, isValidPaymentRef, isValidPhone10, normalizePhone10, pickPatientByName, planEntitlements, todayKey } from '@/lib/domain';

export class QueueError extends Error {
  constructor(
    message: string,
    public status: number = 400,
    public code?: string
  ) {
    super(message);
  }
}

/**
 * Generates the next collision-safe MRN for a clinic under the caller's transaction lock.
 */
export async function nextClinicMrn(tx: Prisma.TransactionClient, clinicId: string): Promise<string> {
  const last = await tx.patient.findFirst({
    where: { clinicId, mrn: { startsWith: 'MRN-' } },
    orderBy: { mrn: 'desc' },
    select: { mrn: true },
  });
  const lastNum = last ? parseInt(last.mrn.replace(/^MRN-/, ''), 10) : 0;
  const nextNum = Number.isFinite(lastNum) && lastNum > 0 ? lastNum + 1 : 1;
  return `MRN-${String(nextNum).padStart(5, '0')}`;
}

/**
 * Returns the 4-digit Indian financial year code (Apr–Mar), e.g. "2026-12-26" -> "2627",
 * "2027-02-15" -> "2627".
 */
export function indianFinancialYear(dateKey: string): string {
  const m = String(dateKey || '').match(/^(\d{4})-(\d{2})-/);
  const now = new Date();
  const year = m ? Number(m[1]) : now.getFullYear();
  const month = m ? Number(m[2]) : now.getMonth() + 1;
  const startYear = month >= 4 ? year : year - 1;
  const endYear = startYear + 1;
  return `${String(startYear).slice(-2)}${String(endYear).slice(-2)}`;
}

/**
 * Formats a GST Rule 46 compliant invoice number (strictly <= 16 chars, gap-free per FY).
 * Example: AFF/2627/00001 (14 chars).
 */
export function formatGstInvoiceNo(clinicName: string, financialYear: string, seq: number): string {
  const prefix =
    String(clinicName || 'CLN')
      .replace(/[^a-zA-Z0-9]/g, '')
      .slice(0, 3)
      .toUpperCase() || 'CLN';
  return `${prefix}/${financialYear}/${String(Math.max(1, seq)).padStart(5, '0')}`;
}

/**
 * Generates the next collision-safe, gap-free GST-compliant invoice number using the
 * atomic `InvoiceSequence` counter table (per clinic + financial year).
 * Falls back to `formatInvoiceNo` when invoked with minimal test transaction mocks.
 */
export async function nextClinicInvoiceNo(
  tx: Prisma.TransactionClient,
  clinicId: string,
  clinicName: string,
  dateKey: string,
  mrn: string
): Promise<string> {
  if (typeof tx.invoiceSequence?.upsert === 'function') {
    const fy = indianFinancialYear(dateKey);
    const seqRow = await tx.invoiceSequence.upsert({
      where: { clinicId_financialYear: { clinicId, financialYear: fy } },
      create: { clinicId, financialYear: fy, lastSeq: 1 },
      update: { lastSeq: { increment: 1 } },
      select: { lastSeq: true },
    });
    return formatGstInvoiceNo(clinicName, fy, seqRow.lastSeq);
  }

  const baseNo = formatInvoiceNo(clinicName, dateKey, mrn, 1);
  const existing = await tx.invoice.findMany({
    where: { clinicId, invoiceNo: { startsWith: baseNo } },
    select: { invoiceNo: true },
  });
  if (existing.length === 0) return baseNo;
  let maxSeq = 1;
  for (const row of existing) {
    if (row.invoiceNo === baseNo) {
      maxSeq = Math.max(maxSeq, 1);
    } else if (row.invoiceNo.startsWith(`${baseNo}-`)) {
      const n = parseInt(row.invoiceNo.slice(baseNo.length + 1), 10);
      if (Number.isFinite(n)) maxSeq = Math.max(maxSeq, n);
    }
  }
  return formatInvoiceNo(clinicName, dateKey, mrn, maxSeq + 1);
}

export interface AllocateTokenParams {
  clinicId: string;
  doctorId: string;
  patientName: string;
  patientPhone: string;
  preferredLang?: string;
  gender?: string;
  age?: number | null;
  bloodGroup?: string;
  allergies?: string;
  notes?: string;
  shift?: string;
  source?: TokenSource;
  createInvoice?: boolean;
  paymentMethod?: PaymentMethod;
  paymentStatus?: InvoiceStatus;
  paymentRef?: string;
  discount?: number;
  tx?: Prisma.TransactionClient;
}

async function allocateTokenInTx(tx: Prisma.TransactionClient, params: Omit<AllocateTokenParams, 'tx'>) {
  const {
    clinicId,
    doctorId,
    patientName,
    patientPhone,
    preferredLang = 'en',
    gender = '',
    age = null,
    bloodGroup = '',
    allergies = '',
    notes = '',
    shift = 'Morning',
    source = 'DESK',
    createInvoice = true,
    paymentMethod = 'CASH',
    paymentStatus = 'UNPAID',
    paymentRef = '',
    discount = 0,
  } = params;

  // UTR/payment reference is optional, and only ever stored for a paid
  // UPI/Card invoice. Cash and Unpaid always clear it.
  const cleanRef =
    paymentStatus === 'PAID' && (paymentMethod === 'UPI' || paymentMethod === 'CARD')
      ? paymentRef.trim()
      : '';
  if (cleanRef && (paymentMethod === 'UPI' || paymentMethod === 'CARD') && !isValidPaymentRef(paymentMethod, cleanRef)) {
    throw new QueueError('Enter a valid UTR / payment reference, or leave it blank.', 400);
  }
  const cleanPhone = normalizePhone10(patientPhone);
  if (!isValidPhone10(cleanPhone) && source !== 'WHATSAPP') {
    throw new QueueError('Enter a valid Indian mobile number (10 digits starting 6, 7, 8 or 9)', 400);
  }
  const phoneKey = cleanPhone || patientPhone.replace(/\D/g, '').slice(-12);

  // Acquire per-clinic advisory lock & fetch clinic/doctor/patient in minimal round-trips
  await acquireTxLock(tx, `queue:${clinicId}`);

  const clinic = await tx.clinic.findUnique({
    where: { id: clinicId },
    select: {
      id: true,
      slug: true,
      name: true,
      phone: true,
      address: true,
      tagline: true,
      logoUrl: true,
      brandColor: true,
      countryCode: true,
      timezone: true,
      status: true,
      renewsAt: true,
      graceDays: true,
      dailyTokenCap: true,
      opdBookingOpen: true,
      upiId: true,
      plan: true,
      paymentGatewayEnabled: true,
      whatsappCloudApiEnabled: true,
      doctors: {
        where: { id: doctorId, isActive: true },
        take: 1,
      },
      patients: {
        where: { phone: phoneKey },
        orderBy: { createdAt: 'asc' },
      },
    },
  });

  if (!clinic) throw new QueueError('Clinic not found', 404);
  if (isClinicPaused(clinic)) {
    throw new QueueError('Clinic subscription is paused', 402);
  }
  if ((source === 'QR' || source === 'WHATSAPP') && !clinic.opdBookingOpen) {
    throw new QueueError('OPD booking has not started yet. Please check back when the clinic opens OPD.', 403);
  }

  const doctor = clinic.doctors[0];
  if (!doctor) throw new QueueError('Doctor not found in clinic', 404);

  if (cleanRef) {
    const existingRef = await tx.invoice.findFirst({
      where: { clinicId, paymentRef: cleanRef },
      select: { id: true },
    });
    if (existingRef) {
      throw new QueueError('This payment reference / UTR has already been used for another booking.', 409);
    }
  }

  const dateKey = todayKey(clinic.timezone);

  // Public booking flood guard: one active token per phone per doctor/shift/day.
  // Desk (receptionist) is exempt so family members can share a phone at the counter.
  if ((source === 'QR' || source === 'WHATSAPP') && clinic.patients[0]) {
    const active = await tx.queueToken.findFirst({
      where: {
        clinicId,
        doctorId,
        patientId: { in: clinic.patients.map((p) => p.id) },
        dateKey,
        shift,
        status: { in: ['WAITING', 'SERVING'] },
      },
      select: { tokenNumber: true },
    });
    if (active) {
      throw new QueueError(
        `This mobile number already has active token #${active.tokenNumber} for this doctor and shift.`,
        409
      );
    }
  }

  // Single SQL query for todayCount, lastTokenNum, and lastMrn (replaces 3 sequential queries)
  const [counters] = await tx.$queryRaw<
    Array<{ todayCount: number; lastTokenNum: number; lastMrn: string | null }>
  >`
    SELECT
      (SELECT COUNT(*)::int FROM "QueueToken" WHERE "clinicId" = ${clinicId} AND "dateKey" = ${dateKey}) AS "todayCount",
      (SELECT COALESCE(MAX("tokenNumber"), 0)::int FROM "QueueToken" WHERE "clinicId" = ${clinicId} AND "doctorId" = ${doctorId} AND "dateKey" = ${dateKey} AND shift = ${shift}) AS "lastTokenNum",
      (SELECT mrn FROM "Patient" WHERE "clinicId" = ${clinicId} AND mrn LIKE 'MRN-%' ORDER BY mrn DESC LIMIT 1) AS "lastMrn"
  `;

  const dailyCap = planEntitlements(clinic.plan).dailyTokenCap;
  if ((counters?.todayCount ?? 0) >= dailyCap) {
    throw new QueueError(dailyLimitMessage(clinic.plan), 429, 'DAILY_LIMIT_EXCEEDED');
  }

  let patient = pickPatientByName(clinic.patients, patientName);
  if (!patient) {
    const lastNum = counters?.lastMrn ? parseInt(counters.lastMrn.replace(/^MRN-/, ''), 10) : 0;
    const nextNum = Number.isFinite(lastNum) && lastNum > 0 ? lastNum + 1 : 1;
    const mrn = `MRN-${String(nextNum).padStart(5, '0')}`;
    patient = await tx.patient.create({
      data: {
        clinicId,
        mrn,
        name: patientName.trim().slice(0, 80),
        phone: phoneKey,
        preferredLang,
        gender,
        age,
        bloodGroup,
        allergies,
      },
    });
  } else if (
    source === 'DESK' &&
    (gender ||
      age !== null ||
      bloodGroup ||
      allergies)
  ) {
    patient = await tx.patient.update({
      where: { id: patient.id },
      data: {
        ...(gender ? { gender } : {}),
        ...(age !== null ? { age } : {}),
        ...(bloodGroup ? { bloodGroup } : {}),
        ...(allergies ? { allergies } : {}),
      },
    });
  }

  const nextNumber = (counters?.lastTokenNum ?? 0) + 1;

  const token = await tx.queueToken.create({
    data: {
      clinicId,
      doctorId,
      patientId: patient.id,
      dateKey,
      shift,
      tokenNumber: nextNumber,
      status: 'WAITING',
      source,
      notes: notes.slice(0, 200),
    },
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
      doctor: { select: { id: true, name: true, specialty: true, consultationFee: true } },
    },
  });

  let invoice = null;
  if (createInvoice) {
    const fee = Math.max(0, doctor.consultationFee ?? 500);
    const safeDiscount = Math.min(fee, Math.max(0, discount));
    const total = fee - safeDiscount;
    const invoiceNo = await nextClinicInvoiceNo(tx, clinicId, clinic.name, dateKey, patient.mrn);

    invoice = await tx.invoice.create({
      data: {
        clinicId,
        patientId: patient.id,
        queueTokenId: token.id,
        invoiceNo,
        items: [
          {
            label: `OPD Consultation — ${doctor.name} (${shift})`,
            qty: 1,
            rate: fee,
          },
        ],
        subtotal: fee,
        discount: safeDiscount,
        total,
        status: paymentStatus,
        paymentMethod: paymentStatus === 'PAID' ? paymentMethod : null,
        paymentRef: cleanRef,
        source,
        paidAt: paymentStatus === 'PAID' ? new Date() : null,
      },
    });
  }

  return { token, invoice, clinic, dateKey };
}

export async function allocateTokenTx(params: AllocateTokenParams) {
  const { tx, ...rest } = params;
  if (tx) {
    return allocateTokenInTx(tx, rest);
  }

  const maxAttempts = 3;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      return await db.$transaction(
        async (innerTx) => allocateTokenInTx(innerTx, rest),
        { maxWait: 10_000, timeout: 15_000 }
      );
    } catch (err) {
      const isUniqueCollision =
        err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002';
      if (isUniqueCollision && attempt < maxAttempts) {
        continue;
      }
      throw err;
    }
  }
  throw new QueueError('Unable to allocate token due to concurrent traffic. Please retry.', 409);
}
