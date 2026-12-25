'use client';

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { Toaster } from 'sonner';

/**
 * Client data layer for the signed-in workspace and the live queue board.
 * Only the routes under (shell) mount this: the public login page needs none
 * of it, and shipping react-query + sonner there cost ~17 kB gzip on a cold
 * phone visit for no benefit.
 */
/** Rolling session: Auth.js re-signs the JWT with a fresh 30-day expiry
 * on every GET /api/auth/session, but nothing called it (no
 * SessionProvider), so expiry was fixed at sign-in. Ping on mount, every
 * 30 min, and when the tab becomes visible again. */
function SessionKeepAlive() {
  useEffect(() => {
    const ping = () => {
      fetch('/api/auth/session', { credentials: 'same-origin' }).catch(() => {});
    };
    ping();
    const id = setInterval(ping, 30 * 60 * 1000);
    const onVisible = () => {
      if (document.visibilityState === 'visible') ping();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      clearInterval(id);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, []);
  return null;
}

export function Providers({ children }: { children: React.ReactNode }) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: 30_000,
            gcTime: 5 * 60_000,
            refetchOnWindowFocus: false,
            refetchOnReconnect: true,
            retry: 1,
          },
        },
      })
  );

  return (
    <QueryClientProvider client={queryClient}>
      <SessionKeepAlive />
      {children}
      <Toaster richColors position="top-right" closeButton />
    </QueryClientProvider>
  );
}
