import { AppShell } from '@/components/layout/AppShell';
import { ErrorStateView } from '@/components/ui/error-state';

export default function WorkspaceNotFoundPage() {
  return (
    <AppShell>
      <ErrorStateView
        compact
        code="404"
        mood="search"
        title="Workspace page not found"
        description="This hospital workspace module or record doesn't exist or isn't available for your role."
        primaryHref="/app/dashboard"
        primaryLabel="Go to Dashboard"
        secondaryHref="/app/desk"
        secondaryLabel="Open OPD Reception"
      />
    </AppShell>
  );
}
