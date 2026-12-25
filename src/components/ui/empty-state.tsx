import { CheckCircle2, Inbox, Search, type LucideIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import type { MascotMood } from '@/components/ui/clinic-mascot';

interface EmptyStateProps {
  icon?: LucideIcon;
  mood?: MascotMood;
  illustration?: 'mascot' | 'reception' | 'doctor';
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
}

function fallbackIconForMood(mood: MascotMood): LucideIcon {
  if (mood === 'search') return Search;
  if (mood === 'celebrate') return CheckCircle2;
  return Inbox;
}

export function EmptyState({
  icon,
  mood = 'calm',
  title,
  description,
  actionLabel,
  onAction,
}: EmptyStateProps) {
  const Icon = icon ?? fallbackIconForMood(mood);

  return (
    <div className="flex flex-col items-center justify-center rounded-[12px] border border-dashed border-[#d3d3d3] bg-[#f4f2f0] px-6 py-10 text-center">
      <span
        aria-hidden="true"
        className="mb-3.5 flex h-11 w-11 items-center justify-center rounded-[12px] border border-[#e5e7eb] bg-white text-[#0c0a08]"
      >
        <Icon className="h-5 w-5" strokeWidth={1.5} />
      </span>

      <h3 className="text-[15px] font-normal text-[#0c0a08]">{title}</h3>
      <p className="mt-1 max-w-sm text-[13px] leading-relaxed text-[#6d6c6b]">
        {description}
      </p>
      {actionLabel && onAction && (
        <Button className="mt-4" size="sm" onClick={onAction}>
          {actionLabel}
        </Button>
      )}
    </div>
  );
}
