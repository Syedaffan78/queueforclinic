import { z } from 'zod';
import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { requireSuperAdmin } from '@/lib/guard';
import { apiError } from '@/lib/http';

const patchAdminSchema = z.object({
  adminId: z.string().min(1),
  isActive: z.boolean(),
});

export async function GET() {
  try {
    const currentAdmin = await requireSuperAdmin();
    const rows = await db.user.findMany({
      where: { role: 'SUPER_ADMIN' },
      orderBy: [{ isActive: 'desc' }, { createdAt: 'desc' }],
      select: {
        id: true,
        name: true,
        email: true,
        isActive: true,
        activeSessionId: true,
        createdAt: true,
        updatedAt: true,
      },
    });

    // Never expose raw session tokens or password hashes to the client.
    const admins = rows.map((u) => ({
      id: u.id,
      name: u.name,
      email: u.email,
      isActive: u.isActive,
      isSignedIn: Boolean(u.isActive && u.activeSessionId),
      isYou: u.id === currentAdmin.id,
      createdAt: u.createdAt.toISOString(),
      updatedAt: u.updatedAt.toISOString(),
    }));

    const summary = {
      total: admins.length,
      activeAccounts: admins.filter((a) => a.isActive).length,
      inactiveAccounts: admins.filter((a) => !a.isActive).length,
      currentlySignedIn: admins.filter((a) => a.isSignedIn).length,
    };

    return NextResponse.json({ summary, admins });
  } catch (err) {
    return apiError(err);
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const currentAdmin = await requireSuperAdmin();
    const parsed = patchAdminSchema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid request' }, { status: 400 });
    }

    const { adminId, isActive } = parsed.data;
    if (adminId === currentAdmin.id && !isActive) {
      return NextResponse.json(
        { error: 'You cannot deactivate your own Super Admin account.' },
        { status: 400 }
      );
    }

    const result = await db.$transaction(async (tx) => {
      const target = await tx.user.findUnique({
        where: { id: adminId },
        select: { id: true, email: true, role: true, isActive: true },
      });
      if (!target || target.role !== 'SUPER_ADMIN') {
        return { error: 'Super Admin account not found.', status: 404 as const };
      }
      if (!isActive && target.isActive) {
        const activeCount = await tx.user.count({
          where: { role: 'SUPER_ADMIN', isActive: true },
        });
        if (activeCount <= 1) {
          return {
            error: 'Cannot deactivate the last active Super Admin.',
            status: 409 as const,
          };
        }
      }

      const updated = await tx.user.update({
        where: { id: adminId },
        data: {
          isActive,
          // Immediately revoke active sessions on deactivation.
          ...(isActive ? {} : { activeSessionId: null }),
        },
        select: { id: true, email: true, name: true, isActive: true },
      });

      await tx.auditLog.create({
        data: {
          userId: currentAdmin.id,
          action: 'ADMIN_STATUS_UPDATED',
          entityType: 'User',
          entityId: adminId,
          metadata: {
            targetEmail: updated.email,
            isActive: updated.isActive,
            updatedBy: currentAdmin.email,
          },
        },
      });

      return { admin: updated };
    });

    if ('error' in result) {
      return NextResponse.json({ error: result.error }, { status: result.status });
    }

    return NextResponse.json({ ok: true, admin: result.admin });
  } catch (err) {
    return apiError(err);
  }
}
