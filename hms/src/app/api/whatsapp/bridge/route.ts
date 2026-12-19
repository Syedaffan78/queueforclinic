import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { isValidPhone10, normalizePhone10 } from '@/lib/domain';
import { AuthError, requireSession } from '@/lib/guard';
import { apiError } from '@/lib/http';

function getBridgeConfig(): { baseUrl: string; secret: string } | null {
  const raw = (process.env.WHATSAPP_WEBHOOK_URL || '').trim();
  if (!raw) return null;
  try {
    const parsed = new URL(raw);
    return {
      baseUrl: `${parsed.protocol}//${parsed.host}`,
      secret: (process.env.WHATSAPP_WEBHOOK_SECRET || '').trim(),
    };
  } catch {
    return null;
  }
}

async function requireBridgeAdmin() {
  const user = await requireSession();
  if (user.role !== 'SUPER_ADMIN' && user.role !== 'CLINIC_ADMIN' && user.role !== 'DOCTOR') {
    throw new AuthError('Admin access required to manage WhatsApp bridge', 403);
  }
  return user;
}

const bridgeActionSchema = z.discriminatedUnion('action', [
  z.object({
    action: z.literal('allowlist'),
    mode: z.enum(['add', 'remove']),
    phone: z.string().refine(isValidPhone10, 'Enter a valid 10-digit mobile number'),
  }),
  z.object({
    action: z.literal('send_test'),
    phone: z.string().refine(isValidPhone10, 'Enter a valid 10-digit mobile number'),
    countryCode: z.string().default('91'),
    message: z.string().trim().min(2, 'Enter a test message').max(800),
  }),
]);

export async function GET() {
  try {
    await requireBridgeAdmin();
    const cfg = getBridgeConfig();
    if (!cfg) {
      return NextResponse.json({
        configured: false,
        reachable: false,
        ready: false,
        step: 'not_configured',
        lastError: 'WHATSAPP_WEBHOOK_URL is not configured.',
        connectedNumber: '',
        qrDataUrl: '',
        requireApproval: true,
        allowedPhones: [],
        recentLogs: [],
      });
    }

    const headers: Record<string, string> = {};
    if (cfg.secret) headers.Authorization = `Bearer ${cfg.secret}`;

    try {
      const res = await fetch(`${cfg.baseUrl}/status`, {
        headers,
        cache: 'no-store',
        signal: AbortSignal.timeout(5_000),
      });
      if (!res.ok) {
        return NextResponse.json({
          configured: true,
          reachable: false,
          ready: false,
          step: 'auth_or_bridge_error',
          lastError: `Bridge returned HTTP ${res.status}`,
          connectedNumber: '',
          qrDataUrl: '',
          requireApproval: true,
          allowedPhones: [],
          recentLogs: [],
        });
      }
      const data = await res.json();
      return NextResponse.json({
        configured: true,
        reachable: true,
        ...data,
      });
    } catch {
      return NextResponse.json({
        configured: true,
        reachable: false,
        ready: false,
        step: 'offline',
        lastError: 'WhatsApp bridge service is offline.',
        connectedNumber: '',
        qrDataUrl: '',
        requireApproval: true,
        allowedPhones: [],
        recentLogs: [],
      });
    }
  } catch (err) {
    return apiError(err);
  }
}

export async function POST(req: NextRequest) {
  try {
    await requireBridgeAdmin();
    const cfg = getBridgeConfig();
    if (!cfg) {
      return NextResponse.json({ error: 'WHATSAPP_WEBHOOK_URL is not configured.' }, { status: 400 });
    }

    const parsed = bridgeActionSchema.safeParse(await req.json());
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Invalid WhatsApp bridge request' },
        { status: 400 }
      );
    }

    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (cfg.secret) headers.Authorization = `Bearer ${cfg.secret}`;

    const d = parsed.data;
    if (d.action === 'allowlist') {
      const res = await fetch(`${cfg.baseUrl}/allowlist`, {
        method: 'POST',
        headers,
        signal: AbortSignal.timeout(5_000),
        body: JSON.stringify({ action: d.mode, phone: normalizePhone10(d.phone) }),
      });
      const body = await res.json().catch(() => ({}));
      return NextResponse.json(body, { status: res.status });
    }

    const phone10 = normalizePhone10(d.phone);
    const cc = d.countryCode.replace(/\D/g, '') || '91';
    const res = await fetch(`${cfg.baseUrl}/send`, {
      method: 'POST',
      headers,
      signal: AbortSignal.timeout(15_000),
      body: JSON.stringify({
        to: `${cc}${phone10}`,
        message: d.message,
      }),
    });
    const body = await res.json().catch(() => ({}));
    return NextResponse.json(body, { status: res.status });
  } catch (err) {
    return apiError(err);
  }
}
