import { db } from '@/lib/db';

export type AlertSeverity = 'INFO' | 'WARN' | 'CRITICAL';

export interface AlertOptions {
  context?: string;
  severity?: AlertSeverity;
  clinicId?: string | null;
}

function getWebhookUrl(): string | undefined {
  return process.env.GOOGLE_CHAT_WEBHOOK_URL || process.env.ERROR_WEBHOOK_URL;
}

function redactSensitiveText(input: string): string {
  return input
    .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, '[email]')
    .replace(/(?:\+?\d[\s-]?){10,14}/g, '[phone]')
    .replace(/Bearer\s+[A-Za-z0-9._-]+/gi, 'Bearer [redacted]');
}

export async function sendGoogleChatAlert(text: string): Promise<{ sent: boolean; configured: boolean }> {
  const url = getWebhookUrl();
  if (!url) return { sent: false, configured: false };
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: AbortSignal.timeout(5_000),
      body: JSON.stringify({ text: redactSensitiveText(text) }),
    });
    return { sent: res.ok, configured: true };
  } catch {
    return { sent: false, configured: true };
  }
}

/**
 * Logs system errors/anomalies to AuditLog (for the Super Admin Action Required page)
 * and pushes a real-time alert to Google Chat webhook (GOOGLE_CHAT_WEBHOOK_URL or ERROR_WEBHOOK_URL).
 * Never throws so caller error handling is unaffected.
 */
export function reportError(err: unknown, contextOrOpts?: string | AlertOptions) {
  const opts: AlertOptions =
    typeof contextOrOpts === 'string' ? { context: contextOrOpts } : (contextOrOpts ?? {});
  const context = opts.context ?? 'error';
  const severity: AlertSeverity = opts.severity ?? 'CRITICAL';
  const rawMessage = err instanceof Error ? err.message : String(err);
  const message = redactSensitiveText(rawMessage).slice(0, 500);

  console.error(`[${severity}] ${context}`, message);

  // Persist to AuditLog without blocking or throwing
  void db.auditLog
    .create({
      data: {
        clinicId: opts.clinicId ?? null,
        action: 'SYSTEM_ALERT',
        entityType: 'System',
        entityId: context.slice(0, 120),
        metadata: {
          severity,
          context,
          message,
        },
      },
    })
    .catch(() => undefined);

  const label = severity === 'CRITICAL' ? 'CRITICAL' : severity === 'WARN' ? 'WARN' : 'INFO';
  const text = `[${label}] QueueForClinic (${context}): ${message}`;
  void sendGoogleChatAlert(text);
}
