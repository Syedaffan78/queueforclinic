'use client';

import { useEffect, useState } from 'react';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { Activity, Calendar, Check, Clock, Heart, Languages, Phone, X } from 'lucide-react';
import { AnimatedIcon } from '@/components/ui/animated-icon';
import { Badge } from '@/components/ui/badge';
import { buttonVariants } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { ClinicMascot } from '@/components/ui/clinic-mascot';
import { EmptyState } from '@/components/ui/empty-state';
import { NumberOdometer } from '@/components/ui/number-odometer';
import { QLogo } from '@/components/ui/q-logo';
import { Skeleton } from '@/components/ui/skeleton';
import { estimateWaitMins, formatEstWait, isTrackClosedView, padToken, trackTokenView, trackWaitSuppressed } from '@/lib/domain';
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
  expired?: boolean;
  unavailableReason?: 'paused' | 'expired' | 'unknown';
  opdState?: { closed: boolean; nextOpening: { dayOffset: 0 | 1; shift: 'Morning' | 'Evening'; time: string } | null };
  clinic: { slug: string; name: string; phone: string; opdHours: string; logoUrl?: string; brandColor?: string };
  doctors: Array<{ id: string; name: string; specialty: string; doctorState: string }>;
  activeDoctor: { id: string; name: string; specialty: string; doctorState: string } | null;
  dateKey: string;
  servingToken: number | null;
  waitingCount: number;
  holdCount?: number;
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
        title={t.chooseLanguage}
        onClick={() => { setSelected(lang); setOpen(true); }}
        className="flex h-10 shrink-0 items-center gap-1.5 rounded-full border border-[#e5e7eb] bg-white px-3 text-[#0c0a08] transition-colors hover:border-[#0c0a08]/30 cursor-pointer"
      >
        <Languages className="h-4 w-4" strokeWidth={1.7} />
        <span className="font-mono text-[11px] font-medium uppercase">{lang}</span>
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
  const router = useRouter();
  const search = useSearchParams();
  const myToken = Number(search.get('token') || search.get('t') || 0);
  const selectMyToken = (tokNum: number) => {
    const params = new URLSearchParams(search.toString());
    const storageKey = data?.dateKey ? `qfc-my-token:${slug}:${data.dateKey}:${shift}` : null;
    if (tokNum === myToken) {
      params.delete('token');
      if (storageKey) {
        try { window.localStorage.removeItem(storageKey); } catch { /* private mode */ }
      }
    } else {
      params.set('token', String(tokNum));
      if (storageKey) {
        try { window.localStorage.setItem(storageKey, String(tokNum)); } catch { /* private mode */ }
      }
    }
    params.delete('t');
    const qs = params.toString();
    router.replace(`/track/${encodeURIComponent(slug)}${qs ? `?${qs}` : ''}`, { scroll: false });
  };
  // Raw dt goes to the API untouched: a present-but-not-today dt is an
  // expired link (410), never converted to ''/today here.
  const dt = search.get('dt') || '';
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
      // 410 = expired old-date link: body carries the expired view data.
      if (res.status === 410) return res.json();
      if (!res.ok) throw Object.assign(new Error('Queue unavailable'), { status: res.status });
      return res.json();
    },
    // Cold wake-up may retry briefly; a 404 (bad slug) never will succeed.
    retry: (failureCount, error) => ![404, 410].includes((error as { status?: number }).status ?? 0) && failureCount < 2,
    retryDelay: (attempt) => Math.min(500 * 2 ** attempt, 2000),
    staleTime: 0,
    refetchOnMount: 'always',
    refetchInterval: (query) => {
      const d = query.state.data as PublicQueueData | undefined;
      const mine = d?.tokens.find((x) => x.t === myToken);
      if (d?.clinicPaused || d?.expired) return false;
      if (mine && (mine.s === 'DONE' || mine.s === 'CANCELLED')) return false;
      return query.state.error && !d ? false : 2000;
    },
  });

  // Restore last-tapped token ONLY for the same clinic + date + shift, and prune older dates.
  useEffect(() => {
    if (!data?.dateKey || data.clinicPaused || data.expired) return;
    const prefix = `qfc-my-token:${slug}:`;
    const todayKey = `${prefix}${data.dateKey}:${shift}`;
    try {
      for (let i = window.localStorage.length - 1; i >= 0; i--) {
        const k = window.localStorage.key(i);
        if (k && k.startsWith(prefix) && !k.startsWith(`${prefix}${data.dateKey}:`)) {
          window.localStorage.removeItem(k);
        }
      }
      if (myToken === 0) {
        const saved = Number(window.localStorage.getItem(todayKey) || 0);
        if (saved > 0 && data.tokens.some((tok) => tok.t === saved)) {
          const params = new URLSearchParams(search.toString());
          params.set('token', String(saved));
          params.delete('t');
          router.replace(`/track/${encodeURIComponent(slug)}?${params.toString()}`, { scroll: false });
        }
      }
    } catch { /* private mode */ }
  }, [data?.dateKey, data?.clinicPaused, data?.expired, data?.tokens, myToken, router, search, shift, slug]);

  if (isLoading) {
    return (
      <div dir={isRtl ? 'rtl' : 'ltr'} className="min-h-dvh bg-[var(--color-paper-warmth)] px-4 py-10">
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
      <div dir={isRtl ? 'rtl' : 'ltr'} className="relative flex min-h-dvh items-center justify-center bg-[var(--color-paper-warmth)] px-6 text-center">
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

  const closedView = isTrackClosedView(data.opdState, data.servingToken, data.waitingCount, data.holdCount ?? 0);
  const nextOpeningLabel = data.opdState?.nextOpening
    ? data.opdState.nextOpening.dayOffset === 0
      ? t.opensToday(data.opdState.nextOpening.time)
      : t.opensTomorrow(data.opdState.nextOpening.time)
    : t.callReceptionHelp;
  const stateBanner = closedView ? null : trackStateBanner(t, data.activeDoctor?.doctorState, data.activeDoctor?.name);
  // Spotlight/ahead/est-wait only when the token exists in today's queue.
  // Est. Wait = people ahead x avg per patient; not-found shows no fake wait.
  // Paused/expired clinic and invalid token reuse the same terminal screen
  // design, but the wording is reason-specific: paused, expired link, or
  // unknown token — never a missing-token message, never "paused" for all.
  const tokenView = data.clinicPaused || data.expired ? { state: 'not-found' as const, peopleAhead: 0 } : trackTokenView(myToken, data.tokens, data.servingToken, data.waitingCount);
  const unavailableReason = data.unavailableReason
    ?? (data.clinicPaused ? 'paused' : data.expired ? 'expired' : tokenView.state === 'not-found' ? 'unknown' : null);
  const unavailableHeading = unavailableReason === 'paused' ? t.queuePausedNow
    : unavailableReason === 'expired' ? t.linkExpired
    : t.queueNotAvailable;
  const unavailableSub = unavailableReason === 'unknown' ? t.queueNotAvailableSub : t.callReceptionForHelp;
  const peopleAhead = tokenView.peopleAhead;
  const waitSuppressed = trackWaitSuppressed(data.activeDoctor?.doctorState, closedView);
  const estWaitLabel =
    tokenView.state === 'done'
      ? t.seen
      : waitSuppressed || tokenView.state === 'not-found' || tokenView.state === 'skipped' || tokenView.state === 'cancelled'
        ? '—'
        : formatEstWait(estimateWaitMins(peopleAhead, data.avgWaitMin));
  const doctorName = data.activeDoctor?.name?.trim() || 'Doctor';
  const hero = closedView
    ? { kind: 'closed' as const, label: doctorName, big: t.clinicClosed, sub: nextOpeningLabel }
    : data.activeDoctor?.doctorState && data.activeDoctor.doctorState !== 'in'
      ? { kind: 'away' as const, label: doctorName, big: trackActivityLabel(t, data.activeDoctor.doctorState), sub: stateBanner ?? t.waitSafe }
      : data.servingToken
        ? { kind: 'serving' as const, label: `${t.nowServing} · ${doctorName}`, big: padToken(data.servingToken), sub: '' }
        : data.waitingCount > 0 && data.seenToday === 0
          ? { kind: 'not-started' as const, label: doctorName, big: t.notStarted, sub: t.notStartedSub }
          : data.waitingCount > 0
            ? { kind: 'between' as const, label: doctorName, big: t.nextSoon, sub: t.waitSafe }
            : { kind: 'empty' as const, label: `${doctorName} · ${t.queueOpen}`, big: t.noActiveWait, sub: t.callToBook };
  const activity = closedView ? t.clinicClosed : trackActivityLabel(t, data.activeDoctor?.doctorState);
  const doctorIn = !closedView && (!data.activeDoctor?.doctorState || data.activeDoctor.doctorState === 'in');
  const terminal = tokenView.state === 'done' || tokenView.state === 'cancelled' || tokenView.state === 'not-found';
  const heroAccentDot =
    hero.kind === 'serving'
      ? 'bg-[#e4f222] animate-pulse-soft'
      : hero.kind === 'away' || hero.kind === 'not-started'
        ? 'bg-[#e4f222]'
        : hero.kind === 'closed'
          ? 'bg-[#6d6c6b]'
          : 'bg-[#e4f222] animate-pulse-soft';

  return (
    <div dir={isRtl ? 'rtl' : 'ltr'} lang={lang} className={`min-h-dvh text-[var(--color-charcoal)] ${terminal ? "bg-[var(--color-pure-white)]" : "bg-[var(--color-paper-warmth)]"}`}>
      {/* Apple-style Sticky Top Bar */}
      <header className={terminal ? "bg-[var(--color-pure-white)]" : "sticky top-0 z-40 border-b border-black/[0.06] bg-[var(--color-pure-white)]/85 backdrop-blur-md"}>
        <div className={`mx-auto flex max-w-xl items-center justify-between gap-3 px-4 ${terminal ? "h-[72px]" : "h-16"}`}>
          <div className="flex min-w-0 items-center gap-2.5">
            {!terminal && <QLogo className="h-6 w-6" />}
            {data.clinic.logoUrl ? (
              <img
                src={data.clinic.logoUrl}
                alt={data.clinic.name}
                className={`${terminal ? "h-11 w-11 rounded-[10px]" : "h-9 w-9 rounded-[10px]"} shrink-0 bg-white object-contain p-0.5 outline-1 -outline-offset-1 outline-black/10`}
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

      <main className="mx-auto max-w-xl space-y-4 px-4 py-5 sm:py-6">
        {/* Own shift only (read-only) + Live Indicator — clean, no duplicate status copy */}
        {!terminal && (
        <div className="flex items-center justify-between gap-2">
          <span className="border-beam-pill inline-flex items-center gap-1.5 rounded-[8px] border border-[#e5e7eb] bg-white px-3 py-1.5 text-[12px] font-medium text-[#0c0a08]">
            <Clock className="h-3.5 w-3.5 text-[#6d6c6b]" strokeWidth={1.6} />
            {shift === 'Morning' ? t.morningShift : t.eveningShift}
          </span>
          <span role="status" className="inline-flex items-center gap-1.5 rounded-[8px] border border-[#e5e7eb] bg-white px-3 py-1.5 text-[12px] font-medium text-[#0c0a08]">
            <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse-soft" />
            {t.live}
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
                <span className="rounded-[6px] bg-[var(--color-token-mint)] px-3 py-1 text-[22px] font-bold tabular-nums text-[var(--color-token-green)]">#{padToken(myToken)}</span>
              </p>
            )}
            <h2 className="mx-auto mt-5 max-w-[360px] text-[29px] min-[400px]:text-[32px] font-bold leading-[1.15] tracking-[-0.02em] text-[var(--color-ink-black)]">
              {tokenView.state === 'done'
                ? lang === 'en'
                  ? <>You have <span className="text-[var(--color-token-green)]">met the doctor</span></>
                  : t.metDoctor
                : tokenView.state === 'cancelled' ? t.tokenCancelled : unavailableHeading}
            </h2>
            {tokenView.state === 'done' ? (
              <>
                <p className="mx-auto mt-5 flex w-fit items-center gap-2.5 rounded-[8px] bg-[var(--color-token-mint)] px-5 py-2.5 text-[22px] font-semibold text-[var(--color-token-green)]">
                  <Heart className="h-6 w-6 shrink-0" /> {t.getWellSoon}
                </p>
                <p className="mt-5 text-[17px] text-[var(--color-graphite)]">{t.linkExpired}</p>
              </>
            ) : (
              <p className="mx-auto mt-4 max-w-[320px] text-[16px] leading-relaxed text-[var(--color-graphite)]">
                {tokenView.state === 'cancelled' ? t.tokenCancelledSub : unavailableSub}
              </p>
            )}
            {data.bookedAt && tokenView.state !== 'not-found' && (
              <p className="mt-4 flex items-center justify-center gap-2 text-[16px] font-medium text-[var(--color-graphite)]">
                <Calendar className="h-5 w-5 shrink-0" /> <span className="break-words">{data.bookedAt}</span>
              </p>
            )}
          </section>
        ) : (<>
        {/* Hero Live Queue Ticket — Obsidian editorial surface + Border Beam */}
        <Card
          surface="white"
          className="border-beam-dark animate-reveal-mask overflow-visible rounded-[16px] border-[#1a1919] bg-[#1a1919] p-0 text-white"
        >
          <div className="px-6 pb-6 pt-5 text-center">
            <div className="flex items-center justify-between gap-2 pb-4">
              <span className="inline-flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.06em] text-white/75">
                <span className={`h-2 w-2 rounded-full ${heroAccentDot}`} />
                {hero.label}
              </span>
              <span className="font-mono text-[11px] text-white/50 tabular-nums">
                {data.dateKey}
              </span>
            </div>

            <div className="flex min-h-[104px] items-center justify-center">
              {hero.kind === 'serving' ? (
                <div className="space-y-2">
                  <div className="inline-flex items-center justify-center rounded-[16px] bg-[#e4f222]/[0.08] px-7 py-3 ring-1 ring-[#e4f222]/25">
                    <span className="font-mono text-[88px] font-semibold leading-none tracking-[-0.04em] text-[#e4f222] tabular-nums sm:text-[108px]">
                      #{hero.big}
                    </span>
                  </div>
                </div>
              ) : (
                <div className="mx-auto max-w-[380px] space-y-2">
                  <p className="text-[26px] font-medium leading-[1.2] tracking-[-0.02em] text-white [text-wrap:balance] sm:text-[28px]">
                    {hero.big}
                  </p>
                  {hero.sub && (
                    <p className="text-[14px] leading-relaxed text-[#b8b6b3] [text-wrap:pretty]">{hero.sub}</p>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Clean hairline ticket separator */}
          <div className="mx-5 border-t border-white/10" aria-hidden="true" />

          {/* Integrated 3-Stat Strip — large arm's-length legible counters */}
          <div className="grid grid-cols-3 divide-x divide-white/10 px-2 py-5">
            <div className="px-2 text-center">
              <div className="inline-flex items-center gap-1 text-[11px] font-medium text-[#a3a2a1]">
                <Clock className="h-3.5 w-3.5" strokeWidth={1.6} /> {t.estWait}
              </div>
              <div className="mt-1.5 text-[30px] font-medium leading-none tracking-[-0.02em] text-white tabular-nums sm:text-[34px]">
                {estWaitLabel}
              </div>
            </div>
            <div className="px-2 text-center">
              <div className="text-[11px] font-medium text-[#a3a2a1]">{t.waiting}</div>
              <div className="mt-1.5 text-[30px] font-medium leading-none tracking-[-0.02em] text-[#e4f222] tabular-nums sm:text-[34px]">
                {data.waitingCount}
              </div>
            </div>
            <div className="px-2 text-center">
              <div className="text-[11px] font-medium text-[#a3a2a1]">{t.seenToday}</div>
              <div className="mt-1.5 text-[30px] font-medium leading-none tracking-[-0.02em] text-white tabular-nums sm:text-[34px]">
                {data.seenToday}
              </div>
            </div>
          </div>
        </Card>

        {/* Your Token Spotlight — only for a token in today's queue */}
        {tokenView.state !== 'none' && (
          <Card
            surface="white"
            className={`animate-reveal-mask flex items-center justify-between rounded-[16px] p-5 ${
              tokenView.state === 'serving' && !waitSuppressed
                ? 'border-beam-card bg-white animate-pulse-confirm'
                : tokenView.state === 'waiting' && !waitSuppressed && data.servingToken && myToken - data.servingToken === 1
                ? 'border-beam-card bg-white'
                : 'border-beam-card bg-white'
            }`}
          >
            <div className="flex items-center gap-3">
              {tokenView.state === 'serving' && !waitSuppressed && <ClinicMascot mood="celebrate" size="sm" />}
              <div>
                <p className="text-[12px] font-medium text-[var(--color-stone)]">
                  {t.yourToken} · {shift === 'Morning' ? t.morningShift : t.eveningShift}
                </p>
                <p className="text-[52px] font-medium leading-none tracking-[-0.03em] text-[var(--color-ink-black)] tabular-nums sm:text-[56px]">
                  <NumberOdometer value={myToken} digits={3} prefix="#" />
                </p>
                {data.bookedAt && <p className="mt-1 break-words text-[12px] font-medium leading-snug text-[var(--color-stone)]">{data.bookedAt}</p>}
              </div>
            </div>
            <Badge
              variant={
                tokenView.state === 'serving' && !waitSuppressed
                  ? 'success'
                  : tokenView.state === 'waiting' && !waitSuppressed && data.servingToken && myToken - data.servingToken === 1
                  ? 'marigold'
                  : 'blue'
              }
            >
              {waitSuppressed
                ? activity
                : tokenView.state === 'serving'
                ? t.yourTurnNow
                : tokenView.state === 'skipped'
                ? t.tokenSkipped
                : peopleAhead === 0
                ? t.youAreNext
                : t.ahead(peopleAhead)}
            </Badge>
          </Card>
        )}

        {/* Privacy-First Queue Lineup with progress rail & clear legend */}
        <Card surface="white" className="space-y-4 rounded-[16px] border-[#e5e7eb] p-5">
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-[16px] font-medium text-[#0c0a08]">
                {t.queueLineup}
              </h2>
              <div className="flex items-center gap-3 text-[12px] text-[#6d6c6b]">
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-full bg-[#0c0a08]" />
                  {t.serving}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-full border border-[#0c0a08]/40 bg-white" />
                  {t.waiting}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-full bg-[#d3d3d3]" />
                  {t.seen}
                </span>
              </div>
            </div>

            {data.tokens.length > 0 && (
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#f4f2f0]" aria-hidden="true">
                <div
                  className="h-full rounded-full bg-[#e4f222] transition-[width] duration-500 ease-out"
                  style={{
                    width: `${Math.min(
                      100,
                      Math.round(
                        (data.tokens.filter((tok) => tok.s === 'DONE').length / data.tokens.length) * 100
                      )
                    )}%`,
                  }}
                />
              </div>
            )}
          </div>

          {data.tokens.length === 0 ? (
            <EmptyState
              mood="calm"
              title={t.queueWideOpen}
              description={t.queueWideOpenSub}
            />
          ) : (
          <div className="grid grid-cols-4 gap-2.5">
              {data.tokens.map((tok) => {
                const isInteractive = tok.s === 'WAITING' || tok.s === 'SERVING';
                const tileClass = `min-w-0 rounded-[12px] border px-1.5 py-3.5 text-center font-mono text-[18px] tabular-nums transition-[border-color,background-color,transform] duration-150 sm:text-[20px] ${
                  tok.s === 'SERVING'
                    ? 'border-beam-tile bg-[#0c0a08] font-semibold text-[#e4f222]'
                    : tok.s === 'DONE' || tok.s === 'SKIPPED'
                      ? 'overflow-hidden border-[#e5e7eb] bg-[#f4f2f0] font-normal text-[#6d6c6b] line-through opacity-55'
                      : tok.t === myToken
                        ? 'border-beam-tile bg-[#e4f222] font-semibold text-[#0c0a08]'
                        : 'overflow-hidden border-[#0c0a08]/25 bg-white font-medium text-[#0c0a08] hover:border-[#0c0a08] hover:bg-[#f4f2f0]'
                }`;
                return isInteractive ? (
                  <button
                    key={tok.t}
                    type="button"
                    aria-pressed={tok.t === myToken}
                    aria-label={`Track token ${padToken(tok.t)}`}
                    onClick={() => selectMyToken(tok.t)}
                    className={`${tileClass} cursor-pointer active:scale-[0.96]`}
                  >
                    <span className="block">{padToken(tok.t)}</span>
                    {tok.s === 'SERVING' ? (
                      <span className="block font-sans font-medium leading-tight truncate text-[10px]">
                        {TRACK_STRINGS[lang].serving}
                      </span>
                    ) : tok.t === myToken ? (
                      <span className="block font-sans font-medium leading-tight truncate text-[10px]">
                        You
                      </span>
                    ) : null}
                  </button>
                ) : (
                  <span key={tok.t} className={tileClass}>
                    <span className="block">{padToken(tok.t)}</span>
                  </span>
                );
              })}
            </div>
          )}
          {!terminal && myToken === 0 && data.tokens.some((tok) => tok.s === 'WAITING' || tok.s === 'SERVING') && (
            <p className="text-center text-[12px] text-[#6d6c6b]">
              Tap your token number above to track your position &amp; wait time
            </p>
          )}
        </Card>

        </>)}
        {data.clinic.phone && (
          <div className={terminal ? 'pt-6' : 'pt-1'}>
            <a
              href={`tel:${data.clinic.phone.replace(/[^+\d]/g, '')}`}
              className={terminal
                ? 'flex w-full items-center gap-3 rounded-[12px] bg-[var(--color-token-green)] px-6 py-4 text-white transition-transform duration-150 active:scale-[0.985]'
                : 'flex min-h-[54px] w-full items-center justify-between gap-3 rounded-[12px] border border-[#e5e7eb] bg-white px-4 py-3 text-[#0c0a08] transition-[border-color,transform] duration-150 hover:border-[#0c0a08]/35 active:scale-[0.985]'}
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
                  <span className="flex min-w-0 items-center gap-2.5 text-left">
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[8px] border border-[#e5e7eb] bg-[#f4f2f0]">
                      <Phone className="h-4 w-4 text-[#0c0a08]" strokeWidth={1.6} />
                    </span>
                    <span className="min-w-0 whitespace-normal break-words text-[13px] text-[#6d6c6b]">{t.callReceptionHelp}</span>
                  </span>
                  <span className="shrink-0 font-mono text-[16px] font-semibold text-[#0c0a08] tabular-nums">
                    {data.clinic.phone}
                  </span>
                </>
              )}
            </a>
            {!terminal && (
              <p className="mt-3 flex items-center justify-center gap-1.5 text-center text-[12px] text-[#6d6c6b]">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse-soft" />
                Updates automatically — no need to refresh
              </p>
            )}
          </div>
        )}
      </main>
    </div>
  );
}
