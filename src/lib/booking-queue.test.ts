import { describe, expect, it, vi } from 'vitest';
import {
  createBookingOutbox,
  type BookingJobPayload,
  type BookingJobResult,
  type QueuedBookingJob,
} from './use-booking-queue';

function makePayload(name: string, phone: string): BookingJobPayload {
  return {
    doctorId: 'doc-1',
    patientName: name,
    patientPhone: phone,
    gender: '',
    age: null,
    bloodGroup: '',
    allergies: '',
    notes: '',
    shift: 'Morning',
    paymentMethod: 'CASH',
    paymentStatus: 'PAID',
    discount: 0,
  };
}

function makeResult(tokenNumber: number, payload: BookingJobPayload): BookingJobResult {
  return {
    token: {
      id: `tok-${tokenNumber}`,
      tokenNumber,
      status: 'WAITING',
      source: 'DESK',
      doctorId: payload.doctorId,
      patient: {
        id: `pat-${tokenNumber}`,
        mrn: `MRN-0000${tokenNumber}`,
        name: payload.patientName,
        phone: payload.patientPhone,
      },
    },
    invoice: null,
  };
}

describe('createBookingOutbox', () => {
  it('drains rapidly enqueued bookings strictly in FIFO order', async () => {
    const started: string[] = [];
    const completed: number[] = [];
    let latestJobs: QueuedBookingJob[] = [];
    let seq = 0;

    const onDrain = vi.fn();
    const outbox = createBookingOutbox({
      executor: async (payload) => {
        started.push(payload.patientName);
        await new Promise((r) => setTimeout(r, 10));
        return makeResult(++seq, payload);
      },
      onChange: (jobs) => {
        latestJobs = jobs;
      },
      onSuccess: (res) => {
        completed.push(res.token.tokenNumber);
      },
      onDrain,
    });

    outbox.enqueue(makePayload('Patient A', '9876543210'));
    outbox.enqueue(makePayload('Patient B', '9876543211'));
    outbox.enqueue(makePayload('Patient C', '9876543212'));

    await vi.waitFor(() => {
      expect(completed).toEqual([1, 2, 3]);
    });

    expect(started).toEqual(['Patient A', 'Patient B', 'Patient C']);
    expect(latestJobs).toHaveLength(0);
    expect(onDrain).toHaveBeenCalledTimes(1);
  });

  it('isolates failures per job, continues remaining jobs, and supports retry', async () => {
    let failSecond = true;
    let seq = 0;
    const succeeded: string[] = [];
    const failed: string[] = [];

    const outbox = createBookingOutbox({
      executor: async (payload) => {
        if (payload.patientName === 'Patient B' && failSecond) {
          throw new Error('Temporary network error');
        }
        return makeResult(++seq, payload);
      },
      onChange: () => {},
      onSuccess: (_res, job) => succeeded.push(job.payload.patientName),
      onError: (_err, job) => failed.push(job.payload.patientName),
    });

    outbox.enqueue(makePayload('Patient A', '9876543210'));
    const failedJobId = outbox.enqueue(makePayload('Patient B', '9876543211'));
    outbox.enqueue(makePayload('Patient C', '9876543212'));

    await vi.waitFor(() => {
      expect(succeeded).toEqual(['Patient A', 'Patient C']);
    });
    expect(failed).toEqual(['Patient B']);
    expect(outbox.getJobs()).toHaveLength(1);
    expect(outbox.getJobs()[0].status).toBe('failed');

    failSecond = false;
    outbox.retry(failedJobId);

    await vi.waitFor(() => {
      expect(succeeded).toEqual(['Patient A', 'Patient C', 'Patient B']);
    });
    expect(outbox.getJobs()).toHaveLength(0);
  });
});
