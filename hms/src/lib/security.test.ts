import { describe, expect, it } from 'vitest';
import { dateKeyFor, isSafeLogoUrl } from '@/lib/domain';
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

describe('SSRF & logo URL safety', () => {
  it('allows public HTTPS URLs and safe raster data URIs', () => {
    expect(isSafeLogoUrl('https://cdn.example.com/logo.png')).toBe(true);
    expect(isSafeLogoUrl('data:image/png;base64,iVBORw0KGgo=')).toBe(true);
    expect(isSafeLogoUrl('/illustrations/doctors-empty.png', { allowRelative: true })).toBe(true);
    expect(isSafeLogoUrl('', { allowEmpty: true })).toBe(true);
  });

  it('blocks loopback, private IPs, metadata endpoints, credentials, and XSS schemes', () => {
    expect(isSafeLogoUrl('http://127.0.0.1:4001/health')).toBe(false);
    expect(isSafeLogoUrl('http://localhost:3000/api/queue')).toBe(false);
    expect(isSafeLogoUrl('http://169.254.169.254/latest/meta-data/')).toBe(false);
    expect(isSafeLogoUrl('http://10.0.0.1/internal.png')).toBe(false);
    expect(isSafeLogoUrl('http://192.168.1.5/logo.png')).toBe(false);
    expect(isSafeLogoUrl('http://[::1]/secret')).toBe(false);
    expect(isSafeLogoUrl('https://user:pass@cdn.example.com/logo.png')).toBe(false);
    expect(isSafeLogoUrl('javascript:alert(1)')).toBe(false);
    expect(isSafeLogoUrl('data:image/svg+xml;base64,PHN2Zz4=')).toBe(false);
    expect(isSafeLogoUrl('//evil.example.com/logo.png', { allowRelative: true })).toBe(false);
    expect(isSafeLogoUrl('/local.png', { allowRelative: false })).toBe(false);
  });

  it('buckets dates accurately in clinic timezone instead of UTC', () => {
    // 2026-12-17T20:00:00Z is 2026-12-18 01:30 AM in Asia/Kolkata
    const lateNightUtc = new Date('2026-12-17T20:00:00.000Z');
    expect(dateKeyFor(lateNightUtc, 'Asia/Kolkata')).toBe('2026-12-18');
    expect(dateKeyFor(lateNightUtc, 'UTC')).toBe('2026-12-17');
  });
});
