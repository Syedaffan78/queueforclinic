'use client';

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, MessageCircle, Plus, QrCode, RefreshCw, Send, ShieldCheck, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { isValidPhone10, sanitizeDigits } from '@/lib/domain';

interface BridgeLogEntry {
  time: string;
  to: string;
  status: string;
  detail: string;
}

interface BridgeStatus {
  configured: boolean;
  reachable: boolean;
  ready: boolean;
  step: string;
  lastError: string;
  connectedNumber: string;
  qrDataUrl: string;
  requireApproval: boolean;
  allowedPhones: string[];
  recentLogs: BridgeLogEntry[];
}

export function WhatsAppBridgeCard({ clinicName = 'QueueFlow OPD' }: { clinicName?: string }) {
  const qc = useQueryClient();
  const [phoneInput, setPhoneInput] = useState('');
  const [testPhone, setTestPhone] = useState('');
  const [testMessage, setTestMessage] = useState(
    `Hello from ${clinicName}! Your direct WhatsApp OPD booking & PDF invoice notifications are active.`
  );

  const { data, isLoading, refetch, isFetching } = useQuery<BridgeStatus>({
    queryKey: ['whatsapp-bridge-status'],
    queryFn: async () => {
      const res = await fetch('/api/whatsapp/bridge', { cache: 'no-store' });
      if (!res.ok) throw new Error('Unable to load WhatsApp bridge status');
      return res.json();
    },
    refetchInterval: (query) => (query.state.data?.ready ? 10_000 : 3_000),
  });

  const allowMutation = useMutation({
    mutationFn: async (payload: { mode: 'add' | 'remove'; phone: string }) => {
      const res = await fetch('/api/whatsapp/bridge', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'allowlist', ...payload }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(typeof body?.error === 'string' ? body.error : 'Failed to update approved numbers');
      return body;
    },
    onSuccess: (_res, vars) => {
      if (vars.mode === 'add') {
        if (!testPhone) setTestPhone(vars.phone);
        setPhoneInput('');
        toast.success(`Approved ${vars.phone} for live WhatsApp delivery.`);
      } else {
        toast.success(`Removed ${vars.phone} from approved numbers.`);
      }
      qc.invalidateQueries({ queryKey: ['whatsapp-bridge-status'] });
    },
    onError: (err: Error) => toast.error(err.message),
  });

  const sendTestMutation = useMutation({
    mutationFn: async () => {
      const clean = sanitizeDigits(testPhone, 10);
      if (!isValidPhone10(clean)) throw new Error('Enter a valid approved 10-digit WhatsApp number.');
      const res = await fetch('/api/whatsapp/bridge', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'send_test',
          phone: clean,
          countryCode: '91',
          message: testMessage.trim(),
        }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(typeof body?.error === 'string' ? body.error : 'WhatsApp test send failed');
      return body;
    },
    onSuccess: () => {
      toast.success('Test WhatsApp message sent!');
      qc.invalidateQueries({ queryKey: ['whatsapp-bridge-status'] });
    },
    onError: (err: Error) => toast.error(err.message),
  });

  return (
    <Card surface="white" className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-black/[0.06] pb-4">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-full bg-emerald-500/10 text-emerald-700">
            <MessageCircle className="h-5 w-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-[18px] font-semibold text-[var(--color-ink-black)]">
                Direct WhatsApp Dispatch
              </h2>
              {data?.ready ? (
                <Badge variant="success">
                  Connected {data.connectedNumber ? `(+${data.connectedNumber})` : ''}
                </Badge>
              ) : data?.reachable ? (
                <Badge variant="marigold">Scan QR to Link</Badge>
              ) : (
                <Badge variant="ember">{isLoading ? 'Checking…' : 'Bridge Offline'}</Badge>
              )}
            </div>
            <p className="text-[13px] text-[var(--color-graphite)]">
              Automatically sends OPD tokens, live queue links, and PDF invoices from your linked WhatsApp.
            </p>
          </div>
        </div>
        <Button type="button" size="sm" variant="subtle" onClick={() => refetch()} disabled={isFetching}>
          <RefreshCw className={`h-3.5 w-3.5 ${isFetching ? 'animate-spin' : ''}`} />
          Refresh
        </Button>
      </div>

      <div className="grid gap-5 lg:grid-cols-12">
        {/* Left: QR Scanner or Connected Status */}
        <div className="rounded-2xl border border-black/[0.08] bg-[var(--color-paper-warmth)]/60 p-4 text-center lg:col-span-5">
          {data?.ready ? (
            <div className="flex h-full min-h-[210px] flex-col items-center justify-center space-y-2.5">
              <span className="inline-flex h-12 w-12 items-center justify-center rounded-full bg-emerald-600 text-white">
                <CheckCircle2 className="h-6 w-6" />
              </span>
              <h3 className="text-[16px] font-semibold text-[var(--color-ink-black)]">
                WhatsApp Linked &amp; Ready
              </h3>
              <p className="max-w-xs text-[12px] text-[var(--color-graphite)]">
                {data.connectedNumber
                  ? `Active sender: +${data.connectedNumber}. Approved bookings will receive instant confirmations & PDF bills.`
                  : 'Approved bookings will receive instant confirmations & PDF bills.'}
              </p>
            </div>
          ) : data?.qrDataUrl ? (
            <div className="space-y-2.5">
              <img
                src={data.qrDataUrl}
                alt="WhatsApp Link QR"
                className="mx-auto h-48 w-48 rounded-2xl border border-black/[0.08] bg-white p-2"
              />
              <p className="text-[12px] font-medium text-[var(--color-charcoal)]">
                Open WhatsApp on phone → Linked Devices → Link a Device
              </p>
              <p className="text-[11px] text-[var(--color-stone)]">QR refreshes automatically every 3 seconds.</p>
            </div>
          ) : (
            <div className="flex h-full min-h-[210px] flex-col items-center justify-center space-y-2 text-[13px] text-[var(--color-stone)]">
              <QrCode className="h-8 w-8 opacity-50" />
              <p className="font-medium text-[var(--color-charcoal)]">
                {data?.reachable ? `Preparing QR (${data.step})…` : 'WhatsApp Bridge Not Reachable'}
              </p>
              {data?.lastError ? <p className="text-[12px] text-[var(--color-vermillion)]">{data.lastError}</p> : null}
            </div>
          )}
        </div>

        {/* Right: Recipient Safety Lock & Approved Test Send */}
        <div className="space-y-4 lg:col-span-7">
          <div className="rounded-2xl border border-black/[0.08] bg-white p-4 space-y-3">
            <div className="flex items-start gap-2">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" />
              <div>
                <h3 className="text-[14px] font-semibold text-[var(--color-ink-black)]">
                  Approved Recipient Numbers (Safety Lock)
                </h3>
                <p className="text-[12px] text-[var(--color-graphite)]">
                  During testing, real WhatsApp messages and PDF bills are only sent to numbers listed below.
                </p>
              </div>
            </div>

            <form
              className="flex gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                const clean = sanitizeDigits(phoneInput, 10);
                if (!isValidPhone10(clean)) {
                  toast.error('Enter a valid 10-digit WhatsApp mobile number.');
                  return;
                }
                allowMutation.mutate({ mode: 'add', phone: clean });
              }}
            >
              <Input
                type="tel"
                inputMode="numeric"
                maxLength={10}
                placeholder="10-digit WhatsApp number (e.g. 9845011223)"
                value={phoneInput}
                onChange={(e) => setPhoneInput(sanitizeDigits(e.target.value, 10))}
                className="tabular-nums"
              />
              <Button type="submit" size="sm" disabled={allowMutation.isPending} className="shrink-0">
                <Plus className="h-4 w-4" />
                Approve Number
              </Button>
            </form>

            {(data?.allowedPhones?.length ?? 0) > 0 ? (
              <div className="flex flex-wrap gap-2 pt-1">
                {data!.allowedPhones.map((ph) => (
                  <span
                    key={ph}
                    className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/25 bg-emerald-500/[0.08] px-3 py-1 text-[12px] font-medium text-emerald-800 tabular-nums"
                  >
                    +91 {ph}
                    <button
                      type="button"
                      aria-label={`Remove ${ph}`}
                      onClick={() => allowMutation.mutate({ mode: 'remove', phone: ph })}
                      className="text-emerald-700 hover:text-[var(--color-vermillion)] cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </span>
                ))}
              </div>
            ) : (
              <p className="text-[12px] text-amber-800">
                No numbers approved yet — add your own 10-digit WhatsApp number above before testing live delivery.
              </p>
            )}
          </div>

          <div className="rounded-2xl border border-black/[0.08] bg-white p-4 space-y-2.5">
            <h3 className="text-[14px] font-semibold text-[var(--color-ink-black)]">
              Approve &amp; Send Test Message
            </h3>
            <div className="grid gap-2 sm:grid-cols-12">
              <div className="sm:col-span-4">
                <Input
                  type="tel"
                  inputMode="numeric"
                  maxLength={10}
                  placeholder="Approved 10-digit phone"
                  value={testPhone}
                  onChange={(e) => setTestPhone(sanitizeDigits(e.target.value, 10))}
                  className="tabular-nums"
                />
              </div>
              <div className="sm:col-span-8">
                <Input
                  placeholder="Message preview to approve and send"
                  value={testMessage}
                  onChange={(e) => setTestMessage(e.target.value)}
                />
              </div>
            </div>
            <div className="flex items-center justify-between gap-2 pt-1">
              <span className="text-[11px] text-[var(--color-stone)]">
                Sends only when WhatsApp is linked and the number is approved above.
              </span>
              <Button
                type="button"
                size="sm"
                disabled={sendTestMutation.isPending || !data?.ready}
                onClick={() => sendTestMutation.mutate()}
              >
                <Send className="h-3.5 w-3.5" />
                {sendTestMutation.isPending ? 'Sending…' : 'Send Approved Test'}
              </Button>
            </div>
          </div>
        </div>
      </div>

      {(data?.recentLogs?.length ?? 0) > 0 && (
        <div className="rounded-xl border border-black/[0.06] bg-[var(--color-paper-warmth)]/60 p-3 space-y-1.5">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--color-stone)]">
            Recent WhatsApp Dispatch Log
          </div>
          <div className="max-h-32 overflow-y-auto space-y-1 font-mono text-[11px]">
            {data!.recentLogs.slice(0, 8).map((log, i) => (
              <div key={`${log.time}-${i}`} className="flex flex-wrap items-center gap-2 text-[var(--color-charcoal)]">
                <span className="text-[var(--color-stone)]">{new Date(log.time).toLocaleTimeString()}</span>
                <span
                  className={
                    log.status === 'SENT'
                      ? 'font-semibold text-emerald-700'
                      : log.status.startsWith('BLOCKED') || log.status === 'ERROR'
                      ? 'font-semibold text-[var(--color-vermillion)]'
                      : 'font-semibold text-amber-800'
                  }
                >
                  [{log.status}]
                </span>
                <span>{log.to}</span>
                <span className="text-[var(--color-graphite)]">— {log.detail}</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </Card>
  );
}
