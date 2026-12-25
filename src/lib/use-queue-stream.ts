'use client';

import { useEffect, useRef } from 'react';
import { useQueryClient } from '@tanstack/react-query';

/**
 * Background polling refresh (SSE removed: in-process events don't work on
 * serverless). Uses a 15s cadence and pauses when the tab is hidden to avoid
 * double-fetching during normal sidebar navigation.
 */
export function useQueueStream(options: { slug?: string; queryKey?: string[]; queryKeys?: string[][] }) {
  const qc = useQueryClient();
  const keys = options.queryKeys ?? (options.queryKey ? [options.queryKey] : []);
  const ref = useRef(keys);
  ref.current = keys;
  const sig = keys.map((k) => k.join(':')).join('|');

  useEffect(() => {
    if (options.slug === '') return;
    const id = setInterval(() => {
      if (typeof document !== 'undefined' && document.visibilityState !== 'visible') return;
      for (const key of ref.current) {
        void qc.invalidateQueries({ queryKey: key, refetchType: 'active' });
      }
    }, 15_000);
    return () => clearInterval(id);
  }, [options.slug, sig, qc]);
}
