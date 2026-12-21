'use client';
import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
export function AdminPinGate({ children }: { children: React.ReactNode }) {
  const qc = useQueryClient(); const [pin, setPin] = useState(''); const [code, setCode] = useState(''); const [codeSent, setCodeSent] = useState(false); const [pending, setPending] = useState(false);
  const { data, isLoading } = useQuery({ queryKey: ['admin-pin'], queryFn: async () => { const r = await fetch('/api/admin-pin'); if (!r.ok) throw new Error('PIN check failed'); return r.json() as Promise<{ hasPin: boolean; unlocked: boolean }>; } });
  if (isLoading) return <p className="p-6 text-sm">Checking Doctor PIN…</p>;
  if (data?.unlocked) return <>{children}</>;
  const post = async (body: unknown) => { const r = await fetch('/api/admin-pin', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }); return { r, b: await r.json().catch(() => ({})) }; };
  const requestCode = async () => { if (pending) return; setPending(true); try { const { r, b } = await post({ action: 'request-code' }); if (!r.ok) { toast.error(b.error || 'Could not send code'); return; } setCodeSent(true); toast.success(b.message || 'Code sent to clinic Gmail'); } finally { setPending(false); } };
  const submit = async () => { if (pending) return; setPending(true); try { const { r, b } = await post(data?.hasPin && !code ? { pin, action: 'verify' } : { pin, code, action: 'set' }); if (!r.ok) { toast.error(b.error || 'Wrong Doctor PIN'); return; } setPin(''); setCode(''); qc.invalidateQueries({ queryKey: ['admin-pin'] }); } finally { setPending(false); } };
  return <div className="mx-auto max-w-sm py-16"><Card surface="white" className="space-y-4 p-6">
    <h1 className="text-xl font-semibold">{data?.hasPin ? 'Enter Doctor PIN' : 'Doctor PIN not set'}</h1>
    <p className="text-sm text-[#707070]">Patient history, revenue, Settings, Reports and Billing are protected for 30 minutes after unlock. Daily queue needs no PIN.{data?.hasPin ? '' : ' Only the doctor can set it, using a code sent to clinic Gmail.'}</p>
    {(!data?.hasPin || codeSent) && <><Button variant="outline" className="w-full" disabled={pending} onClick={requestCode}>{codeSent ? 'Resend code to clinic Gmail' : 'Send code to clinic Gmail'}</Button>
    <Input inputMode="numeric" maxLength={6} placeholder="6-digit code from clinic Gmail" value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} /></>}
    <Input type="password" inputMode="numeric" maxLength={6} placeholder={data?.hasPin && !code ? '4-6 digit PIN' : 'New 4-6 digit Doctor PIN'} value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))} onKeyDown={(e) => e.key === 'Enter' && !pending && submit()} />
    <Button className="w-full" disabled={pending} onClick={submit}>{data?.hasPin && !code ? 'Unlock' : 'Set PIN and unlock'}</Button>
    {data?.hasPin && !codeSent && <button type="button" disabled={pending} className="w-full text-center text-[13px] font-medium disabled:opacity-45" onClick={requestCode}>Forgot PIN? Send code to clinic Gmail</button>}
  </Card></div>;
}
