import { NextRequest, NextResponse } from 'next/server';
import bcrypt from 'bcryptjs';
import crypto from 'node:crypto';
import { z } from 'zod';
import { ModuleKey } from '@prisma/client';
import { acquireTxLock, db } from '@/lib/db';
import { formatOpdHoursFromShifts, hasReportsPlan, isSafeLogoUrl, MAX_LOGO_DATA_URI_LEN, planEntitlements } from '@/lib/domain';
import { sendWelcomeEmail } from '@/lib/email';
import { verifyEmailDeliverable } from '@/lib/email-server';
import { requireTenantSession, requireDoctor } from '@/lib/guard';
import { apiError } from '@/lib/http';

const patchSettingsSchema = z.discriminatedUnion('kind', [
  z.object({
    kind: z.literal('CLINIC'),
    name: z.string().min(2).max(80),
    phone: z.string().optional(),
    address: z.string().optional(),
    tagline: z.string().optional(),
    logoUrl: z
      .string()
      .max(MAX_LOGO_DATA_URI_LEN)
      .refine((v) => isSafeLogoUrl(v, { allowEmpty: true, allowRelative: true }), 'Invalid or unsafe logo URL')
      .optional(),
    brandColor: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
    upiId: z.string().optional(),
    opdHours: z.string().optional(),
  }),
  z.object({
    kind: z.literal('SHIFT_TIMINGS'),
    shiftTimings: z.object({
      Morning: z.object({ start: z.string(), end: z.string(), enabled: z.boolean() }),
      Evening: z.object({ start: z.string(), end: z.string(), enabled: z.boolean() }),
    }),
  }),
  z.object({
    kind: z.literal('ADD_DOCTOR'),
    name: z.string().min(2).max(80),
    specialty: z.string().min(2).max(80),
    consultationFee: z.number().int().min(0).max(50000).default(500),
    defaultMins: z.number().int().min(2).max(60).default(10),
  }),
  z.object({
    kind: z.literal('UPDATE_DOCTOR_FEE'),
    doctorId: z.string().min(1),
    consultationFee: z.number().int().min(0).max(50000),
  }),
  z.object({
    kind: z.literal('ADD_STAFF'),
    name: z.string().trim().min(2).max(80),
    email: z.string().trim().email(),
    password: z.string().min(8, 'Password must be at least 8 characters').max(100),
    role: z.enum(['DOCTOR', 'RECEPTIONIST']),
  }),
  z.object({
    kind: z.literal('CHANGE_RECEPTION_EMAIL'),
    name: z.string().trim().min(2).max(80),
    email: z.string().trim().email(),
  }),
  z.object({
    kind: z.literal('PERMISSION'),
    role: z.enum(['DOCTOR', 'RECEPTIONIST']),
    moduleKey: z.nativeEnum(ModuleKey),
    canRead: z.boolean(),
    canCreate: z.boolean(),
    canUpdate: z.boolean(),
    canDelete: z.boolean(),
  }),
]);

export async function GET(req: NextRequest) {
  try {
    const { clinicId, user } = await requireTenantSession('SETTINGS', 'canRead'); requireDoctor(user);
    const [clinic, doctors, staff, modules, rolePermissions] = await Promise.all([
      db.clinic.findUniqueOrThrow({ where: { id: clinicId } }),
      db.doctor.findMany({ where: { clinicId }, orderBy: { createdAt: 'asc' } }),
      db.user.findMany({
        where: { clinicId },
        select: {
          id: true,
          name: true,
          email: true,
          role: true,
          isActive: true,
          userPermissions: true,
        },
        orderBy: { createdAt: 'asc' },
      }),
      db.clinicModule.findMany({ where: { clinicId } }),
      db.rolePermission.findMany({ where: { clinicId } }),
    ]);

    const ent = planEntitlements(clinic.plan);
    return NextResponse.json({
      clinic: { ...clinic, maxDoctors: ent.maxDoctors, dailyTokenCap: ent.dailyTokenCap },
      doctors,
      staff,
      modules: hasReportsPlan(clinic.plan) ? modules : modules.filter((m) => m.moduleKey !== 'OPD_BILLING'),
      rolePermissions: hasReportsPlan(clinic.plan) ? rolePermissions : rolePermissions.filter((m) => m.moduleKey !== 'OPD_BILLING'),
    });
  } catch (err) {
    return apiError(err);
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const parsed = patchSettingsSchema.safeParse(await req.json());
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
    }
    const d = parsed.data;

    if (d.kind === 'SHIFT_TIMINGS') {
      const { clinicId, user } = await requireTenantSession('SETTINGS', 'canUpdate'); requireDoctor(user);
      const opdHours = formatOpdHoursFromShifts(d.shiftTimings);
      const clinic = await db.clinic.update({
        where: { id: clinicId },
        data: {
          shiftTimings: d.shiftTimings,
          opdHours,
        },
      });
      return NextResponse.json({ clinic });
    }

    const { clinicId, user } = await requireTenantSession('SETTINGS', 'canUpdate'); requireDoctor(user);
    if (false) {
      return NextResponse.json({ error: 'Clinic Admin access required' }, { status: 403 });
    }

    if (d.kind === 'CLINIC') {
      const clinic = await db.clinic.update({
        where: { id: clinicId },
        data: {
          name: d.name,
          ...(d.phone !== undefined ? { phone: d.phone } : {}),
          ...(d.address !== undefined ? { address: d.address } : {}),
          ...(d.tagline !== undefined ? { tagline: d.tagline } : {}),
          ...(d.logoUrl !== undefined ? { logoUrl: d.logoUrl } : {}),
          ...(d.brandColor !== undefined ? { brandColor: d.brandColor } : {}),
          ...(d.upiId !== undefined ? { upiId: d.upiId } : {}),
          ...(d.opdHours !== undefined ? { opdHours: d.opdHours } : {}),
        },
      });
      return NextResponse.json({ clinic });
    }

    if (d.kind === 'ADD_DOCTOR') {
      const outcome = await db.$transaction(async (tx) => {
        await acquireTxLock(tx, `doctors:${clinicId}`);
        const [clinic, count] = await Promise.all([
          tx.clinic.findUniqueOrThrow({ where: { id: clinicId }, select: { plan: true } }),
          tx.doctor.count({ where: { clinicId, isActive: true } }),
        ]);
        const maxDoctors = planEntitlements(clinic.plan).maxDoctors;
        if (count >= maxDoctors) {
          return { limitReached: true as const, maxDoctors, doctor: null };
        }
        const doctor = await tx.doctor.create({
          data: {
            clinicId,
            name: d.name,
            specialty: d.specialty,
            consultationFee: d.consultationFee,
            defaultMins: d.defaultMins,
          },
        });
        return { limitReached: false as const, maxDoctors, doctor };
      });
      if (outcome.limitReached) {
        return NextResponse.json(
          { error: `Plan allows up to ${outcome.maxDoctors} active doctors` },
          { status: 403 }
        );
      }
      return NextResponse.json({ doctor: outcome.doctor }, { status: 201 });
    }

    if (d.kind === 'UPDATE_DOCTOR_FEE') {
      const updated = await db.doctor.updateMany({
        where: { id: d.doctorId, clinicId },
        data: { consultationFee: d.consultationFee },
      });
      if (updated.count === 0) return NextResponse.json({ error: 'Doctor not found' }, { status: 404 });
      return NextResponse.json({ ok: true, consultationFee: d.consultationFee });
    }

    if (d.kind === 'ADD_STAFF') return NextResponse.json({ error: 'Use Reception Login change in Settings.' }, { status: 400 });
    if (d.kind === 'CHANGE_RECEPTION_EMAIL') {
      const email = d.email.toLowerCase().trim();
      const check = await verifyEmailDeliverable(email);
      if (!check.valid) return NextResponse.json({ error: check.reason || 'Invalid email' }, { status: 400 });
      const conflict = await db.user.findUnique({ where: { email }, select: { id: true, clinicId: true, role: true } });
      const reception = await db.user.findFirst({ where: { clinicId, role: 'RECEPTIONIST' }, orderBy: { createdAt: 'asc' } });
      if (conflict && conflict.id !== reception?.id) return NextResponse.json({ error: 'This Gmail is already used by another login.' }, { status: 409 });
      const temporaryPassword = `Qfc-${crypto.randomBytes(6).toString('base64url')}`;
      const passwordHash = await bcrypt.hash(temporaryPassword, 10);
      const updated = reception
        ? await db.user.update({ where: { id: reception.id }, data: { name: d.name, email, passwordHash, isActive: true }, select: { id: true, name: true, email: true, role: true } })
        : await db.user.create({ data: { name: d.name, email, passwordHash, role: 'RECEPTIONIST', clinicId }, select: { id: true, name: true, email: true, role: true } });
      const clinic = await db.clinic.findUniqueOrThrow({ where: { id: clinicId }, select: { name: true, slug: true } });
      const origin = process.env.NEXT_PUBLIC_APP_URL || req.nextUrl.origin;
      const emailResult = await sendWelcomeEmail({ to: email, recipientName: d.name, role: 'RECEPTIONIST', hospitalName: clinic.name, hospitalSlug: clinic.slug, temporaryPassword, loginUrl: `${origin.replace(/\/+$/, '')}/login/${clinic.slug}` });
      return NextResponse.json({ reception: updated, emailSent: emailResult.sent, oldSessionRevoked: Boolean(reception) });
    }

    if (d.kind === 'PERMISSION') {
      const updated = await db.rolePermission.upsert({
        where: {
          clinicId_role_moduleKey: { clinicId, role: d.role, moduleKey: d.moduleKey },
        },
        update: {
          canRead: d.canRead,
          canCreate: d.canCreate,
          canUpdate: d.canUpdate,
          canDelete: d.canDelete,
        },
        create: {
          clinicId,
          role: d.role,
          moduleKey: d.moduleKey,
          canRead: d.canRead,
          canCreate: d.canCreate,
          canUpdate: d.canUpdate,
          canDelete: d.canDelete,
        },
      });
      return NextResponse.json({ permission: updated });
    }

    return NextResponse.json({ error: 'Unsupported action' }, { status: 400 });
  } catch (err) {
    return apiError(err);
  }
}
