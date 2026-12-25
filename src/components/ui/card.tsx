import * as React from 'react';
import { cn } from '@/lib/utils';

export function Card({
  className,
  surface = 'white',
  ...props
}: React.HTMLAttributes<HTMLDivElement> & {
  surface?: 'white' | 'warm' | 'sky' | 'marigold' | 'coral' | 'midnight' | 'blue-wash';
}) {
  const styles = {
    white: 'rounded-[16px] bg-white border border-[#e5e7eb] text-[#0c0a08]',
    warm: 'rounded-[12px] bg-[#f4f2f0] border border-[#e5e7eb] text-[#0c0a08]',
    sky: 'rounded-[12px] bg-[#f4f2f0] border border-[#e5e7eb] text-[#0c0a08]',
    marigold: 'rounded-[12px] bg-[#fffbeb] border border-[#d97706]/30 text-[#0c0a08]',
    coral: 'rounded-[12px] bg-[#fef2f2] border border-[#b91c1c]/25 text-[#991b1b]',
    'blue-wash': 'rounded-[12px] bg-[#f4f2f0] border border-[#e5e7eb] text-[#0c0a08]',
    midnight: 'rounded-[16px] bg-[#1a1919] border border-[#1a1919] text-white',
  }[surface];

  return (
    <div
      className={cn('p-5 sm:p-6', styles, className)}
      {...props}
    />
  );
}

export function CardHeader({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cn('flex flex-col gap-1 pb-4', className)} {...props} />;
}

export function CardTitle({ className, ...props }: React.HTMLAttributes<HTMLHeadingElement>) {
  return (
    <h3
      className={cn('text-[18px] font-normal tracking-[-0.01em] text-[#0c0a08]', className)}
      {...props}
    />
  );
}

export function CardDescription({ className, ...props }: React.HTMLAttributes<HTMLParagraphElement>) {
  return <p className={cn('text-[14px] font-normal leading-relaxed text-[#6d6c6b]', className)} {...props} />;
}
