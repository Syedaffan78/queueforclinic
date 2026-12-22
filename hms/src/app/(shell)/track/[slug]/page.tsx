'use client';

import { useEffect, useState } from 'react';
import { useParams, useSearchParams } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { Activity, Calendar, Check, Clock, Heart, Menu, Phone, X } from 'lucide-react';
import { AnimatedIcon } from '@/components/ui/animated-icon';
import { Badge } from '@/components/ui/badge';
import { buttonVariants } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { ClinicMascot } from '@/components/ui/clinic-mascot';
import { EmptyState } from '@/components/ui/empty-state';
import { NumberOdometer } from '@/components/ui/number-odometer';
import { QLogo } from '@/components/ui/q-logo';
import { Skeleton } from '@/components/ui/skeleton';
import { estimateWaitMins, formatEstWait, freshTrackDate, padToken, trackTokenView } from '@/lib/domain';
import {
  TRACK_LANGS,
  TRACK_LANG_STORAGE_KEY,
  TRACK_STRINGS,
  isTrackLang,
  trackActivityLabel,
  trackStateBanner,
  type TrackLang,
} from '@/lib/track-i18n';
import { useQueueStream } from '@/lib/use-queue-stream';

interface PublicQueueData {
  clinicPaused?: boolean;
  clinic: { slug: string; name: string; phone: string; opdHours: string; logoUrl?: string; brandColor?: string };
  doctors: Array<{ id: string; name: string; specialty: string; doctorState: string }>;
  activeDoctor: { id: string; name: string; specialty: string; doctorState: string } | null;
  dateKey: string;
  servingToken: number | null;
  waitingCount: number;
  seenToday: number;
  avgWaitMin: number;
  tokens: Array<{ t: number; s: string }>;
  bookedAt?: string | null;
}

function LanguageMenu({ lang, onConfirm }: { lang: TrackLang; onConfirm: (l: TrackLang) => void }) {
  const [open, setOpen] = useState(false);
  const [selected, setSelected] = useState<TrackLang>(lang);
  const t = TRACK_STRINGS[lang];
  return (
    <>
      <button
        type="button"
        aria-label={t.chooseLanguage}
        onClick={() => { setSelected(lang); setOpen(true); }}
        className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-black/[0.08] bg-white text-[var(--color-ink-black)]"
      >
        <Menu className="h-5 w-5" />
      </button>
      {open && (
        <div className="fixed inset-0 z-50 flex items-start justify-center bg-black/40 px-4 pt-20" role="dialog" aria-modal="true" aria-label={t.chooseLanguage}>
          <div className="w-full max-w-sm rounded-[16px] bg-white p-5 shadow-xl" dir="ltr">
            <div className="flex items-center justify-between">
              <h2 className="text-[17px] font-semibold text-[var(--color-ink-black)]">{t.chooseLanguage}</h2>
              <button type="button" aria-label="Close" onClick={() => setOpen(false)} className="flex h-9 w-9 items-center justify-center rounded-full border border-black/[0.08]">
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="mt-4 space-y-2">
              {TRACK_LANGS.map((l) => (
                <button
                  key={l.code}
                  type="button"
                  onClick={() => setSelected(l.code)}
                  className={`flex w-full items-center justify-between rounded-[12px] border px-4 py-3 text-left text-[16px] font-medium ${
                    selected === l.code
                      ? 'border-[var(--color-notion-blue)] bg-[var(--color-sky-tint)] text-[var(--color-notion-blue)]'
                      : 'border-black/[0.08] text-[var(--color-ink-black)]'
                  }`}
                >
                  <span>{l.native}</span>
                  <span className="flex items-center gap-2 text-[12px] text-[var(--color-stone)]">
                    {l.english}
                    {selected === l.code && <Check className="h-4 w-4" />}
                  </span>
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => { onConfirm(selected); setOpen(false); }}
              className={buttonVariants({ size: 'lg', className: 'mt-4 w-full min-h-[52px]' })}
            >
              {TRACK_STRINGS[selected].confirm}
            </button>
          </div>
        </div>
      )}
    </>
  );
}

export default function PublicTrackPage() {
  const { slug } = useParams<{ slug: string }>();
  const search = useSearchParams();
  const myToken = Number(search.get('token') || search.get('t') || 0);
  // Stale/hand-typed dates never scope the queue: only today counts.
  const dt = freshTrackDate(search.get('dt') || '');
  const doctorId = search.get('doctorId') || '';
  // Patient sees only their own shift from the link — no shift toggle.
  const shift: 'Morning' | 'Evening' = search.get('shift')?.toLowerCase() === 'evening' ? 'Evening' : 'Morning';
  const [lang, setLang] = useState<TrackLang>('en');
  const t = TRACK_STRINGS[lang];
  const isRtl = lang === 'ur';
  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(TRACK_LANG_STORAGE_KEY);
      if (isTrackLang(saved)) setLang(saved);
    } catch { /* private mode */ }
  }, []);
  const confirmLang = (l: TrackLang) => {
    setLang(l);
    try { window.localStorage.setItem(TRACK_LANG_STORAGE_KEY, l); } catch { /* ignore */ }
  };

  useQueueStream({ slug, queryKey: ['public-queue'] });

  const { data, isLoading, error, refetch, isFetching } = useQuery<PublicQueueData>({
    queryKey: ['public-queue', slug, dt, shift, doctorId],
    enabled: Boolean(slug),
    queryFn: async () => {
      const res = await fetch(
        `/api/public/queue?slug=${encodeURIComponent(slug)}&dt=${encodeURIComponent(dt)}&shift=${encodeURIComponent(shift)}&token=${myToken}${doctorId ? `&doctorId=${encodeURIComponent(doctorId)}` : ''}`,
        { cache: 'no-store' }
      );
      if (!res.ok) throw Object.assign(new Error('Queue unavailable'), { status: res.status });
      return res.json();
    },
    // Cold wake-up may retry briefly; a 404 (bad slug) never will succeed.
    retry: (failureCount, error) => (error as { status?: number }).status !== 404 && failureCount < 2,
    retryDelay: (attempt) => Math.min(500 * 2 ** attempt, 2000),
    staleTime: 0,
    refetchOnMount: 'always',
    refetchInterval: (query) => {
      const d = query.state.data as PublicQueueData | undefined;
      const mine = d?.tokens.find((x) => x.t === myToken);
      if (d?.clinicPaused) return false;
      if (mine && (mine.s === 'DONE' || mine.s === 'CANCELLED')) return false;
      return query.state.error && !d ? false : 4000;
    },
  });

  if (isLoading) {
    return (
      <div dir={isRtl ? 'rtl' : 'ltr'} className="min-h-screen bg-[var(--color-paper-warmth)] px-4 py-10">
        <div className="mx-auto max-w-xl space-y-4">
          <p role="status" className="text-center text-[14px] font-medium text-[var(--color-graphite)]">{t.loading}</p>
          <Skeleton className="h-16 rounded-[12px]" />
          <Skeleton className="h-56 rounded-[16px]" />
          <Skeleton className="h-36 rounded-[16px]" />
        </div>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div dir={isRtl ? 'rtl' : 'ltr'} className="relative flex min-h-screen items-center justify-center bg-[var(--color-paper-warmth)] px-6 text-center">
        <div className="absolute right-4 top-4"><LanguageMenu lang={lang} onConfirm={confirmLang} /></div>
        <Card surface="white" className="max-w-md space-y-3 p-8">
          <ClinicMascot mood="search" size="md" className="mx-auto" />
          <h1 className="text-[22px] font-semibold text-[var(--color-ink-black)]">{t.queueNotAvailable}</h1>
          <p className="text-[14px] text-[var(--color-graphite)]">
            {t.queueNotAvailableSub}
          </p>
          <button
            type="button"
            onClick={() => void refetch()}
            disabled={isFetching}
            className={buttonVariants({ size: 'lg', className: 'w-full min-h-[52px]' })}
          >
            {isFetching ? t.loading : t.tryAgain}
          </button>
        </Card>
      </div>
    );
  }

  if (data.clinicPaused) {
    // Same shell as the completed patient page: hospital top bar with logo
    // (or the default doctor illustration), name + OPD timings, theme
    // colours, then the paused message and the green call capsule.
    return (
      <div dir={isRtl ? 'rtl' : 'ltr'} lang={lang} className="min-h-screen bg-[var(--color-pure-white)] text-[var(--color-charcoal)]">
        <header className="sticky top-0 z-40 border-b border-black/[0.06] bg-[var(--color-pure-white)]/85 backdrop-blur-md">
          <div className="mx-auto flex h-[72px] max-w-xl items-center justify-between gap-3 px-4">
            <div className="flex min-w-0 items-center gap-2.5">
              <QLogo className="h-6 w-6" />
              {data.clinic.logoUrl ? (
                <img
                  src={data.clinic.logoUrl}
                  alt={data.clinic.name}
                  className="h-11 w-11 shrink-0 rounded-[10px] border border-black/[0.08] bg-white object-contain p-0.5"
                />
              ) : (
                <ClinicMascot mood="calm" size="sm" className="h-11 w-11 shrink-0" />
              )}
              <div className="min-w-0">
                <h1 className="truncate text-[20px] font-bold tracking-[-0.015em] text-[var(--color-ink-black)]">
                  {data.clinic.name}
                </h1>
                {data.clinic.opdHours && (
                  <p className="flex items-center gap-1 truncate text-[12px] font-medium text-[var(--color-stone)]">
                    <Clock className="h-3.5 w-3.5 shrink-0" /> {data.clinic.opdHours}
                  </p>
                )}
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <LanguageMenu lang={lang} onConfirm={confirmLang} />
            </div>
          </div>
        </header>

        <main className="mx-auto max-w-xl px-4 py-6">
          <section className="animate-reveal-mask px-1 pb-2 pt-8 text-center">
            <ClinicMascot mood="search" size="lg" className="mx-auto h-[168px] w-[168px]" />
            <h2 className="mx-auto mt-5 max-w-[360px] text-[29px] font-bold leading-[1.15] tracking-[-0.02em] text-[var(--color-ink-black)] min-[400px]:text-[32px]">
              Clinic queue is <span className="text-[var(--color-token-green)]">paused</span>
            </h2>
            <p className="mx-auto mt-4 max-w-[320px] text-[16px] leading-relaxed text-[var(--color-graphite)]">
              Please call reception for help.
            </p>
            {data.clinic.opdHours && (
              <p className="mx-auto mt-5 flex w-fit items-center gap-2.5 rounded-full bg-[var(--color-token-mint)] px-6 py-2.5 text-[16px] font-semibold text-[var(--color-token-green)]">
                <Clock className="h-5 w-5 shrink-0" /> {data.clinic.opdHours}
              </p>
            )}
          </section>

          {data.clinic.phone && (
            <div className="pt-6">
              <a
                href={`tel:${data.clinic.phone.replace(/[^+\d]/g, '')}`}
                className="flex w-full items-center gap-3 rounded-full bg-[var(--color-token-green)] px-6 py-4 text-white"
              >
                <Phone className="h-7 w-7 shrink-0 fill-current" />
                <span className="h-11 w-px shrink-0 bg-white/50" />
                <span className="min-w-0 text-left">
                  <span className="block whitespace-nowrap text-[12.5px] font-medium leading-snug">{t.callReceptionHelp}</span>
                  <span className="block text-[24px] font-bold leading-tight tabular-nums">{data.clinic.phone}</span>
                </span>
              </a>
            </div>
          )}
        </main>
      </div>
    );
  }
  const stateBanner = trackStateBanner(t, data.activeDoctor?.doctorState, data.activeDoctor?.name);
  // Spotlight/ahead/est-wait only when the token exists in today's queue.
  // Est. Wait = people ahead x avg per patient; not-found shows no fake wait.
  const tokenView = trackTokenView(myToken, data.tokens, data.servingToken, data.waitingCount);
  const peopleAhead = tokenView.peopleAhead;
  const estWaitLabel =
    tokenView.state === 'done'
      ? t.seen
      : tokenView.state === 'not-found' || tokenView.state === 'skipped' || tokenView.state === 'cancelled'
        ? '—'
        : formatEstWait(estimateWaitMins(peopleAhead, data.avgWaitMin));
  const doctorName = data.activeDoctor?.name?.trim() || 'Doctor';
  const hero = data.servingToken
    ? { kind: 'serving' as const, label: `${t.nowServing} · ${doctorName}`, big: padToken(data.servingToken), sub: '' }
    : data.activeDoctor?.doctorState && data.activeDoctor.doctorState !== 'in'
      ? { kind: 'away' as const, label: `${doctorName} · ${trackActivityLabel(t, data.activeDoctor.doctorState)}`, big: trackActivityLabel(t, data.activeDoctor.doctorState), sub: stateBanner ?? t.waitSafe }
      : data.waitingCount > 0 && data.seenToday === 0
        ? { kind: 'not-started' as const, label: doctorName, big: t.notStarted, sub: t.notStartedSub }
        : data.waitingCount > 0
          ? { kind: 'between' as const, label: doctorName, big: t.nextSoon, sub: t.waitSafe }
          : { kind: 'empty' as const, label: `${doctorName} · ${t.queueOpen}`, big: t.noActiveWait, sub: t.callToBook };
  const activity = trackActivityLabel(t, data.activeDoctor?.doctorState);
  const doctorIn = !data.activeDoctor?.doctorState || data.activeDoctor.doctorState === 'in';
  const terminal = tokenView.state === 'done' || tokenView.state === 'cancelled' || tokenView.state === 'not-found';

  return (
    <div dir={isRtl ? 'rtl' : 'ltr'} lang={lang} className={`min-h-screen text-[var(--color-charcoal)] ${terminal ? "bg-[var(--color-pure-white)]" : "bg-[var(--color-paper-warmth)]"}`}>
      {/* Apple-style Sticky Top Bar */}
      <header className={terminal ? "bg-[var(--color-pure-white)]" : "sticky top-0 z-40 border-b border-black/[0.06] bg-[var(--color-pure-white)]/85 backdrop-blur-md"}>
        <div className={`mx-auto flex max-w-xl items-center justify-between gap-3 px-4 ${terminal ? "h-[72px]" : "h-16"}`}>
          <div className="flex min-w-0 items-center gap-2.5">
            {!terminal && <QLogo className="h-6 w-6" />}
            {data.clinic.logoUrl ? (
              <img
                src={data.clinic.logoUrl}
                alt={data.clinic.name}
                className={`${terminal ? "h-11 w-11 rounded-[10px]" : "h-9 w-9 rounded-xl"} shrink-0 border border-black/[0.08] bg-white object-contain p-0.5`}
              />
            ) : (
              <span className={`flex shrink-0 items-center justify-center bg-[var(--color-notion-blue)] font-bold text-white ${terminal ? "h-11 w-11 rounded-[10px] text-[14px]" : "h-9 w-9 rounded-xl text-[12px]"}`}>
                {data.clinic.name.slice(0, 2).toUpperCase()}
              </span>
            )}
            <div className="min-w-0">
              <h1 className={`truncate tracking-[-0.015em] text-[var(--color-ink-black)] ${terminal ? "text-[26px] font-bold" : "text-[16px] font-semibold"}`}>
                {data.clinic.name}
              </h1>
              {!terminal && <p className="truncate text-[11px] text-[var(--color-stone)]">{data.clinic.opdHours}</p>}
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <LanguageMenu lang={lang} onConfirm={confirmLang} />
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-xl space-y-4 px-4 py-6">
        {/* Own shift only (read-only) + Live Indicator — never on terminal screens */}
        {!terminal && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="inline-flex items-center rounded-full border border-black/[0.08] bg-[var(--color-pure-white)] px-3.5 py-1.5 text-[13px] font-medium text-[var(--color-graphite)]">
            {shift === 'Morning' ? t.morningShift : t.eveningShift}
          </span>
          <span className="inline-flex flex-wrap items-center gap-1.5">
            <span role="status" className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold ${doctorIn ? 'border-emerald-500/20 bg-emerald-500/10 text-emerald-700' : 'border-amber-500/40 bg-amber-500/10 text-amber-800'}`}>
              <span className={`h-2 w-2 rounded-full ${doctorIn ? 'bg-emerald-500 animate-pulse-soft' : 'bg-amber-500'}`} />
              {activity}
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/20 bg-emerald-500/10 px-2.5 py-1 text-[11px] font-semibold text-emerald-700">{t.live}</span>
          </span>
        </div>
        )}

        {terminal ? (
          <section className="animate-reveal-mask px-1 pb-2 pt-8 text-center">
            <div className="relative mx-auto w-fit">
              <ClinicMascot mood={tokenView.state === 'done' ? 'celebrate' : 'search'} size="lg" className="h-[168px] w-[168px]" />
              {tokenView.state === 'done' && (
                <span className="absolute bottom-4 right-1 flex h-12 w-12 items-center justify-center rounded-full bg-[var(--color-token-green)] text-white ring-4 ring-white">
                  <Check className="h-7 w-7" strokeWidth={3} />
                </span>
              )}
            </div>
            {tokenView.state !== 'not-found' && (
              <p className="mt-5 flex items-center justify-center gap-3">
                <span className="text-[19px] font-medium text-[var(--color-graphite)]">{t.yourToken}</span>
                <span className="rounded-full bg-[var(--color-token-mint)] px-4 py-1 text-[22px] font-bold tabular-nums text-[var(--color-token-green)]">#{padToken(myToken)}</span>
              </p>
            )}
            <h2 className="mx-auto mt-5 max-w-[360px] text-[29px] min-[400px]:text-[32px] font-bold leading-[1.15] tracking-[-0.02em] text-[var(--color-ink-black)]">
              {tokenView.state === 'done'
                ? lang === 'en'
                  ? <>You have <span className="text-[var(--color-token-green)]">met the doctor</span></>
                  : t.metDoctor
                : tokenView.state === 'cancelled' ? t.tokenCancelled : t.tokenNotFound}
            </h2>
            {tokenView.state === 'done' ? (
              <>
                <p className="mx-auto mt-5 flex w-fit items-center gap-2.5 rounded-full bg-[var(--color-token-mint)] px-6 py-2.5 text-[22px] font-semibold text-[var(--color-token-green)]">
                  <Heart className="h-6 w-6 shrink-0" /> {t.getWellSoon}
                </p>
                <p className="mt-5 text-[17px] text-[var(--color-graphite)]">{t.linkExpired}</p>
              </>
            ) : (
              <p className="mx-auto mt-4 max-w-[320px] text-[16px] leading-relaxed text-[var(--color-graphite)]">
                {tokenView.state === 'cancelled' ? t.tokenCancelledSub : t.tokenNotFoundSub}
              </p>
            )}
            {data.bookedAt && tokenView.state !== 'not-found' && (
              <p className="mt-4 flex items-center justify-center gap-2 text-[16px] font-medium text-[var(--color-graphite)]">
                <Calendar className="h-5 w-5 shrink-0" /> <span className="break-words">{data.bookedAt}</span>
              </p>
            )}
          </section>
        ) : (<>
        {stateBanner && (
          <div
            role="status"
            className="rounded-[12px] border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-center text-[15px] font-semibold text-amber-800"
          >
            {stateBanner}
          </div>
        )}

        {/* Hero Live Queue Card */}
        <Card surface="white" className="animate-reveal-mask overflow-hidden p-0">
          <div className="bg-[var(--color-token-mint)] px-6 py-7 text-center">
            <div className="inline-flex items-center justify-center gap-1.5 text-[12px] font-semibold uppercase tracking-wider text-[var(--color-token-green)]">
              <AnimatedIcon icon={Activity} motion="pulse" className="h-3.5 w-3.5" />
              <span>{hero.label}</span>
            </div>

            <div className="mt-3 flex min-h-[76px] items-center justify-center">
              {hero.kind === 'serving' ? (
                <div className="text-[68px] font-bold leading-none tracking-[-0.04em] text-[var(--color-token-green)] tabular-nums sm:text-[76px]">
                  {hero.big}
                </div>
              ) : (
                <div className="space-y-2 px-2">
                  <p className="text-[24px] font-semibold leading-snug tracking-[-0.02em] text-[var(--color-ink-black)]">
                    {hero.big}
                  </p>
                  <p className="text-[13px] text-[var(--color-graphite)]">{hero.sub}</p>
                </div>
              )}
            </div>
          </div>

          {/* Balanced 3-Stat Row */}
          <div className="grid grid-cols-3 divide-x divide-black/[0.06] border-t border-black/[0.06] bg-[var(--color-pure-white)]">
            <div className="px-3 py-3.5 text-center">
              <div className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--color-stone)]">
                <Clock className="h-3 w-3" /> {t.estWait}
              </div>
              <div className="mt-0.5 text-[18px] font-semibold text-[var(--color-ink-black)] tabular-nums">
                {estWaitLabel}
              </div>
            </div>
            <div className="px-3 py-3.5 text-center">
              <div className="text-[11px] font-medium text-[var(--color-stone)]">{t.waiting}</div>
              <div className="mt-0.5 text-[18px] font-semibold text-[var(--color-ink-black)] tabular-nums">
                {data.waitingCount}
              </div>
            </div>
            <div className="px-3 py-3.5 text-center">
              <div className="text-[11px] font-medium text-[var(--color-stone)]">{t.seenToday}</div>
              <div className="mt-0.5 text-[18px] font-semibold text-[var(--color-ink-black)] tabular-nums">
                {data.seenToday}
              </div>
            </div>
          </div>
        </Card>

        {/* Your Token Spotlight — only for a token in today's queue */}
        {tokenView.state !== 'none' && (
          <Card
            surface="white"
            className={`animate-reveal-mask flex items-center justify-between p-5 ${
              tokenView.state === 'serving'
                ? 'border-2 border-emerald-600 bg-emerald-500/5 animate-pulse-confirm'
                : tokenView.state === 'waiting' && data.servingToken && myToken - data.servingToken === 1
                ? 'border-2 border-amber-500 bg-amber-500/5'
                : ''
            }`}
          >
            <div className="flex items-center gap-3">
              {tokenView.state === 'serving' && <ClinicMascot mood="celebrate" size="sm" />}
              <div>
                <p className="text-[12px] font-medium text-[var(--color-stone)]">
                  {t.yourToken} · {shift === 'Morning' ? t.morningShift : t.eveningShift}
                </p>
                <p className="text-[40px] font-bold leading-none text-[var(--color-ink-black)] tabular-nums">
                  <NumberOdometer value={myToken} digits={3} prefix="#" />
                </p>
                {data.bookedAt && <p className="mt-1 break-words text-[12px] font-medium leading-snug text-[var(--color-stone)]">{data.bookedAt}</p>}
              </div>
            </div>
            <Badge
              variant={
                tokenView.state === 'serving'
                  ? 'success'
                  : tokenView.state === 'waiting' && data.servingToken && myToken - data.servingToken === 1
                  ? 'marigold'
                  : 'blue'
              }
            >
              {tokenView.state === 'serving'
                ? t.yourTurnNow
                : tokenView.state === 'skipped'
                ? t.tokenSkipped
                : peopleAhead === 0
                ? t.youAreNext
                : t.ahead(peopleAhead)}
            </Badge>
          </Card>
        )}

        {/* Privacy-First Queue List (Hick's Law: Waiting Up Front, Completed Collapsed) */}
        <Card surface="white" className="space-y-4 p-5">
          <div className="flex items-center justify-between">
            <h2 className="text-[15px] font-semibold text-[var(--color-ink-black)]">
              {t.queueLineup}
            </h2>
            <span className="text-[12px] text-[var(--color-stone)] tabular-nums">
              {data.dateKey}
            </span>
          </div>

          {data.tokens.length === 0 ? (
            <EmptyState
              mood="calm"
              title={t.queueWideOpen}
              description={t.queueWideOpenSub}
            />
          ) : (
            <div className="space-y-3">
              <div className="grid grid-cols-5 gap-2">
                {data.tokens.map((t) => (
                  <span
                    key={t.t}
                    className={`min-w-0 overflow-hidden rounded-[10px] border px-1 py-2.5 text-center text-[14px] font-semibold tabular-nums ${
                      t.s === 'SERVING'
                        ? 'border-[var(--color-token-green)] bg-[var(--color-token-green)] font-bold text-white'
                        : t.s === 'DONE' || t.s === 'SKIPPED'
                        ? 'border-black/[0.06] bg-[var(--color-paper-warmth)] text-[var(--color-stone)] line-through opacity-60'
                        : t.t === myToken
                        ? 'border-[var(--color-notion-blue)] bg-[var(--color-sky-tint)] text-[var(--color-notion-blue)]'
                        : 'border-black/[0.06] bg-[var(--color-paper-warmth)] text-[var(--color-charcoal)]'
                    }`}
                  >
                    <span className="block">{padToken(t.t)}</span>{t.s === 'SERVING' ? <span className="block truncate text-[10px] leading-tight">{TRACK_STRINGS[lang].serving}</span> : null}
                  </span>
                ))}
              </div>
            </div>
          )}
        </Card>

        </>)}
        {data.clinic.phone && (
          <div className={terminal ? 'pt-6' : 'pt-1'}>
            <a
              href={`tel:${data.clinic.phone.replace(/[^+\d]/g, '')}`}
              className={terminal
                ? 'flex w-full items-center gap-3 rounded-full bg-[var(--color-token-green)] px-6 py-4 text-white'
                : buttonVariants({ size: 'lg', className: 'h-auto w-full min-w-0 min-h-[52px] whitespace-normal px-4 py-3 text-center text-[15px] leading-snug' })}
            >
              {terminal ? (
                <>
                  <Phone className="h-7 w-7 shrink-0 fill-current" />
                  <span className="h-11 w-px shrink-0 bg-white/50" />
                  <span className="min-w-0 text-left">
                    <span className="block whitespace-nowrap text-[12.5px] font-medium leading-snug">{t.callReceptionHelp}</span>
                    <span className="block text-[24px] font-bold leading-tight tabular-nums">{data.clinic.phone}</span>
                  </span>
                </>
              ) : (
                <>
                  <Phone className="h-4 w-4 shrink-0" />
                  <span className="min-w-0 whitespace-normal break-words">{t.callReceptionHelp} · {data.clinic.phone}</span>
                </>
              )}
            </a>
          </div>
        )}
      </main>
    </div>
  );
}
