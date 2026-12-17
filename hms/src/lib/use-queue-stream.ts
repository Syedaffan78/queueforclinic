'use client';

import { useEffect, useRef } from 'react';
import { useQueryClient } from '@tanstack/react-query';

/**
 * Subscribes to Server-Sent Events for instant queue, billing & OPD status updates,
 * invalidating matching active React Query keys immediately and catching up on reconnect.
 */
export function useQueueStream(options: {
  slug?: string;
  queryKey?: string[];
  queryKeys?: string[][];
}) {
  const qc = useQueryClient();
  const { slug, queryKey, queryKeys } = options;
  const resolvedKeys = queryKeys ?? (queryKey ? [queryKey] : []);
  const keysRef = useRef(resolvedKeys);
  keysRef.current = resolvedKeys;
  const keySig = resolvedKeys.map((k) => k.join(':')).join('|');

  useEffect(() => {
    if (typeof EventSource === 'undefined') return;
    if (slug === '') return;

    const url = slug
      ? `/api/public/queue/stream?slug=${encodeURIComponent(slug)}`
      : '/api/queue/stream';

    const invalidateAll = () => {
      for (const key of keysRef.current) {
        void qc.invalidateQueries({ queryKey: key, refetchType: 'active' });
      }
    };

    const es = new EventSource(url);
    let hadError = false;

    es.onopen = () => {
      if (hadError) {
        hadError = false;
        invalidateAll();
      }
    };

    es.onmessage = () => {
      invalidateAll();
    };

    es.onerror = () => {
      hadError = true;
    };

    return () => {
      es.close();
    };
  }, [slug, keySig, qc]);
}
