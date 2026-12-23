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

export async function sendGoogleChatAlert(text: string): Promise<{ sent: boolean; configured: boolean }> {
  const url = getWebhookUrl();
  if (!url) return { sent: false, configured: false };
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text }),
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
  const message = err instanceof Error ? err.message : String(err);

  console.error(`[${severity}] ${context}`, err);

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
          message: message.slice(0, 500),
        },
      },
    })
    .catch(() => undefined);

  const label = severity === 'CRITICAL' ? 'CRITICAL' : severity === 'WARN' ? 'WARN' : 'INFO';
  const text = `[${label}] QueueForClinic (${context}): ${message.slice(0, 500)}`;
  void sendGoogleChatAlert(text);
}
