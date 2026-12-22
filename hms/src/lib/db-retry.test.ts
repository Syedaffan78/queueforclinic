import { describe, expect, it, vi } from 'vitest';
import { isTransientDbError, withDbRetry } from './db-retry';

const noSleep = async () => {};

describe('db cold-start retry', () => {
  it('retries transient wake-up failure then succeeds', async () => {
    const fn = vi.fn()
      .mockRejectedValueOnce(new Error("Can't reach database server"))
      .mockResolvedValueOnce('ok');
    await expect(withDbRetry(fn, 3, [0, 0], noSleep)).resolves.toBe('ok');
    expect(fn).toHaveBeenCalledTimes(2);
  });
  it('does not retry real query errors', async () => {
    const fn = vi.fn().mockRejectedValue(new Error('Unique constraint failed'));
    await expect(withDbRetry(fn, 3, [0, 0], noSleep)).rejects.toThrow('Unique');
    expect(fn).toHaveBeenCalledTimes(1);
  });
  it('gives up after attempts on persistent outage', async () => {
    const fn = vi.fn().mockRejectedValue(Object.assign(new Error('timeout'), { code: 'P1002' }));
    await expect(withDbRetry(fn, 3, [0, 0], noSleep)).rejects.toThrow('timeout');
    expect(fn).toHaveBeenCalledTimes(3);
  });
  it('classifies prisma connection codes transient', () => {
    expect(isTransientDbError(Object.assign(new Error('x'), { code: 'P1001' }))).toBe(true);
    expect(isTransientDbError(new Error('Record not found'))).toBe(false);
  });
});
