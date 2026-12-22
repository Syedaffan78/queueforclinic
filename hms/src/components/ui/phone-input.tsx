'use client';

import { useEffect, useRef, useState } from 'react';
import { AlertCircle, CheckCircle2, Phone, Plus } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { capPhoneInput, isValidPhone10 } from '@/lib/domain';
import { cn } from '@/lib/utils';

export interface LookedUpPatient {
  id: string;
  mrn?: string;
  name: string;
  phone: string;
  gender?: string;
  age?: number | null;
  bloodGroup?: string;
  allergies?: string;
  preferredLang: string;
  _count?: { queueTokens: number; invoices?: number };
}

export interface PatientFoundMeta {
  /** Reception tapped "+ New person" (or edited the name away from the picked member): clear health fields. */
  newPerson?: boolean;
  /** Name was typed by hand for the new person: keep it, only clear health fields. */
  keepName?: boolean;
  /** Phone changed / lookup failed: old name + health details must not carry to the new number. */
  cleared?: boolean;
  /** Multiple family members on this number and none picked yet: booking must wait for a pick. */
  needsPick?: boolean;
  /** Single match auto-filled by lookup (not an explicit tap): a typed name wins over it. */
  auto?: boolean;
}

interface PhoneInputProps {
  value: string;
  onChange: (digits: string) => void;
  onPatientFound?: (patient: LookedUpPatient | null, meta?: PatientFoundMeta) => void;
  enableLookup?: boolean;
  autoFocus?: boolean;
  placeholder?: string;
  /** Billing needs an existing patient id, so it hides "+ New person". */
  allowNewPerson?: boolean;
  /** Bump to drop the current pick (e.g. name edited to a different person). */
  resetSelectionKey?: number;
  /** Desk shows one form-level phone error on submit; hide the inline copy there. */
  showValidationMessage?: boolean;
}

export function PhoneInput({
  value,
  onChange,
  onPatientFound,
  enableLookup = true,
  autoFocus = false,
  placeholder = 'Mobile (starts 6-9)',
  allowNewPerson = true,
  resetSelectionKey = 0,
  showValidationMessage = true,
}: PhoneInputProps) {
  const [lookingUp, setLookingUp] = useState(false);
  const [matches, setMatches] = useState<LookedUpPatient[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [newPerson, setNewPerson] = useState(false);
  const [lookupDone, setLookupDone] = useState(false);

  const digits = capPhoneInput(value);
  const isTenDigits = digits.length === 10;
  const isComplete = isTenDigits && isValidPhone10(digits);
  const isInvalidTen = isTenDigits && !isComplete;

  useEffect(() => {
    if (!enableLookup || !isComplete) {
      setMatches([]);
      setSelectedId(null);
      setNewPerson(false);
      setLookupDone(false);
      onPatientFound?.(null, { cleared: true });
      return;
    }

    let cancelled = false;
    setLookingUp(true);
    fetch(`/api/patients/lookup?phone=${digits}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (cancelled) return;
        const list: LookedUpPatient[] = data?.found
          ? ((data.patients as LookedUpPatient[] | undefined) ?? (data.patient ? [data.patient] : []))
          : [];
        setMatches(list);
        setNewPerson(false);
        setLookupDone(true);
        if (list.length === 1) {
          // Single member: same auto-fill as before.
          setSelectedId(list[0].id);
          onPatientFound?.(list[0], { auto: true });
        } else {
          // Family on one number (or nobody): never auto-fill the first
          // member's health details. Reception picks, or taps New person.
          setSelectedId(null);
          onPatientFound?.(null, { cleared: true, needsPick: list.length > 1 });
        }
      })
      .catch(() => {
        if (!cancelled) {
          setMatches([]);
          setSelectedId(null);
          setNewPerson(false);
          setLookupDone(false);
          onPatientFound?.(null, { cleared: true });
        }
      })
      .finally(() => {
        if (!cancelled) setLookingUp(false);
      });

    return () => {
      cancelled = true;
    };
  }, [digits, isComplete, enableLookup]);

  const firstReset = useRef(true);
  useEffect(() => {
    if (firstReset.current) {
      firstReset.current = false;
      return;
    }
    setSelectedId(null);
    setNewPerson(true);
    onPatientFound?.(null, { newPerson: true, keepName: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [resetSelectionKey]);

  const pick = (p: LookedUpPatient) => {
    setSelectedId(p.id);
    setNewPerson(false);
    onPatientFound?.(p);
  };

  const pickNewPerson = () => {
    setSelectedId(null);
    setNewPerson(true);
    onPatientFound?.(null, { newPerson: true });
  };

  const needsPick = matches.length > 1 && !selectedId && !newPerson;
  const selected = matches.find((p) => p.id === selectedId) ?? null;
  const notFound = lookupDone && isComplete && matches.length === 0;

  return (
    <div className="space-y-2">
      <div className="relative">
        <Phone className="pointer-events-none absolute left-3.5 top-3.5 h-4 w-4 text-[#757575]" />
        <Input
          type="tel"
          inputMode="numeric"
          pattern="[0-9]{10}"
          maxLength={10}
          autoFocus={autoFocus}
          value={digits}
          onChange={(e) => onChange(capPhoneInput(e.target.value))}
          placeholder={placeholder}
          aria-label="10-digit mobile number"
          className={cn(
            'pl-10 pr-16 tabular-nums tracking-wider',
            digits.length > 0 && !isTenDigits && 'border-[#e89d01] focus:border-[#e89d01]',
            isInvalidTen && 'border-[var(--color-vermillion)] focus:border-[var(--color-vermillion)]',
            isComplete && 'border-emerald-600/60 focus:border-emerald-600'
          )}
          required
        />
        <span
          className={cn(
            'absolute right-3.5 top-3 text-[12px] font-medium tabular-nums',
            isComplete ? 'text-emerald-700' : isInvalidTen ? 'text-[var(--color-vermillion)]' : 'text-[var(--color-stone)]'
          )}
        >
          {digits.length}/10{' '}
          {isComplete && <CheckCircle2 className="inline h-3.5 w-3.5" />}
          {isInvalidTen && <AlertCircle className="inline h-3.5 w-3.5" />}
        </span>
      </div>

      {showValidationMessage && digits.length > 0 && !isTenDigits && (
        <p className="text-[12px] text-[var(--color-graphite)]">
          Enter all 10 digits ({10 - digits.length} remaining)
        </p>
      )}

      {showValidationMessage && isInvalidTen && (
        <p className="text-[12px] font-medium text-[var(--color-vermillion)]">
          Enter a valid Indian mobile number (10 digits starting 6, 7, 8 or 9).
        </p>
      )}

      {lookingUp && (
        <p className="text-[12px] text-[#0075de]">Checking patient…</p>
      )}

      {matches.length > 0 && (
        <div className="space-y-1.5">
          <p className="text-[12px] font-medium opacity-90">
            {needsPick ? 'Who is this for? Pick one:' : matches.length > 1 ? 'Family on this number:' : 'Patient on this number:'}
          </p>
          <div className="flex flex-wrap gap-1.5">
            {matches.map((p) => {
              const active = selectedId === p.id;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => pick(p)}
                  aria-pressed={active}
                  className={cn(
                    'inline-flex min-h-9 items-center gap-1.5 rounded-full border px-3 py-1.5 text-[13px] font-semibold',
                    active
                      ? 'border-[#005bab] bg-[#005bab] text-white'
                      : 'border-black/[0.14] bg-white text-[#111111]'
                  )}
                >
                  {p.name}
                  {p.age != null && <span className={active ? 'text-white/80' : 'text-[#757575]'}>· {p.age}</span>}
                  {p.mrn && <span className={cn('text-[11px] font-medium', active ? 'text-white/70' : 'text-[#757575]')}>{p.mrn}</span>}
                </button>
              );
            })}
            {allowNewPerson && (
              <button
                type="button"
                onClick={pickNewPerson}
                aria-pressed={newPerson}
                className={cn(
                  'inline-flex min-h-9 items-center gap-1 rounded-full border border-dashed px-3 py-1.5 text-[13px] font-semibold',
                  newPerson
                    ? 'border-[#005bab] bg-[#005bab] text-white'
                    : 'border-black/[0.25] bg-white text-[#0075de]'
                )}
              >
                <Plus className="h-3.5 w-3.5" /> New person
              </button>
            )}
          </div>
          {selected && !newPerson && (
            <p className="flex flex-wrap items-center gap-1.5 text-[12px] font-medium text-[#005bab]" role="status">
              {`Selected: ${selected.name}`}
              <span className="inline-flex items-center rounded-full bg-[#e6f3fe] px-2 py-0.5 text-[11px] font-semibold text-[#0075de]">Revisit</span>
            </p>
          )}
          {newPerson && (
            <p className="text-[12px] font-medium text-[#005bab]" role="status">
              New person selected — type their name.
            </p>
          )}
        </div>
      )}

      {notFound && (
        <p className="text-[12px] font-medium opacity-90" role="status">
          {allowNewPerson
            ? 'No patient on this number yet — new patient, type their name.'
            : 'No registered patient on this number.'}
        </p>
      )}
    </div>
  );
}
