'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { ArrowRight, Building2, Clock, MapPin, RefreshCw, Search } from 'lucide-react';
import { AnimatedIcon } from '@/components/ui/animated-icon';
import { Button, buttonVariants } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { Input } from '@/components/ui/input';
import { QLogo } from '@/components/ui/q-logo';
import { Skeleton } from '@/components/ui/skeleton';

interface PublicClinic {
  slug: string;
  name: string;
  tagline: string;
  address: string;
  logoUrl: string;
  opdHours: string;
}

export default function SelectHospitalTrackPage() {
  const [q, setQ] = useState('');

  const { data, isLoading, isError, refetch } = useQuery<{ clinics: PublicClinic[] }>({
    queryKey: ['public-clinics', q],
    queryFn: async () => {
      const res = await fetch(`/api/public/clinics?q=${encodeURIComponent(q)}`);
      if (!res.ok) throw new Error('Failed to load hospitals');
      return res.json();
    },
  });

  const clinics = data?.clinics ?? [];

  return (
    <div className="min-h-dvh bg-[var(--color-paper-warmth)] text-[var(--color-charcoal)]">
      {/* Apple-style Minimal Header */}
      <header className="sticky top-0 z-40 h-16 border-b border-black/[0.06] bg-[var(--color-pure-white)]/85 backdrop-blur-md">
        <div className="mx-auto flex h-full max-w-[960px] items-center justify-between gap-3 px-4 sm:px-8">
          <Link
            href="/"
            className="flex min-h-[44px] items-center gap-2 text-[15px] font-normal tracking-[-0.01em] text-[#0c0a08]"
          >
            <QLogo className="h-7 w-7" />
            QueueForClinic
          </Link>
          <Link href="/login" className={buttonVariants({ size: 'sm' })}>
            Staff Sign in
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-[960px] space-y-6 px-4 py-10 sm:px-8">
        <div className="animate-reveal-mask space-y-2 text-center">
          <h1 className="text-[32px] font-semibold tracking-[-0.025em] text-[var(--color-ink-black)] sm:text-[40px]">
            Select Your Hospital
          </h1>
          <p className="text-[15px] text-[var(--color-graphite)]">
            Choose a hospital to view its live OPD queue. To book a token, call the hospital reception.
          </p>
        </div>

        <div className="mx-auto max-w-md">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3.5 top-3.5 h-4 w-4 text-[var(--color-stone)]" />
            <Input
              className="h-11 bg-[var(--color-pure-white)] pl-10"
              placeholder="Search hospital name or city…"
              value={q}
              onChange={(e) => setQ(e.target.value)}
            />
          </div>
        </div>

        {isLoading ? (
          <div className="grid gap-4 sm:grid-cols-2">
            {Array.from({ length: 4 }).map((_, i) => (
              <Skeleton key={i} className="h-36 rounded-[12px]" />
            ))}
          </div>
        ) : isError ? (
          <Card className="mx-auto max-w-md space-y-3 text-center">
            <h2 className="text-[18px] font-normal text-[#0c0a08]">
              Could not load hospitals
            </h2>
            <p className="text-[14px] text-[#6d6c6b]">
              The hospital directory is temporarily unavailable. Check your connection and try again.
            </p>
            <div className="pt-1">
              <Button type="button" variant="subtle" size="sm" onClick={() => refetch()}>
                <RefreshCw className="h-3.5 w-3.5" strokeWidth={1.6} />
                Try again
              </Button>
            </div>
          </Card>
        ) : clinics.length === 0 ? (
          <EmptyState
            icon={Building2}
            mood={q ? 'search' : 'calm'}
            title={q ? 'No matching hospitals' : 'No active hospitals found'}
            description={
              q
                ? `No hospital matched "${q}". Try another name or clear your search.`
                : 'Hospitals will appear here automatically.'
            }
            actionLabel={q ? 'Clear search' : undefined}
            onAction={q ? () => setQ('') : undefined}
          />
        ) : (
          <div className="grid gap-4 sm:grid-cols-2">
            {clinics.map((c) => (
              <Card
                key={c.slug}
                surface="white"
                className="animate-reveal-mask flex h-full flex-col justify-between p-5 transition-colors hover:border-black/[0.18]"
              >
                <div className="flex min-w-0 items-start gap-3.5">
                  {c.logoUrl ? (
                    <img
                      src={c.logoUrl}
                      alt={c.name}
                      className="h-11 w-11 shrink-0 rounded-xl border border-black/[0.08] bg-white object-contain p-1"
                    />
                  ) : (
                    <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[var(--color-sky-tint)] text-[14px] font-bold text-[var(--color-notion-blue)]">
                      {c.name.slice(0, 2).toUpperCase()}
                    </span>
                  )}
                  <div className="min-w-0 flex-1">
                    <h2 className="truncate text-[17px] font-semibold text-[var(--color-ink-black)]">
                      {c.name}
                    </h2>
                    {c.address && (
                      <p className="mt-0.5 flex items-start gap-1 text-[12px] leading-snug text-[var(--color-stone)]">
                        <MapPin className="mt-0.5 h-3 w-3 shrink-0" />
                        <span className="min-w-0 break-words">{c.address}</span>
                      </p>
                    )}
                    <p className="mt-0.5 flex items-start gap-1 text-[12px] leading-snug text-[var(--color-stone)]">
                      <Clock className="mt-0.5 h-3 w-3 shrink-0" />
                      <span className="min-w-0 break-words">{c.opdHours}</span>
                    </p>
                  </div>
                </div>

                <div className="mt-auto flex items-center gap-2.5 pt-5">
                  <Link
                    href={`/track/${c.slug}`}
                    className={buttonVariants({ size: 'sm', className: 'flex-1' })}
                  >
                    Live Queue
                    <AnimatedIcon icon={ArrowRight} motion="hover-nudge" className="h-3.5 w-3.5" />
                  </Link>
                </div>
              </Card>
            ))}
          </div>
        )}
      </main>
    </div>
  );
}
