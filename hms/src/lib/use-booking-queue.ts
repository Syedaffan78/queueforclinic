'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

export interface BookingJobPayload {
  doctorId: string;
  patientName: string;
  patientPhone: string;
  gender: string;
  age: number | null;
  bloodGroup: string;
  allergies: string;
  notes: string;
  shift: 'Morning' | 'Evening';
  paymentMethod: 'CASH' | 'UPI' | 'CARD' | null;
  paymentStatus: 'PAID' | 'UNPAID';
  paymentRef?: string;
  discount: number;
}

export interface BookingJobResult {
  token: {
    id: string;
    tokenNumber: number;
    status: 'WAITING' | 'SERVING' | 'DONE' | 'SKIPPED' | 'CANCELLED';
    source: string;
    doctorId: string;
    patient: { id: string; mrn: string; name: string; phone: string; age?: number | null; gender?: string };
  };
  invoice?: {
    // Basic plan: status/method only (no invoice id/number/total leak).
    id?: string;
    invoiceNo?: string;
    status: string;
    paymentMethod: string | null;
    total?: number;
  } | null;
  whatsapp?: {
    whatsappUrl?: string;
    reminderWhatsappUrl?: string;
    autoSent?: boolean;
  };
}

export type BookingJobStatus = 'queued' | 'processing' | 'failed';

export interface QueuedBookingJob {
  id: string;
  payload: BookingJobPayload;
  status: BookingJobStatus;
  error?: string;
  errorCode?: string;
  createdAt: number;
}

export interface BookingOutboxController {
  enqueue: (payload: BookingJobPayload) => string;
  retry: (jobId: string) => void;
  dismiss: (jobId: string) => void;
  getJobs: () => QueuedBookingJob[];
}

/**
 * Pure FIFO outbox controller (framework-agnostic for easy unit testing).
 * Drains queued walk-in bookings one-by-one so token numbers match entry order
 * without blocking the form UI, and isolates failures per item with retry.
 */
export function createBookingOutbox(opts: {
  executor: (payload: BookingJobPayload) => Promise<BookingJobResult>;
  onChange: (jobs: QueuedBookingJob[]) => void;
  onSuccess?: (result: BookingJobResult, job: QueuedBookingJob) => void;
  onError?: (error: Error, job: QueuedBookingJob) => void;
  onDrain?: () => void;
}): BookingOutboxController {
  let jobs: QueuedBookingJob[] = [];
  let running = false;
  let seq = 0;

  const notify = () => opts.onChange([...jobs]);

  const drain = async () => {
    if (running) return;
    running = true;
    let processedAny = false;

    try {
      while (true) {
        const next = jobs.find((j) => j.status === 'queued');
        if (!next) break;

        next.status = 'processing';
        next.error = undefined;
        notify();

        try {
          const result = await opts.executor(next.payload);
          processedAny = true;
          jobs = jobs.filter((j) => j.id !== next.id);
          notify();
          opts.onSuccess?.(result, next);
        } catch (err) {
          const error = err instanceof Error ? err : new Error('Could not issue token');
          next.status = 'failed';
          next.error = error.message;
          next.errorCode = (error as Error & { code?: string }).code;
          notify();
          opts.onError?.(error, next);
        }
      }
    } finally {
      running = false;
      if (processedAny) {
        opts.onDrain?.();
      }
    }
  };

  return {
    enqueue(payload) {
      const id = `job-${Date.now()}-${++seq}`;
      jobs = [
        ...jobs,
        {
          id,
          payload,
          status: 'queued',
          createdAt: Date.now(),
        },
      ];
      notify();
      void drain();
      return id;
    },
    retry(jobId) {
      const target = jobs.find((j) => j.id === jobId);
      if (!target || target.status !== 'failed') return;
      target.status = 'queued';
      target.error = undefined;
      notify();
      void drain();
    },
    dismiss(jobId) {
      jobs = jobs.filter((j) => j.id !== jobId);
      notify();
    },
    getJobs() {
      return [...jobs];
    },
  };
}

export function useBookingQueue(opts: {
  onSuccess?: (result: BookingJobResult, job: QueuedBookingJob) => void;
  onError?: (error: Error, job: QueuedBookingJob) => void;
  onDrain?: () => void;
}) {
  const [jobs, setJobs] = useState<QueuedBookingJob[]>([]);
  const callbacksRef = useRef(opts);
  useEffect(() => {
    callbacksRef.current = opts;
  }, [opts]);

  const controllerRef = useRef<BookingOutboxController | null>(null);
  if (!controllerRef.current) {
    controllerRef.current = createBookingOutbox({
      executor: async (payload) => {
        const res = await fetch('/api/queue', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });
        if (!res.ok) {
          const err = await res.json().catch(() => ({}));
          const e = new Error(typeof err?.error === 'string' ? err.error : 'Could not issue token') as Error & { code?: string };
          if (typeof err?.code === 'string') e.code = err.code;
          throw e;
        }
        return res.json();
      },
      onChange: (next) => setJobs(next),
      onSuccess: (result, job) => callbacksRef.current.onSuccess?.(result, job),
      onError: (err, job) => callbacksRef.current.onError?.(err, job),
      onDrain: () => callbacksRef.current.onDrain?.(),
    });
  }

  const enqueue = useCallback((payload: BookingJobPayload) => {
    return controllerRef.current!.enqueue(payload);
  }, []);

  const retry = useCallback((jobId: string) => {
    controllerRef.current!.retry(jobId);
  }, []);

  const dismiss = useCallback((jobId: string) => {
    controllerRef.current!.dismiss(jobId);
  }, []);

  const pendingCount = jobs.filter((j) => j.status === 'queued' || j.status === 'processing').length;
  const failedCount = jobs.filter((j) => j.status === 'failed').length;

  return {
    jobs,
    pendingCount,
    failedCount,
    enqueue,
    retry,
    dismiss,
  };
}
