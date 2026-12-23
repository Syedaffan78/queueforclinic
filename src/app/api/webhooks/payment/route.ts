import crypto from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { apiError } from '@/lib/http';
import {
  claimWebhookEvent,
  deriveWebhookEventKey,
  releaseWebhookEvent,
  settlePaymentIntentIdempotent,
} from '@/lib/payment-intent';
import { resolvePublicBaseUrl } from '@/lib/whatsapp';

function timingSafeStringEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function verifyHmacSha256(raw: string, signature: string | null, secret: string): boolean {
  if (!signature) return false;
  const expected = crypto.createHmac('sha256', secret).update(raw).digest('hex');
  return timingSafeStringEqual(expected, signature);
}

/**
 * Automatic Payment Confirmation Webhook.
 * Supports:
 * 1) Razorpay signed webhooks (X-Razorpay-Signature + RAZORPAY_WEBHOOK_SECRET)
 * 2) Direct UPI Notification Bridge (X-Payment-Secret + PAYMENT_WEBHOOK_SECRET)
 */
export async function POST(req: NextRequest) {
  try {
    const rawBody = await req.text();
    const rzpSig = req.headers.get('x-razorpay-signature');
    const rzpEventId = req.headers.get('x-razorpay-event-id');
    const customSecret = req.headers.get('x-payment-secret');

    const rzpSecret = process.env.RAZORPAY_WEBHOOK_SECRET;
    const paySecret = process.env.PAYMENT_WEBHOOK_SECRET;

    let authSource: 'razorpay' | 'bridge' | null = null;
    if (rzpSecret && rzpSig && verifyHmacSha256(rawBody, rzpSig, rzpSecret)) {
      authSource = 'razorpay';
    } else if (paySecret && customSecret && timingSafeStringEqual(customSecret, paySecret)) {
      authSource = 'bridge';
    }

    if (!authSource) {
      return NextResponse.json({ error: 'Invalid or missing webhook signature' }, { status: 401 });
    }

    let body: Record<string, unknown>;
    try {
      body = JSON.parse(rawBody) as Record<string, unknown>;
    } catch {
      return NextResponse.json({ error: 'Invalid JSON payload' }, { status: 400 });
    }

    const eventKey = deriveWebhookEventKey({
      source: authSource,
      headerEventId: authSource === 'razorpay' ? rzpEventId : req.headers.get('x-webhook-event-id'),
      bodyEventId: body.eventId,
      rawBody,
    });
    if (!(await claimWebhookEvent(eventKey, authSource))) {
      return NextResponse.json({ ok: true, duplicate: true });
    }

    // For Razorpay webhooks, only settle on captured/paid events
    if (authSource === 'razorpay') {
      const event = typeof body.event === 'string' ? body.event : '';
      if (event !== 'payment.captured' && event !== 'order.paid') {
        return NextResponse.json({ ok: true, ignored: event || 'unknown_event' });
      }
    }

    // Extract providerRef & UTR from either Razorpay payload or direct UPI bridge payload
    let providerRef = typeof body.providerRef === 'string' ? body.providerRef.trim() : '';
    let utr = typeof body.utr === 'string' ? body.utr.trim() : '';

    const payload = body.payload as Record<string, unknown> | undefined;
    const paymentEntity = (payload?.payment as Record<string, unknown> | undefined)?.entity as
      | Record<string, unknown>
      | undefined;
    if (paymentEntity) {
      if (authSource === 'razorpay' && paymentEntity.status && paymentEntity.status !== 'captured') {
        return NextResponse.json({ ok: true, ignored: `payment_status_${String(paymentEntity.status)}` });
      }
      const notes = paymentEntity.notes as Record<string, unknown> | undefined;
      if (!providerRef && typeof notes?.providerRef === 'string') {
        providerRef = notes.providerRef.trim();
      }
      const acquirer = paymentEntity.acquirer_data as Record<string, unknown> | undefined;
      if (!utr && typeof acquirer?.rrn === 'string') {
        utr = acquirer.rrn.trim();
      }
      if (!utr && typeof paymentEntity.id === 'string') {
        utr = paymentEntity.id.trim();
      }
    }

    if (!providerRef) {
      return NextResponse.json({ ok: true, ignored: 'missing_provider_ref' });
    }

    const intent = await db.paymentIntent.findFirst({
      where: { providerRef },
      orderBy: { createdAt: 'desc' },
    });
    if (!intent) {
      return NextResponse.json({ error: 'PaymentIntent not found' }, { status: 404 });
    }

    // Verify captured amount & currency against the expected PaymentIntent amount
    if (authSource === 'razorpay' && paymentEntity) {
      const expectedPaise = intent.amount * 100;
      const paidPaise = Number(paymentEntity.amount);
      const currency = String(paymentEntity.currency || '').toUpperCase();
      if (paidPaise !== expectedPaise || currency !== 'INR') {
        return NextResponse.json({ error: 'Payment amount or currency mismatch' }, { status: 400 });
      }
    } else if (authSource === 'bridge' && body.amount !== undefined) {
      if (Number(body.amount) !== intent.amount) {
        return NextResponse.json({ error: 'Payment amount mismatch' }, { status: 400 });
      }
    }

    let settled;
    try {
      settled = await settlePaymentIntentIdempotent({
        intentId: intent.id,
        utr: utr || providerRef,
        baseUrl: resolvePublicBaseUrl(req.nextUrl.origin),
        verifiedByGateway: true,
      });
    } catch (settleErr) {
      await releaseWebhookEvent(eventKey);
      throw settleErr;
    }

    return NextResponse.json({
      ok: true,
      alreadySettled: settled.alreadySettled,
      tokenNumber: settled.booking.tokenNumber,
    });
  } catch (err) {
    return apiError(err);
  }
}
