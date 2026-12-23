'use client';

import { useRef, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';

export interface PendingDoctorState {
  doctorId: string;
  value: string;
  seq: number;
}

/** Displayed status: the just-tapped value wins until the server confirms. */
export function displayedDoctorState(
  doctor: { id: string; doctorState: string },
  pending: PendingDoctorState | null
): string {
  return pending && pending.doctorId === doctor.id ? pending.value : doctor.doctorState;
}

/**
 * Optimistic doctor-status tap: highlight flips on the same frame as the
 * tap, the PATCH confirms behind it, and polling stays the truth — the
 * override clears only after a refetch, or rolls back on error. Rapid
 * taps are serialized so the server receives them in tap order and the
 * last tap wins.
 */
export function useDoctorState(shift: string, surface: 'desk' | 'doctor') {
  const qc = useQueryClient();
  const [pending, setPending] = useState<PendingDoctorState | null>(null);
  const seqRef = useRef(0);
  const chainRef = useRef<Promise<unknown>>(Promise.resolve());

  const mutation = useMutation({
    mutationFn: (vars: PendingDoctorState) => {
      const run = async () => {
        const res = await fetch('/api/queue', {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: 'DOCTOR_STATE',
            doctorId: vars.doctorId,
            doctorState: vars.value,
            console: surface,
          }),
        });
        if (!res.ok) {
          const body = await res.json().catch(() => null);
          throw new Error(typeof body?.error === 'string' ? body.error : 'Could not update doctor status');
        }
        return res.json();
      };
      const next = chainRef.current.then(run, run);
      chainRef.current = next.catch(() => undefined);
      return next;
    },
    onMutate: async (vars) => {
      // Snapshot the pre-tap value so a failed save can restore it even
      // if the recovery refetch also fails.
      const previous = qc
        .getQueryData<{ doctors: Array<{ id: string; doctorState: string }> }>(['queue', shift])
        ?.doctors.find((d) => d.id === vars.doctorId)?.doctorState;
      // Same-frame flip: local override first, cache second.
      setPending(vars);
      await qc.cancelQueries({ queryKey: ['queue', shift] });
      qc.setQueryData<{ doctors: Array<{ id: string; doctorState: string }> }>(
        ['queue', shift],
        (old) =>
          old
            ? {
                ...old,
                doctors: old.doctors.map((d) =>
                  d.id === vars.doctorId ? { ...d, doctorState: vars.value } : d
                ),
              }
            : old
      );
      return { previous };
    },
    onError: (err: Error, vars, context) => {
      if (vars.seq === seqRef.current) {
        setPending(null);
        // Restore the old value in cache directly — do not depend on the
        // refetch succeeding, or a dead network leaves the chip wrong.
        if (context?.previous !== undefined) {
          qc.setQueryData<{ doctors: Array<{ id: string; doctorState: string }> }>(
            ['queue', shift],
            (old) =>
              old
                ? {
                    ...old,
                    doctors: old.doctors.map((d) =>
                      d.id === vars.doctorId ? { ...d, doctorState: context.previous! } : d
                    ),
                  }
                : old
          );
        }
      }
      toast.error(err.message);
      void qc.invalidateQueries({ queryKey: ['queue'] });
    },
    onSuccess: async (_res, vars) => {
      // Polling truth resumes: clear the override only after the refetch
      // lands, so the chip never flickers back to the old status.
      await qc.invalidateQueries({ queryKey: ['queue'] });
      if (vars.seq === seqRef.current) setPending(null);
    },
  });

  const setDoctorState = (doctorId: string, value: string) => {
    seqRef.current += 1;
    mutation.mutate({ doctorId, value, seq: seqRef.current });
  };

  const stateFor = (doctor: { id: string; doctorState: string }) =>
    displayedDoctorState(doctor, pending);

  return { pending, setDoctorState, stateFor };
}
