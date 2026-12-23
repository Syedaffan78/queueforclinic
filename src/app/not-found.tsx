import { ErrorStateView } from '@/components/ui/error-state';

export default function NotFoundPage() {
  return (
    <ErrorStateView
      code="404"
      mood="search"
      title="Page not found"
      description="The hospital link, queue page, or workspace route you opened doesn't exist or may have been moved."
      primaryHref="/"
      primaryLabel="Back to Home"
      secondaryHref="/track"
      secondaryLabel="Browse Live Hospital Queues"
    />
  );
}
