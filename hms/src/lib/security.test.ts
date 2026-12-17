import { describe, expect, it } from 'vitest';
import { checkRateLimit, getClientIp } from '@/lib/rate-limit';
import { signInvoicePublicAccess, verifyInvoicePublicAccess } from '@/lib/whatsapp';

describe('invoice public access signing', () => {
  it('verifies a freshly signed token and rejects tampering or wrong invoiceId', () => {
    const token = signInvoicePublicAccess('inv_123', 300);
    expect(verifyInvoicePublicAccess('inv_123', token)).toBe(true);
    expect(verifyInvoicePublicAccess('inv_999', token)).toBe(false);
    expect(verifyInvoicePublicAccess('inv_123', `${token}x`)).toBe(false);
    expect(verifyInvoicePublicAccess('inv_123', '')).toBe(false);
  });

  it('rejects expired tokens', () => {
    const pastExp = (Math.floor(Date.now() / 1000) - 10).toString(36);
    expect(verifyInvoicePublicAccess('inv_123', `${pastExp}.000000000000000000000000`)).toBe(false);
  });
});

describe('rate limiter & client IP extraction', () => {
  it('prefers trusted x-real-ip and rightmost x-forwarded-for hop', () => {
    const h1 = new Headers({ 'x-real-ip': '203.0.113.10', 'x-forwarded-for': '1.2.3.4, 203.0.113.10' });
    expect(getClientIp(h1)).toBe('203.0.113.10');

    const h2 = new Headers({ 'x-forwarded-for': '198.51.100.1, 203.0.113.99' });
    expect(getClientIp(h2)).toBe('203.0.113.99');
  });

  it('enforces sliding window limits', () => {
    const key = `test-rl-${Date.now()}`;
    expect(checkRateLimit(key, 2, 60_000).ok).toBe(true);
    expect(checkRateLimit(key, 2, 60_000).ok).toBe(true);
    const blocked = checkRateLimit(key, 2, 60_000);
    expect(blocked.ok).toBe(false);
    expect(blocked.retryAfterSec).toBeGreaterThanOrEqual(1);
  });
});
