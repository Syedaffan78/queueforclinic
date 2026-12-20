'use client';

import { useEffect } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { createRealtimeClient, type SealedLiveQuery } from '@neon/realtime/client';
import type { QueueLiveRow } from '@/lib/neon-realtime';

/** Neon Realtime invalidates patient queue; 4s polling remains fallback. */
export function useNeonQueueRealtime(slug: string, dt: string, shift: string) {
  const qc = useQueryClient();
  useEffect(() => {
    if (!slug) return;
    let cancelled = false;
    let client: ReturnType<typeof createRealtimeClient> | null = null;
    let sub: { unsubscribe: () => void; renew: (q: SealedLiveQuery<QueueLiveRow>) => Promise<void>; onChange: (fn: () => void) => void } | null = null;
    let renewTimer: ReturnType<typeof setInterval> | null = null;
    const fetchSealed = async () => {
      const res = await fetch('/api/public/queue/live', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ slug, dt, shift }),
        cache: 'no-store',
      });
      if (!res.ok) throw new Error('Realtime unavailable');
      return res.json() as Promise<{ url: string; sealed: SealedLiveQuery<QueueLiveRow> }>;
    };
    void (async () => {
      try {
        const first = await fetchSealed();
        if (cancelled) return;
        client = createRealtimeClient({ url: first.url });
sub = client.subscribe(first.sealed);
        renewTimer = setInterval(() => { void fetchSealed().then((r) => sub?.renew(r.sealed)).catch(() => {}); }, 4 * 60 * 1000);
        let firstSnapshot = true;
        sub.onChange(() => {
          if (firstSnapshot) { firstSnapshot = false; return; }
          void qc.invalidateQueries({ queryKey: ['public-queue', slug], refetchType: 'active' });
        });
      } catch {
        // Polling fallback stays active.
      }
    })();
    return () => { cancelled = true; if (renewTimer) clearInterval(renewTimer); sub?.unsubscribe(); client?.close(); };
  }, [slug, dt, shift, qc]);
}
