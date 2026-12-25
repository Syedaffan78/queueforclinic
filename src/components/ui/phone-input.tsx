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
  onLookupResult?: (result: { found: boolean; count: number; needsPick: boolean }) => void;
  inputRef?: React.Ref<HTMLInputElement>;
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
  onLookupResult,
  inputRef,
  enableLookup = true,
  autoFocus = false,
  placeholder = 'Mobile number',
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
  const isInvalidStart = digits.length > 0 && !/^[6-9]/.test(digits);
  const isComplete = isTenDigits && isValidPhone10(digits);
  const isInvalidTen = isTenDigits && !isComplete;

  const onPatientFoundRef = useRef(onPatientFound);
  onPatientFoundRef.current = onPatientFound;
  const onLookupResultRef = useRef(onLookupResult);
  onLookupResultRef.current = onLookupResult;

  useEffect(() => {
    if (!enableLookup || !isComplete) {
      setLookingUp(false);
      setMatches([]);
      setSelectedId(null);
      setNewPerson(false);
      setLookupDone(false);
      onPatientFoundRef.current?.(null, { cleared: true });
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
          setSelectedId(list[0].id);
          onPatientFoundRef.current?.(list[0], { auto: true });
        } else {
          setSelectedId(null);
          onPatientFoundRef.current?.(null, { cleared: true, needsPick: list.length > 1 });
        }
        onLookupResultRef.current?.({
          found: list.length > 0,
          count: list.length,
          needsPick: list.length > 1,
        });
      })
      .catch(() => {
        if (!cancelled) {
          setMatches([]);
          setSelectedId(null);
          setNewPerson(false);
          setLookupDone(false);
          onPatientFoundRef.current?.(null, { cleared: true });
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
        <Phone className="pointer-events-none absolute left-3.5 top-3.5 h-4 w-4 text-[#6b7280]" strokeWidth={1.6} />
        <Input
          ref={inputRef}
          type="tel"
          inputMode="numeric"
          pattern="[6-9][0-9]{9}"
          maxLength={10}
          autoFocus={autoFocus}
          value={digits}
          onChange={(e) => onChange(capPhoneInput(e.target.value))}
          placeholder={placeholder}
          aria-label="10-digit mobile number"
          aria-invalid={isInvalidStart || isInvalidTen || undefined}
          className={cn(
            'pl-10 pr-16 font-mono tabular-nums tracking-wider',
            digits.length > 0 && !isTenDigits && !isInvalidStart && 'border-[#ffa64d] focus:border-[#ffa64d]',
            (isInvalidStart || isInvalidTen) && 'border-[#f26052] focus:border-[#f26052]',
            isComplete && 'border-[#16ca2e]/70 focus:border-[#16ca2e]'
          )}
          required
        />
        <span
          className={cn(
            'pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 font-mono text-[11px] font-medium tabular-nums',
            isComplete ? 'text-[#127a21]' : isInvalidStart || isInvalidTen ? 'text-[#c93426]' : 'text-[#6b7280]'
          )}
        >
          {digits.length}/10{' '}
          {isComplete && <CheckCircle2 className="inline h-3.5 w-3.5" strokeWidth={1.75} />}
          {(isInvalidStart || isInvalidTen) && <AlertCircle className="inline h-3.5 w-3.5" strokeWidth={1.75} />}
        </span>
      </div>

      {digits.length > 0 && !isTenDigits && (
        <p className={cn('text-[12px]', isInvalidStart ? 'font-medium text-[#c93426]' : 'text-[#6b7280]')}>
          {isInvalidStart
            ? 'Indian mobile numbers must start with 6, 7, 8 or 9.'
            : `Enter all 10 digits (${10 - digits.length} remaining)`}
        </p>
      )}

      {showValidationMessage && isInvalidTen && (
        <p role="alert" className="text-[12px] font-medium text-[#c93426]">
          Enter a valid Indian mobile number (10 digits starting 6, 7, 8 or 9).
        </p>
      )}

      {lookingUp && (
        <p className="text-[12px] text-[#0c0a08]">Checking patient…</p>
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
                    'inline-flex min-h-9 items-center gap-1.5 rounded-[6px] border px-3 py-1.5 text-[13px] font-normal transition-colors cursor-pointer',
                    active
                      ? 'border-[#0c0a08] bg-[#e4f222] text-[#0c0a08]'
                      : 'border-[#e5e7eb] bg-white text-[#0c0a08] hover:bg-[#f4f2f0]'
                  )}
                >
                  {p.name}
                  {p.age != null && <span className={active ? 'text-white/80' : 'text-[#6b7280]'}>· {p.age}</span>}
                  {p.mrn && <span className={cn('font-mono text-[11px] font-medium', active ? 'text-white/75' : 'text-[#6b7280]')}>{p.mrn}</span>}
                </button>
              );
            })}
            {allowNewPerson && (
              <button
                type="button"
                onClick={pickNewPerson}
                aria-pressed={newPerson}
                className={cn(
                  'inline-flex min-h-9 items-center gap-1 rounded-[6px] border border-dashed px-3 py-1.5 text-[13px] font-normal transition-colors cursor-pointer',
                  newPerson
                    ? 'border-[#0c0a08] bg-[#e4f222] text-[#0c0a08]'
                    : 'border-[#d3d3d3] bg-white text-[#0c0a08] hover:bg-[#f4f2f0]'
                )}
              >
                <Plus className="h-3.5 w-3.5" strokeWidth={1.75} /> New person
              </button>
            )}
          </div>
          {selected && !newPerson && (
            <p className="flex flex-wrap items-center gap-1.5 text-[12px] font-normal text-[#0c0a08]" role="status">
              {`Selected: ${selected.name}`}
              <span className="inline-flex items-center rounded-[6px] bg-[#e4f222] px-2 py-0.5 text-[11px] font-normal text-[#0c0a08]">Revisit</span>
            </p>
          )}
          {newPerson && (
            <p className="text-[12px] font-normal text-[#0c0a08]" role="status">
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
