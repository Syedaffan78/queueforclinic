'use client';

import * as React from 'react';
import * as DialogPrimitive from '@radix-ui/react-dialog';
import { X } from 'lucide-react';
import { cn } from '@/lib/utils';

export const Dialog = DialogPrimitive.Root;
export const DialogTrigger = DialogPrimitive.Trigger;
export const DialogClose = DialogPrimitive.Close;

export function DialogContent({
  className,
  children,
  ...props
}: React.ComponentPropsWithoutRef<typeof DialogPrimitive.Content>) {
  return (
    <DialogPrimitive.Portal>
      <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-[#0c0a08]/40 backdrop-blur-[8px]" />
      <DialogPrimitive.Content
        className={cn(
          'fixed left-1/2 top-1/2 z-50 w-[92vw] max-w-lg -translate-x-1/2 -translate-y-1/2 rounded-[16px] border border-[#e5e7eb] bg-white p-6 focus-visible:outline-2 focus-visible:outline-[#0c0a08]',
          className
        )}
        {...props}
      >
        <DialogPrimitive.Close className="absolute right-3 top-3 flex h-10 w-10 sm:h-8 sm:w-8 sm:right-4 sm:top-4 items-center justify-center rounded-[6px] border border-[#e5e7eb] bg-[#f4f2f0] text-[#0c0a08] transition-colors hover:bg-[#e5e7eb] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0c0a08] cursor-pointer">
          <X className="h-4 w-4" strokeWidth={1.6} />
          <span className="sr-only">Close</span>
        </DialogPrimitive.Close>
        {children}
      </DialogPrimitive.Content>
    </DialogPrimitive.Portal>
  );
}

export function DialogHeader({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cn('mb-5 pr-10 space-y-1', className)} {...props} />;
}

export function DialogTitle({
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

export function DialogDescription({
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
