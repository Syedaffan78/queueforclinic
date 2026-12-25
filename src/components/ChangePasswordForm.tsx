'use client';

import { useState } from 'react';
import { Eye, EyeOff, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

/** mode=logged-in: code goes to session user's email. mode=forgot: user types email. */
export function ChangePasswordForm({ mode, onDone }: { mode: 'logged-in' | 'forgot'; onDone?: () => void }) {
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  async function post(payload: Record<string, unknown>) {
    const res = await fetch('/api/auth/password-code', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => null);
    if (!res.ok) throw new Error(typeof data?.error === 'string' ? data.error : 'Something went wrong. Try again.');
    return data;
  }

  async function requestCode() {
    if (busy) return;
    setBusy(true);
    setError('');
    setMessage('');
    try {
      const data = await post({
        action: 'request',
        ...(mode === 'forgot' ? { email: email.trim().toLowerCase() } : {}),
      });
      setSent(true);
      setMessage(data?.message ?? 'Code sent. It expires in 10 minutes.');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not send code.');
    } finally {
      setBusy(false);
    }
  }

  async function reset() {
    if (busy) return;
    setBusy(true);
    setError('');
    setMessage('');
    try {
      const data = await post({
        action: 'reset',
        ...(mode === 'forgot' ? { email: email.trim().toLowerCase() } : {}),
        code: code.trim(),
        newPassword,
      });
      setMessage(data?.message ?? 'Password changed.');
      setCode('');
      setNewPassword('');
      setShowPassword(false);
      setSent(false);
      onDone?.();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not change password.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-4">
      {mode === 'forgot' && (
        <div className="space-y-1.5">
          <label htmlFor="cp-email" className="block font-mono text-[10px] uppercase tracking-[0.05em] text-[#6d6c6b]">
            Your login email
          </label>
          <Input
            id="cp-email"
            type="email"
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="name@hospital.com"
          />
        </div>
      )}

      <Button
        type="button"
        variant={sent ? 'subtle' : undefined}
        className="h-11 w-full text-[14px] font-normal"
        disabled={busy || (mode === 'forgot' && !email.includes('@'))}
        onClick={requestCode}
      >
        {busy && !sent && <Loader2 className="h-4 w-4 animate-spin" />}
        {busy && !sent ? 'Sending code…' : sent ? 'Send a new code' : 'Send code to my email'}
      </Button>

      {sent && (
        <div className="space-y-4 border-t border-[#e5e7eb] pt-4">
          <div className="space-y-1.5">
            <label htmlFor="cp-code" className="block font-mono text-[10px] uppercase tracking-[0.05em] text-[#6d6c6b]">
              6-digit code from email
            </label>
            <Input
              id="cp-code"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
              placeholder="123456"
              className="text-center font-mono text-[18px] tracking-[6px] tabular-nums"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="cp-new-pw" className="block font-mono text-[10px] uppercase tracking-[0.05em] text-[#6d6c6b]">
              New password (min 8 characters)
            </label>
            <div className="relative">
              <Input
                id="cp-new-pw"
                type={showPassword ? 'text' : 'password'}
                autoComplete="new-password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="••••••••"
                className="pr-11"
              />
              <button
                type="button"
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                onClick={() => setShowPassword((v) => !v)}
                className="absolute right-1.5 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full text-[#6d6c6b] transition-colors hover:bg-[#f4f2f0] hover:text-[#0c0a08] cursor-pointer"
              >
                {showPassword ? <EyeOff className="h-4 w-4" strokeWidth={1.7} /> : <Eye className="h-4 w-4" strokeWidth={1.7} />}
              </button>
            </div>
          </div>

          <Button
            type="button"
            className="h-11 w-full bg-[#e4f222] text-[14px] font-normal text-[#0c0a08] hover:bg-[#d8e61e]"
            disabled={busy || code.length !== 6 || newPassword.length < 8}
            onClick={reset}
          >
            {busy && <Loader2 className="h-4 w-4 animate-spin" />}
            {busy ? 'Changing…' : 'Change password'}
          </Button>
        </div>
      )}

      {message && (
        <p role="status" className="rounded-[10px] border border-[#15803d]/25 bg-[#ecfdf5] px-3.5 py-2.5 text-[13px] text-[#166534]">
          {message}
        </p>
      )}
      {error && (
        <p role="alert" className="rounded-[10px] border border-[#b91c1c]/25 bg-[#fef2f2] px-3.5 py-2.5 text-[13px] text-[#991b1b]">
          {error}
        </p>
      )}
    </div>
  );
}
