import fs from 'node:fs';
import { describe, expect, it } from 'vitest';
describe('Q logo', () => {
  it('login header + patient small Q + favicon', () => {
    expect(fs.readFileSync('src/app/login/page.tsx', 'utf8')).toContain('<QLogo');
    expect(fs.readFileSync('src/app/(shell)/track/[slug]/page.tsx', 'utf8')).toContain('<QLogo className="h-6 w-6"');
    expect(fs.existsSync('src/app/icon.svg')).toBe(true);
    expect(fs.readFileSync('src/app/layout.tsx', 'utf8')).toContain("icon: '/icon.svg'");
  });
});
