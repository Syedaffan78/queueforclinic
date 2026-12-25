import type { LucideIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ClinicMascot, type MascotMood } from '@/components/ui/clinic-mascot';

interface EmptyStateProps {
  icon?: LucideIcon;
  mood?: MascotMood;
  illustration?: 'mascot' | 'reception' | 'doctor';
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
}

export function EmptyState({
  mood = 'calm',
  illustration = 'mascot',
  title,
  description,
  actionLabel,
  onAction,
}: EmptyStateProps) {
  return (
    <div className="flex flex-col items-center justify-center rounded-[12px] border border-dashed border-[#d3d3d3] bg-[#f4f2f0] px-6 py-12 text-center">
      {illustration === 'reception' ? (
        <div className="mb-4 overflow-hidden rounded-[16px] border border-black/[0.08] bg-white p-2 shadow-sm animate-mascot-float">
          <img
            src="/illustrations/reception-empty.jpg"
            alt="Clinic Reception Desk"
            className="h-36 w-48 object-contain"
          />
        </div>
      ) : illustration === 'doctor' ? (
        <div className="mb-4 overflow-hidden rounded-[16px] border border-black/[0.08] bg-white p-2 shadow-sm animate-mascot-float">
          <img
            src="/illustrations/doctors-empty.png"
            alt="Clinic Doctors Team"
            className="h-32 w-52 object-cover object-top"
          />
        </div>
      ) : (
        <ClinicMascot mood={mood} size="md" className="mb-2" />
      )}

      <h3 className="text-[16px] font-normal text-[#0c0a08]">{title}</h3>
      <p className="mt-1.5 max-w-md text-[13px] leading-relaxed text-[#6d6c6b]">
        {description}
      </p>
      {actionLabel && onAction && (
        <Button className="mt-5" onClick={onAction}>
          {actionLabel}
        </Button>
      )}
    </div>
  );
}
