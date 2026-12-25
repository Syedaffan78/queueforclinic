import * as React from 'react';
import { cn } from '@/lib/utils';

type BadgeVariant = 'neutral' | 'blue' | 'ember' | 'dark' | 'success' | 'marigold';

const VARIANT_STYLES: Record<BadgeVariant, string> = {
  neutral: 'bg-[#f4f2f0] text-[#0c0a08] border border-[#e5e7eb]',
  blue: 'bg-[#e4f222] text-[#0c0a08] border border-[#0c0a08]/15',
  ember: 'bg-[#fef2f2] text-[#991b1b] border border-[#b91c1c]/25',
  dark: 'bg-[#1a1919] text-white border border-[#1a1919]',
  success: 'bg-[#ecfdf5] text-[#166534] border border-[#15803d]/25',
  marigold: 'bg-[#fffbeb] text-[#92400e] border border-[#d97706]/30',
};

const DOT_STYLES: Record<BadgeVariant, string> = {
  neutral: 'bg-[#6d6c6b]',
  blue: 'bg-[#0c0a08]',
  ember: 'bg-[#b91c1c]',
  dark: 'bg-[#e4f222]',
  success: 'bg-[#15803d]',
  marigold: 'bg-[#d97706]',
};

export function Badge({
  className,
  variant = 'neutral',
  dot = false,
  children,
  ...props
}: React.HTMLAttributes<HTMLSpanElement> & {
  variant?: BadgeVariant;
  dot?: boolean;
}) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-[6px] px-2 py-0.5 text-[11px] font-normal leading-4 tracking-[0.02em] tabular-nums whitespace-nowrap',
        VARIANT_STYLES[variant],
        className
      )}
      {...props}
    >
      {dot && <span aria-hidden="true" className={cn('h-1.5 w-1.5 rounded-full shrink-0', DOT_STYLES[variant])} />}
      {children}
    </span>
  );
}
