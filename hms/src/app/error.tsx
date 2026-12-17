'use client';

import { useEffect } from 'react';
import { ErrorStateView } from '@/components/ui/error-state';

export default function RootErrorPage({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error('[app-error-boundary]', error);
  }, [error]);

  return (
    <ErrorStateView
      code="500"
      mood="calm"
      title="Something went wrong"
      description="We hit an unexpected error while loading this page. Your queue and billing data are safe — please try again."
      digest={error.digest}
      onRetry={reset}
      primaryHref="/"
      primaryLabel="Back to Home"
      secondaryHref="/track"
      secondaryLabel="Open Live Queue Board"
    />
  );
}
