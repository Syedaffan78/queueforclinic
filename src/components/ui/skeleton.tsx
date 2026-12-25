import { cn } from '@/lib/utils';

export function Skeleton({ className }: { className?: string }) {
  return (
    <div
      className={cn('shimmer-surface rounded-[10px]', className)}
      aria-hidden="true"
    />
  );
}

export function TableRowsSkeleton({ rows = 5, cols = 4 }: { rows?: number; cols?: number }) {
  return (
    <div className="space-y-3 py-2" role="status" aria-label="Loading">
      <div
        className="grid gap-3 border-b border-[#e5e7eb] pb-3"
        style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}
      >
        {Array.from({ length: cols }).map((_, idx) => (
          <Skeleton key={idx} className="h-3.5 w-20 rounded-[6px]" />
        ))}
      </div>
      {Array.from({ length: rows }).map((_, r) => (
        <div
          key={r}
          className="grid items-center gap-3 py-2"
          style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}
        >
          {Array.from({ length: cols }).map((__, c) => (
            <Skeleton
              key={c}
              className={cn('h-4 rounded-[6px]', c === 0 ? 'w-3/4' : c === cols - 1 ? 'ml-auto w-16' : 'w-2/3')}
            />
          ))}
        </div>
      ))}
    </div>
  );
}
