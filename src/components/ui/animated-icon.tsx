import type { LucideIcon, LucideProps } from 'lucide-react';
import { cn } from '@/lib/utils';

export type IconMotion =
  | 'hover-nudge'
  | 'hover-scale'
  | 'hover-lift'
  | 'hover-rotate'
  | 'pulse'
  | 'confirm'
  | 'pop'
  | 'spin-slow'
  | 'none';

interface AnimatedIconProps extends LucideProps {
  icon: LucideIcon;
  motion?: IconMotion;
}

/**
 * Animate UI–style interactive Lucide icon wrapper.
 * Uses GPU-composited transform/opacity micro-interactions aligned with
 * QueueForClinic's calm Apple-minimal motion curve and respects
 * `prefers-reduced-motion` via globals.css.
 */
export function AnimatedIcon({
  icon: Icon,
  motion = 'hover-scale',
  className,
  strokeWidth = 1.6,
  ...props
}: AnimatedIconProps) {
  const motionClass = {
    'hover-nudge':
      'transition-transform duration-200 [transition-timing-function:cubic-bezier(0.23,1,0.32,1)] group-hover:translate-x-0.5',
    'hover-scale':
      'transition-transform duration-200 [transition-timing-function:cubic-bezier(0.23,1,0.32,1)] group-hover:scale-105 group-active:scale-95',
    'hover-lift':
      'transition-transform duration-200 [transition-timing-function:cubic-bezier(0.23,1,0.32,1)] group-hover:-translate-y-0.5',
    'hover-rotate':
      'transition-transform duration-200 [transition-timing-function:cubic-bezier(0.23,1,0.32,1)] group-hover:rotate-12',
    pulse: 'animate-pulse-soft',
    confirm: 'animate-pulse-confirm',
    pop: 'animate-icon-pop',
    'spin-slow': 'animate-spin [animation-duration:2.8s]',
    none: '',
  }[motion];

  return (
    <Icon
      strokeWidth={strokeWidth}
      className={cn('shrink-0', motionClass, className)}
      {...props}
    />
  );
}

interface AnimatedIconSwapProps {
  active: boolean;
  iconA: LucideIcon;
  iconB: LucideIcon;
  className?: string;
  strokeWidth?: number;
}

/**
 * Crossfades between two Lucide icons with a smooth scale + blur transition.
 */
export function AnimatedIconSwap({
  active,
  iconA: IconA,
  iconB: IconB,
  className = 'h-4 w-4',
  strokeWidth = 1.6,
}: AnimatedIconSwapProps) {
  const ActiveIcon = active ? IconB : IconA;
  return (
    <ActiveIcon
      key={active ? 'b' : 'a'}
      strokeWidth={strokeWidth}
      className={cn('shrink-0 animate-icon-blur', className)}
    />
  );
}
