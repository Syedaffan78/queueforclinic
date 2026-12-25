import * as React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/lib/utils';

export const buttonVariants = cva(
  'group inline-flex items-center justify-center gap-2 whitespace-nowrap font-normal transition-[color,background-color,border-color,opacity] duration-200 ease-out focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0c0a08] disabled:pointer-events-none disabled:opacity-45 touch-manipulation cursor-pointer',
  {
    variants: {
      variant: {
        primary: 'rounded-[6px] bg-[#e4f222] text-[#0c0a08] hover:bg-[#d8e61e]',
        ghost: 'rounded-[6px] bg-transparent text-[#0c0a08] hover:bg-[#f4f2f0]',
        subtle: 'rounded-[6px] border border-[#e5e7eb] bg-white text-[#0c0a08] hover:bg-[#f4f2f0]',
        outline: 'rounded-[6px] border border-[#0c0a08] bg-transparent text-[#0c0a08] hover:bg-[#f4f2f0]',
        link: 'rounded-[6px] bg-transparent text-[#0c0a08] underline underline-offset-4 hover:bg-[#f4f2f0] px-1.5 py-1',
        danger: 'rounded-[6px] border border-[#b91c1c]/30 bg-[#fef2f2] text-[#991b1b] hover:bg-[#fee2e2]',
      },
      size: {
        default: 'min-h-[44px] px-5 text-[14px] leading-none',
        sm: 'min-h-[44px] sm:min-h-[36px] px-3.5 text-[13px] leading-none',
        lg: 'min-h-[48px] px-6 text-[15px] leading-none',
        icon: 'h-11 w-11 sm:h-9 sm:w-9 rounded-[6px]',
      },
    },
    defaultVariants: {
      variant: 'primary',
      size: 'default',
    },
  }
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, ...props }, ref) => (
    <button
      ref={ref}
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    />
  )
);
Button.displayName = 'Button';
