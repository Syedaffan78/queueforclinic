import * as React from 'react';
import { cn } from '@/lib/utils';

export const Input = React.forwardRef<
  HTMLInputElement,
  React.InputHTMLAttributes<HTMLInputElement>
>(({ className, ...props }, ref) => (
  <input
    ref={ref}
    className={cn(
      'h-11 w-full min-w-0 max-w-full rounded-[10px] border border-[#d3d3d3] bg-white px-3.5 text-[16px] sm:text-[14px] font-normal text-[#0c0a08] placeholder:text-[#6d6c6b] transition-colors focus:border-[#0c0a08] focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-[#0c0a08]/40 aria-[invalid=true]:border-[#b91c1c] aria-[invalid=true]:focus:border-[#b91c1c] disabled:bg-[#f4f2f0] disabled:text-[#6d6c6b] disabled:opacity-80',
      className
    )}
    {...props}
  />
));
Input.displayName = 'Input';

export const Textarea = React.forwardRef<
  HTMLTextAreaElement,
  React.TextareaHTMLAttributes<HTMLTextAreaElement>
>(({ className, ...props }, ref) => (
  <textarea
    ref={ref}
    className={cn(
      'w-full rounded-[10px] border border-[#d3d3d3] bg-white p-3.5 text-[16px] sm:text-[14px] font-normal text-[#0c0a08] placeholder:text-[#6d6c6b] transition-colors focus:border-[#0c0a08] focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-[#0c0a08]/40 aria-[invalid=true]:border-[#b91c1c] disabled:bg-[#f4f2f0] disabled:text-[#6d6c6b] disabled:opacity-80',
      className
    )}
    {...props}
  />
));
Textarea.displayName = 'Textarea';
