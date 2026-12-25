'use client';

import * as React from 'react';
import * as DialogPrimitive from '@radix-ui/react-dialog';
import { X } from 'lucide-react';
import { cn } from '@/lib/utils';

export const Sheet = DialogPrimitive.Root;
export const SheetTrigger = DialogPrimitive.Trigger;
export const SheetClose = DialogPrimitive.Close;

export function SheetContent({
  className,
  side = 'right',
  children,
  ...props
}: React.ComponentPropsWithoutRef<typeof DialogPrimitive.Content> & {
  side?: 'left' | 'right';
}) {
  return (
    <DialogPrimitive.Portal>
      <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-[#0c0a08]/40 backdrop-blur-[6px] transition-opacity" />
      <DialogPrimitive.Content
        className={cn(
          'fixed inset-y-0 z-50 flex w-full max-w-md flex-col bg-white p-5 sm:p-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-[max(1.25rem,env(safe-area-inset-top))] overflow-y-auto focus-visible:outline-2 focus-visible:outline-[#0c0a08]',
          side === 'left'
            ? 'left-0 border-r border-[#e5e7eb] rounded-r-[16px]'
            : 'right-0 border-l border-[#e5e7eb] rounded-l-[16px]',
          className
        )}
        {...props}
      >
        <DialogPrimitive.Close
          className={cn(
            'absolute top-3 right-3 sm:right-4 sm:top-4 flex h-9 w-9 sm:h-8 sm:w-8 items-center justify-center rounded-[6px] border border-[#e5e7eb] bg-[#f4f2f0] text-[#0c0a08] transition-colors hover:bg-[#e5e7eb] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0c0a08] cursor-pointer'
          )}
        >
          <X className="h-4 w-4" strokeWidth={1.6} />
          <span className="sr-only">Close</span>
        </DialogPrimitive.Close>
        {children}
      </DialogPrimitive.Content>
    </DialogPrimitive.Portal>
  );
}

export function SheetHeader({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cn('mb-5 pr-10 space-y-1', className)} {...props} />;
}

export function SheetTitle({
  className,
  ...props
}: React.ComponentPropsWithoutRef<typeof DialogPrimitive.Title>) {
  return (
    <DialogPrimitive.Title
      className={cn('text-[20px] font-normal tracking-[-0.015em] text-[#0c0a08]', className)}
      {...props}
    />
  );
}

export function SheetDescription({
  className,
  ...props
}: React.ComponentPropsWithoutRef<typeof DialogPrimitive.Description>) {
  return (
    <DialogPrimitive.Description
      className={cn('text-[14px] font-normal leading-relaxed text-[#6d6c6b]', className)}
      {...props}
    />
  );
}
