'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import dynamic from 'next/dynamic';
import { usePathname } from 'next/navigation';
import { signIn } from 'next-auth/react';
import { ArrowRight, Eye, EyeOff } from 'lucide-react';
import { AnimatedIcon, AnimatedIconSwap } from '@/components/ui/animated-icon';
import { Button } from '@/components/ui/button';
import { ClinicMascot } from '@/components/ui/clinic-mascot';
import { Input } from '@/components/ui/input';
import { QLogo } from '@/components/ui/q-logo';
import { isValidEmail } from '@/lib/domain';

// The forgot-password flow is behind a link most visitors never touch; keeping
// it out of the first-load bundle keeps the sign-in form cheap on a cold phone.
const ChangePasswordForm = dynamic(
  () => import('@/components/ChangePasswordForm').then((m) => m.ChangePasswordForm),
  { ssr: false, loading: () => <p className="py-6 text-center text-[13px] text-[var(--color-graphite)]">Loading…</p> }
);

export default function LoginPage() {
  const pathname = usePathname();
  const clinicSlug = pathname?.startsWith('/login/') ? pathname.split('/')[2] : '';
  const isClinicLogin = Boolean(clinicSlug);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [redirecting, setRedirecting] = useState(false);
  const [forgot, setForgot] = useState(false);
  const [clinic,setClinic]=useState<{name:string;logoUrl?:string;slug:string}|null>(null);
  useEffect(()=>{if(!clinicSlug)return;fetch(`/api/public/clinics?q=${encodeURIComponent(clinicSlug)}`).then(r=>r.json()).then(b=>setClinic((b.clinics||[]).find((c:any)=>c.slug===clinicSlug)||null)).catch(()=>{});},[clinicSlug]);
  // Wake the suspended database while the user types, but never compete with
  // hydration and the first paint: this runs once the page is idle.
  useEffect(() => {
    const wake = () => { void fetch('/api/health').catch(() => {}); };
    const w = window as Window & { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number };
    if (typeof w.requestIdleCallback === 'function') { w.requestIdleCallback(wake, { timeout: 3000 }); return; }
    const t = setTimeout(wake, 1200);
    return () => clearTimeout(t);
  }, []);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (loading) return;
    setError('');

    const cleanEmail = email.trim().toLowerCase();
    if (!isValidEmail(cleanEmail)) {
      setError('Enter a valid hospital staff email address.');
      return;
    }
    if (password.length < 8) {
      setError('Password must be at least 8 characters.');
      return;
    }

    setLoading(true);
    try {
      const res = await signIn('credentials', {
        email: cleanEmail,
        password,
        redirect: false,
      });

      if (res?.error) {
        setError(
          res.error === 'Configuration'
            ? 'Server connection error. Ensure database is reachable.'
            : 'Invalid email or password.'
        );
        setLoading(false);
        return;
      }

      setRedirecting(true);
      const me = await fetch('/api/permissions/me').then((r) => r.json()).catch(() => null);
      const target = me?.user?.role === 'SUPER_ADMIN' ? '/superadmin' : '/app/dashboard';
      await new Promise((r)=>setTimeout(r, window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 420)); window.location.assign(target);
    } catch {
      setError('Unable to sign in right now. Please try again.');
      setLoading(false);
      setRedirecting(false);
    }
  }

  return (<>
    {redirecting && <div className="qfc-login-success fixed inset-0 z-50 flex flex-col items-center justify-center bg-[var(--color-paper-warmth)] px-6 text-center">{clinic?.logoUrl ? <img src={clinic.logoUrl} alt={clinic.name} className="mb-4 h-20 w-20 rounded-3xl border bg-white object-contain p-1"/> : null}<p className="text-xl font-semibold">{clinic ? `${clinic.name} Reception Desk` : 'QueueForClinic'}</p><p className="mt-1 text-sm text-[var(--color-graphite)]">Opening…</p></div>}
    <div className="flex min-h-screen flex-col justify-between bg-[var(--color-paper-warmth)] px-4 py-8 text-[var(--color-charcoal)]">
      {/* Minimal Top Bar */}
      <header className="mx-auto flex w-full max-w-[1080px] items-center justify-between">
        <Link
          href="/"
          className="flex items-center gap-2 text-[15px] font-semibold tracking-[-0.015em] text-[var(--color-ink-black)]"
        >
          <QLogo className="h-7 w-7" />
          QueueForClinic
        </Link>
        <Link
          href="/track"
          className="text-[13px] font-medium text-[var(--color-graphite)] transition hover:text-[var(--color-ink-black)]"
        >
          Live Queue Board →
        </Link>
      </header>

      {/* Centered Apple / Frappe Minimal Sign-In */}
      <main className="mx-auto w-full max-w-[380px] py-12">
        <div className="mb-8 text-center">
          {clinic?.logoUrl ? <img src={clinic.logoUrl} alt={clinic.name} className="qfc-login-logo mx-auto mb-3 h-16 w-16 rounded-2xl border bg-white object-contain p-1" /> : <div className="qfc-login-logo"><ClinicMascot mood="wave" size="md" className="mx-auto mb-3" /></div>}
          <h1 className="qfc-login-rise qfc-login-delay-1 text-[26px] font-semibold tracking-[-0.025em] text-[var(--color-ink-black)]">
            {clinic ? `${clinic.name} Reception Desk Login` : 'QueueForClinic Sign In'}
          </h1>
          <p className="qfc-login-rise qfc-login-delay-2 mt-1.5 text-[14px] text-[var(--color-graphite)]">
            {clinic ? `Sign in to ${clinic.name} Reception Desk` : 'Sign in with your clinic Gmail and password'}
          </p>
        </div>

        {forgot ? (
          <div className="space-y-4">
            <ChangePasswordForm mode="forgot" onDone={() => setForgot(false)} />
            <button type="button" onClick={() => setForgot(false)} className="w-full text-center text-[13px] font-medium text-[var(--color-graphite)] cursor-pointer">
              ← Back to sign in
            </button>
          </div>
        ) : (
        <form onSubmit={handleSubmit} noValidate autoComplete={isClinicLogin ? 'off' : undefined} className="space-y-4">
          <div className="qfc-login-rise qfc-login-delay-2 space-y-1.5">
            <label
              htmlFor="login-email"
              className="block text-[13px] font-medium text-[var(--color-charcoal)]"
            >
              Clinic Gmail
            </label>
            <Input
              id="login-email"
              name={isClinicLogin ? 'clinic-gmail' : 'email'}
              type="email"
              autoComplete={isClinicLogin ? 'off' : 'email'}
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              aria-describedby={isClinicLogin ? 'clinic-email-hint' : undefined}
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="clinic@gmail.com"
              className="h-11 bg-[var(--color-pure-white)]"
            />
            {isClinicLogin ? <p id="clinic-email-hint" className="text-[12px] text-[var(--color-graphite)]">Use the clinic Gmail given for this hospital.</p> : null}
          </div>

          <div className="qfc-login-rise qfc-login-delay-3 space-y-1.5">
            <label
              htmlFor="login-password"
              className="block text-[13px] font-medium text-[var(--color-charcoal)]"
            >
              Password
            </label>
            <div className="relative">
              <Input
                id="login-password"
                name={isClinicLogin ? 'clinic-password' : 'password'}
                type={showPass ? 'text' : 'password'}
                autoComplete={isClinicLogin ? 'off' : 'current-password'}
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="h-11 bg-[var(--color-pure-white)] pr-10"
              />
              <button
                type="button"
                onClick={() => setShowPass((v) => !v)}
                aria-label={showPass ? 'Hide password' : 'Show password'}
                className="absolute right-2.5 top-2 inline-flex h-7 w-7 items-center justify-center rounded text-[var(--color-stone)] transition hover:text-[var(--color-charcoal)] cursor-pointer"
              >
                <AnimatedIconSwap
                  active={showPass}
                  iconA={Eye}
                  iconB={EyeOff}
                  className="h-4 w-4"
                />
              </button>
            </div>
          </div>

          {error && (
            <p
              role="alert"
              className="rounded-[8px] bg-[#e32d14]/10 px-3 py-2 text-[13px] font-medium text-[var(--color-vermillion)]"
            >
              {error}
            </p>
          )}

          <Button
            type="submit"
            className="qfc-login-rise qfc-login-delay-4 qfc-login-button h-11 w-full text-[14px] font-semibold" data-loading={loading || redirecting}
            disabled={loading}
          >
            {redirecting ? 'Opening workspace…' : loading ? 'Signing in…' : 'Continue'}
            <AnimatedIcon icon={ArrowRight} motion="hover-nudge" className="h-4 w-4" />
          </Button>
        </form>
        )}

        {!forgot && (
          <p className="mt-6 text-center text-[12px] text-[var(--color-stone)]">
            This opens your hospital Reception Desk.
            <br />
            <button type="button" onClick={() => setForgot(true)} className="inline-flex min-h-[44px] items-center px-2 font-medium text-[var(--color-notion-blue)] cursor-pointer">
              Forgot password? Get a code on email
            </button>
          </p>
        )}
      </main>

      <footer className="text-center text-[12px] text-[var(--color-stone)]">
        QueueForClinic · Multi-Hospital OPD
        <br />
        <Link href="/privacy" className="inline-flex min-h-[44px] items-center px-2 underline">Privacy</Link>
        {' · '}
        <Link href="/terms" className="inline-flex min-h-[44px] items-center px-2 underline">Terms</Link>
      </footer>
    </div></>
  );
}