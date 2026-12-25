import { describe, expect, it } from 'vitest';
import { formatGstInvoiceNo, indianFinancialYear } from './queue';

describe('GST Rule 46 invoice numbering', () => {
  it('computes Apr–Mar Indian financial year correctly', () => {
    expect(indianFinancialYear('2026-03-31')).toBe('2526');
    expect(indianFinancialYear('2026-04-01')).toBe('2627');
    expect(indianFinancialYear('2026-12-26')).toBe('2627');
    expect(indianFinancialYear('2027-02-15')).toBe('2627');
  });

  it('produces <= 16 char gap-free invoice numbers without MRN', () => {
    const no1 = formatGstInvoiceNo('Affan Clinic', '2627', 1);
    const no2 = formatGstInvoiceNo('Affan Clinic', '2627', 42);
    const noMax = formatGstInvoiceNo('X', '2627', 99999);
    expect(no1).toBe('AFF/2627/00001');
    expect(no2).toBe('AFF/2627/00042');
    expect(noMax).toBe('X/2627/99999');
    expect(no1.length).toBeLessThanOrEqual(16);
    expect(no2.length).toBeLessThanOrEqual(16);
    expect(noMax.length).toBeLessThanOrEqual(16);
  });
});
