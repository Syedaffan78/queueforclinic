'use client';

import { useEffect } from 'react';
import { AppShell } from '@/components/layout/AppShell';
import { ErrorStateView } from '@/components/ui/error-state';

export default function WorkspaceErrorPage({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error('[workspace-error-boundary]', error);
  }, [error]);

  const msg = (error.message || '').toLowerCase();
  const isForbidden = msg.includes('403') || msg.includes('forbidden') || msg.includes('lacks');
  const isAuth = msg.includes('401') || msg.includes('unauthorized');

  const code = isAuth ? '401' : isForbidden ? '403' : '500';
  const title = isAuth
    ? 'Session expired'
    : isForbidden
    ? 'Access restricted'
    : 'Workspace ran into an error';
  const description = isAuth
    ? 'Your hospital staff session has expired. Please sign in again to continue.'
    : isForbidden
    ? 'Your account does not have permission to view this module. Contact your clinic Doctor if you need access.'
    : 'Something went wrong while loading this workspace view. Your data is safe — try again or return to the dashboard.';

  return (
    <AppShell>
      <ErrorStateView
        compact
        code={code}
        mood="calm"
        title={title}
        description={description}
        digest={error.digest}
        onRetry={isAuth ? undefined : reset}
        primaryHref={isAuth ? '/login' : '/app/dashboard'}
        primaryLabel={isAuth ? 'Sign In Again' : 'Go to Dashboard'}
        secondaryHref={isAuth ? '/' : '/app/desk'}
        secondaryLabel={isAuth ? 'Back to Home' : 'Open OPD Queue'}
      />
    </AppShell>
  );
}
