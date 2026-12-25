'use client';

import { useEffect, useRef, useState } from 'react';
import { Check, ChevronDown } from 'lucide-react';
import { cn } from '@/lib/utils';

export interface FilterSelectOption<T extends string = string> {
  value: T;
  label: string;
  disabled?: boolean;
}

export function FilterSelect<T extends string>({
  value,
  onChange,
  options,
  ariaLabel,
  align = 'right',
  className,
}: {
  value: T;
  onChange: (nextValue: T) => void;
  options: ReadonlyArray<FilterSelectOption<T>>;
  ariaLabel?: string;
  align?: 'left' | 'right';
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  const activeOption = options.find((o) => o.value === value) ?? options[0];

  return (
    <div ref={rootRef} className={cn('relative inline-flex', className)}>
      <button
        type="button"
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className={cn(
          'inline-flex h-10 min-w-[128px] items-center justify-between gap-2.5 rounded-[10px] border bg-white px-3 text-[13px] font-normal text-[#0c0a08] transition-colors cursor-pointer whitespace-nowrap',
          open ? 'border-[#0c0a08]' : 'border-[#e5e7eb] hover:border-[#0c0a08]/40'
        )}
      >
        <span>{activeOption?.label}</span>
        <ChevronDown
          aria-hidden="true"
          className={cn(
            'h-3.5 w-3.5 shrink-0 text-[#6d6c6b] transition-transform duration-200',
            open && 'rotate-180 text-[#0c0a08]'
          )}
          strokeWidth={1.6}
        />
      </button>

      {open && (
        <div
          role="listbox"
          aria-label={ariaLabel}
          className={cn(
            'absolute top-[calc(100%+6px)] z-50 min-w-[156px] rounded-[12px] border border-[#e5e7eb] bg-white p-1.5 shadow-[0_12px_32px_-12px_rgba(12,10,8,0.18)]',
            align === 'right' ? 'right-0' : 'left-0'
          )}
        >
          {options.map((opt) => {
            const selected = opt.value === value;
            return (
              <button
                key={opt.value}
                type="button"
                role="option"
                disabled={opt.disabled}
                aria-selected={selected}
                onClick={() => {
                  if (opt.disabled) return;
                  onChange(opt.value);
                  setOpen(false);
                }}
                className={cn(
                  'flex w-full items-center justify-between gap-3 rounded-[8px] px-2.5 py-2 text-left text-[13px] font-normal transition-colors',
                  opt.disabled
                    ? 'text-[#6d6c6b] opacity-50 cursor-not-allowed'
                    : selected
                      ? 'bg-[#e4f222] text-[#0c0a08] cursor-pointer'
                      : 'text-[#0c0a08] hover:bg-[#f4f2f0] cursor-pointer'
                )}
              >
                <span>{opt.label}</span>
                {selected && <Check className="h-3.5 w-3.5 shrink-0" strokeWidth={1.8} />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
