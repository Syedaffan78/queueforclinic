'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { Calendar as CalendarIcon, ChevronDown, ChevronLeft, ChevronRight, X } from 'lucide-react';
import { cn } from '@/lib/utils';

const WEEKDAYS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'] as const;
const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
] as const;
const MONTHS_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'] as const;

function toDateKey(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function parseDateKey(key: string): Date | null {
  const m = key.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return null;
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return Number.isNaN(d.getTime()) ? null : d;
}

function formatDisplayDate(key: string): string {
  const d = parseDateKey(key);
  if (!d) return '';
  return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
}

export function DatePicker({
  value,
  onChange,
  placeholder = 'Pick date',
  align = 'left',
  ariaLabel = 'Filter by date',
  className,
}: {
  value: string;
  onChange: (nextValue: string) => void;
  placeholder?: string;
  align?: 'left' | 'right';
  ariaLabel?: string;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  const initialDate = useMemo(() => parseDateKey(value) ?? new Date(), [value]);
  const [viewYear, setViewYear] = useState(initialDate.getFullYear());
  const [viewMonth, setViewMonth] = useState(initialDate.getMonth());

  const today = new Date();
  const currentYear = today.getFullYear();
  const currentMonth = today.getMonth();
  const todayKey = toDateKey(today);
  const yearOptions = useMemo(
    () => Array.from({ length: 8 }, (_, i) => currentYear - 5 + i),
    [currentYear]
  );
  const isAtCurrentMonth = viewYear > currentYear || (viewYear === currentYear && viewMonth >= currentMonth);

  useEffect(() => {
    if (!open) {
      setPickerOpen(false);
      return;
    }
    const d = parseDateKey(value) ?? new Date();
    setViewYear(d.getFullYear());
    setViewMonth(d.getMonth());
  }, [open, value]);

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

  const firstDayOfMonth = new Date(viewYear, viewMonth, 1).getDay();
  const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();

  const cells: Array<{ key: string; day: number | null }> = [];
  for (let i = 0; i < firstDayOfMonth; i++) cells.push({ key: `pad-${i}`, day: null });
  for (let d = 1; d <= daysInMonth; d++) cells.push({ key: `d-${d}`, day: d });

  const prevMonth = () => {
    if (viewMonth === 0) {
      setViewYear((y) => y - 1);
      setViewMonth(11);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const nextMonth = () => {
    if (isAtCurrentMonth) return;
    if (viewMonth === 11) {
      setViewYear((y) => y + 1);
      setViewMonth(0);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  return (
    <div ref={rootRef} className={cn('relative inline-flex items-center', className)}>
      <button
        type="button"
        aria-label={ariaLabel}
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className={cn(
          'inline-flex h-10 items-center gap-2 rounded-[10px] border bg-white px-3 text-[12px] font-normal transition-colors cursor-pointer whitespace-nowrap',
          open || value ? 'border-[#0c0a08] text-[#0c0a08]' : 'border-[#e5e7eb] text-[#6d6c6b] hover:border-[#0c0a08]/40 hover:text-[#0c0a08]'
        )}
      >
        <CalendarIcon className="h-3.5 w-3.5 shrink-0" strokeWidth={1.6} />
        <span className="font-mono tabular-nums">{value ? formatDisplayDate(value) : placeholder}</span>
        {value && (
          <span
            role="button"
            tabIndex={0}
            aria-label="Clear date"
            onClick={(e) => {
              e.stopPropagation();
              onChange('');
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                e.stopPropagation();
                onChange('');
              }
            }}
            className="ml-0.5 inline-flex h-4 w-4 items-center justify-center rounded-full bg-[#f4f2f0] text-[#0c0a08] hover:bg-[#e5e7eb]"
          >
            <X className="h-2.5 w-2.5" strokeWidth={2} />
          </span>
        )}
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Choose date"
          className={cn(
            'absolute top-[calc(100%+6px)] z-[60] w-[276px] max-w-[calc(100vw-2rem)] rounded-[14px] border border-[#e5e7eb] bg-white p-3.5 shadow-[0_12px_32px_-12px_rgba(12,10,8,0.2)]',
            align === 'right' ? 'right-0' : 'left-0'
          )}
        >
          {/* Header with accordion toggle for Month & Year */}
          <div className="mb-3 flex items-center justify-between gap-2">
            <button
              type="button"
              aria-label="Previous month"
              onClick={prevMonth}
              className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[6px] border border-[#e5e7eb] bg-[#f4f2f0] text-[#0c0a08] hover:bg-[#e5e7eb] cursor-pointer"
            >
              <ChevronLeft className="h-4 w-4" strokeWidth={1.6} />
            </button>

            <button
              type="button"
              aria-expanded={pickerOpen}
              onClick={() => setPickerOpen((v) => !v)}
              className={cn(
                'inline-flex h-8 flex-1 items-center justify-center gap-1 rounded-[6px] px-2 text-[13px] font-normal text-[#0c0a08] transition-colors cursor-pointer',
                pickerOpen ? 'bg-[#e4f222]' : 'hover:bg-[#f4f2f0]'
              )}
            >
              <span className="truncate">
                {MONTHS[viewMonth]} {viewYear}
              </span>
              <ChevronDown
                className={cn('h-3.5 w-3.5 shrink-0 transition-transform duration-200', pickerOpen && 'rotate-180')}
                strokeWidth={1.6}
              />
            </button>

            <button
              type="button"
              aria-label="Next month"
              disabled={isAtCurrentMonth}
              onClick={nextMonth}
              className={cn(
                'inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[6px] border border-[#e5e7eb] bg-[#f4f2f0] text-[#0c0a08]',
                isAtCurrentMonth ? 'opacity-35 cursor-not-allowed' : 'hover:bg-[#e5e7eb] cursor-pointer'
              )}
            >
              <ChevronRight className="h-4 w-4" strokeWidth={1.6} />
            </button>
          </div>

          {/* Inline Month & Year Accordion */}
          <div
            className={cn(
              'grid overflow-hidden transition-[grid-template-rows,opacity] duration-200 ease-out',
              pickerOpen ? 'mb-3 grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'
            )}
          >
            <div className="min-h-0">
              <div className="rounded-[10px] border border-[#e5e7eb] bg-[#f4f2f0] p-2.5 space-y-2.5">
                {/* Year row */}
                <div>
                  <p className="mb-1.5 font-mono text-[10px] uppercase tracking-[0.05em] text-[#6d6c6b]">Year</p>
                  <div className="grid grid-cols-4 gap-1">
                    {yearOptions.map((y) => {
                      const isFutureYear = y > currentYear;
                      return (
                        <button
                          key={y}
                          type="button"
                          disabled={isFutureYear}
                          onClick={() => {
                            if (isFutureYear) return;
                            setViewYear(y);
                            if (y === currentYear && viewMonth > currentMonth) {
                              setViewMonth(currentMonth);
                            }
                          }}
                          className={cn(
                            'h-7 rounded-[6px] font-mono text-[11px] tabular-nums transition-colors',
                            isFutureYear
                              ? 'bg-white/60 text-[#6d6c6b] opacity-40 cursor-not-allowed'
                              : y === viewYear
                                ? 'bg-[#0c0a08] text-white cursor-pointer'
                                : 'bg-white text-[#0c0a08] hover:bg-[#e4f222] cursor-pointer'
                          )}
                        >
                          {y}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Month grid */}
                <div>
                  <p className="mb-1.5 font-mono text-[10px] uppercase tracking-[0.05em] text-[#6d6c6b]">Month</p>
                  <div className="grid grid-cols-4 gap-1">
                    {MONTHS_SHORT.map((m, idx) => {
                      const isFutureMonth = viewYear > currentYear || (viewYear === currentYear && idx > currentMonth);
                      return (
                        <button
                          key={m}
                          type="button"
                          disabled={isFutureMonth}
                          onClick={() => {
                            if (isFutureMonth) return;
                            setViewMonth(idx);
                            setPickerOpen(false);
                          }}
                          className={cn(
                            'h-7 rounded-[6px] text-[11px] transition-colors',
                            isFutureMonth
                              ? 'bg-white/60 text-[#6d6c6b] opacity-40 cursor-not-allowed'
                              : idx === viewMonth
                                ? 'bg-[#e4f222] text-[#0c0a08] cursor-pointer'
                                : 'bg-white text-[#0c0a08] hover:bg-[#e5e7eb] cursor-pointer'
                          )}
                        >
                          {m}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Weekday labels */}
          <div className="mb-1 grid grid-cols-7 text-center">
            {WEEKDAYS.map((w) => (
              <span key={w} className="py-1 font-mono text-[10px] uppercase tracking-[0.04em] text-[#6d6c6b]">
                {w}
              </span>
            ))}
          </div>

          {/* Day grid */}
          <div className="grid grid-cols-7 gap-0.5">
            {cells.map((cell) => {
              if (!cell.day) return <span key={cell.key} />;
              const dateKey = `${viewYear}-${String(viewMonth + 1).padStart(2, '0')}-${String(cell.day).padStart(2, '0')}`;
              const isSelected = value === dateKey;
              const isToday = dateKey === todayKey;
              const isFutureDay = dateKey > todayKey;
              return (
                <button
                  key={cell.key}
                  type="button"
                  disabled={isFutureDay}
                  onClick={() => {
                    if (isFutureDay) return;
                    onChange(dateKey);
                    setOpen(false);
                  }}
                  className={cn(
                    'flex h-8 w-full items-center justify-center rounded-[6px] font-mono text-[12px] tabular-nums transition-colors',
                    isFutureDay
                      ? 'text-[#6d6c6b] opacity-35 cursor-not-allowed'
                      : isSelected
                        ? 'bg-[#e4f222] text-[#0c0a08] cursor-pointer'
                        : isToday
                          ? 'border border-[#0c0a08] text-[#0c0a08] hover:bg-[#f4f2f0] cursor-pointer'
                          : 'text-[#0c0a08] hover:bg-[#f4f2f0] cursor-pointer'
                  )}
                >
                  {cell.day}
                </button>
              );
            })}
          </div>

          {/* Quick actions */}
          <div className="mt-3 flex items-center justify-between gap-2 border-t border-[#e5e7eb] pt-2.5">
            <button
              type="button"
              onClick={() => {
                onChange(todayKey);
                setOpen(false);
              }}
              className="rounded-[6px] bg-[#f4f2f0] px-2.5 py-1 text-[11px] text-[#0c0a08] hover:bg-[#e4f222] cursor-pointer"
            >
              Today
            </button>
            <button
              type="button"
              onClick={() => {
                onChange('');
                setOpen(false);
              }}
              className="rounded-[6px] px-2.5 py-1 text-[11px] text-[#6d6c6b] hover:bg-[#f4f2f0] hover:text-[#0c0a08] cursor-pointer"
            >
              Clear
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
