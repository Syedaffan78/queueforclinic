'use client';

import * as React from 'react';
import { ChevronDown } from 'lucide-react';
import { cn } from '@/lib/utils';

type AccordionContextValue = {
  openItems: string[];
  toggle: (value: string) => void;
};

const AccordionContext = React.createContext<AccordionContextValue | null>(null);
const AccordionItemContext = React.createContext<{ value: string; isOpen: boolean } | null>(null);

export interface AccordionProps extends React.HTMLAttributes<HTMLDivElement> {
  type?: 'single' | 'multiple';
  defaultValue?: string | string[];
}

/**
 * Magic UI–inspired smooth Accordion (CSS grid-rows 0fr → 1fr animation + opacity fade).
 * Flat Ramp 1px #e5e7eb hairline borders, single-weight 400 typography, full ARIA support.
 */
export function Accordion({
  type = 'single',
  defaultValue,
  className,
  children,
  ...props
}: AccordionProps) {
  const initial = React.useMemo(() => {
    if (!defaultValue) return [];
    return Array.isArray(defaultValue) ? defaultValue : [defaultValue];
  }, [defaultValue]);

  const [openItems, setOpenItems] = React.useState<string[]>(initial);

  const toggle = React.useCallback(
    (value: string) => {
      setOpenItems((prev) => {
        const exists = prev.includes(value);
        if (type === 'single') return exists ? [] : [value];
        return exists ? prev.filter((v) => v !== value) : [...prev, value];
      });
    },
    [type]
  );

  return (
    <AccordionContext.Provider value={{ openItems, toggle }}>
      <div
        className={cn(
          'divide-y divide-[#e5e7eb] rounded-[12px] border border-[#e5e7eb] bg-white overflow-hidden',
          className
        )}
        {...props}
      >
        {children}
      </div>
    </AccordionContext.Provider>
  );
}

export function AccordionItem({
  value,
  className,
  children,
  ...props
}: React.HTMLAttributes<HTMLDivElement> & { value: string }) {
  const ctx = React.useContext(AccordionContext);
  if (!ctx) throw new Error('AccordionItem must be used inside Accordion');
  const isOpen = ctx.openItems.includes(value);

  return (
    <AccordionItemContext.Provider value={{ value, isOpen }}>
      <div
        data-state={isOpen ? 'open' : 'closed'}
        className={cn('group/acc bg-white transition-colors', className)}
        {...props}
      >
        {children}
      </div>
    </AccordionItemContext.Provider>
  );
}

export function AccordionTrigger({
  className,
  children,
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement>) {
  const ctx = React.useContext(AccordionContext);
  const item = React.useContext(AccordionItemContext);
  if (!ctx || !item) throw new Error('AccordionTrigger must be used inside AccordionItem');

  return (
    <button
      type="button"
      aria-expanded={item.isOpen}
      onClick={() => ctx.toggle(item.value)}
      className={cn(
        'flex min-h-[48px] w-full items-center justify-between gap-3 px-4 py-3 text-left text-[14px] font-normal text-[#0c0a08] transition-colors hover:bg-[#f4f2f0] focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[#0c0a08] cursor-pointer',
        item.isOpen && 'bg-[#f4f2f0]/60',
        className
      )}
      {...props}
    >
      <span className="min-w-0 flex-1">{children}</span>
      <span
        aria-hidden="true"
        className={cn(
          'flex h-6 w-6 shrink-0 items-center justify-center rounded-[6px] border border-[#e5e7eb] bg-white text-[#6d6c6b] transition-[transform,color,background-color] duration-200 ease-out',
          item.isOpen && 'rotate-180 border-[#0c0a08]/20 bg-[#e4f222] text-[#0c0a08]'
        )}
      >
        <ChevronDown className="h-3.5 w-3.5" strokeWidth={1.75} />
      </span>
    </button>
  );
}

export function AccordionContent({
  className,
  children,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  const item = React.useContext(AccordionItemContext);
  if (!item) throw new Error('AccordionContent must be used inside AccordionItem');

  return (
    <div
      role="region"
      aria-hidden={!item.isOpen}
      className={cn(
        'grid transition-[grid-template-rows,opacity] duration-250 ease-out motion-reduce:transition-none',
        item.isOpen ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'
      )}
    >
      <div className="overflow-hidden">
        <div
          className={cn('border-t border-[#e5e7eb] bg-[#f4f2f0]/40 px-4 py-4', className)}
          {...props}
        >
          {children}
        </div>
      </div>
    </div>
  );
}
