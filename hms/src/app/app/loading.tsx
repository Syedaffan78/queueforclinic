import { AppShell } from '@/components/layout/AppShell';
import { Card } from '@/components/ui/card';
import { Skeleton, TableRowsSkeleton } from '@/components/ui/skeleton';

export default function WorkspaceLoadingPage() {
  return (
    <AppShell>
      <div className="space-y-6" role="status" aria-label="Loading workspace">
        <div className="space-y-2">
          <Skeleton className="h-3.5 w-36 rounded-md" />
          <Skeleton className="h-8 w-64 rounded-lg" />
        </div>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-28 rounded-[14px]" />
          ))}
        </div>
        <Card surface="white">
          <TableRowsSkeleton rows={5} cols={4} />
        </Card>
      </div>
    </AppShell>
  );
}
