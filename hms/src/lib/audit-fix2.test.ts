import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { pickPatientByName } from './domain';

const read = (p: string) => readFileSync(new URL(p, import.meta.url), 'utf8');

describe('audit fix2', () => {
  it('family members on one phone are separate patients', () => {
    const family = [{ name: 'Father' }, { name: 'Child' }];
    expect(pickPatientByName(family, ' child ')?.name).toBe('Child');
    expect(pickPatientByName(family, 'Mother')).toBeNull();
    expect(pickPatientByName(family, '')?.name).toBe('Father');
    const schema = read('../../prisma/schema.prisma');
    expect(schema).not.toContain('@@unique([clinicId, phone])');
    expect(read('./queue.ts')).not.toContain("name: patientName.trim().slice(0, 80) } : {}");
  });
  it('shift timings are doctor-only', () => {
    const s = read('../app/api/settings/route.ts');
    const shift = s.slice(s.indexOf("d.kind === 'SHIFT_TIMINGS'"), s.indexOf("d.kind === 'CLINIC'"));
    expect(shift).toContain('requireDoctor(user)');
    expect(shift).not.toContain("'OPD_QUEUE'");
  });
  it('cancelled invoice keeps record as VOID', () => {
    const r = read('../app/api/queue/route.ts');
    expect(r).toContain("data: { status: 'VOID' }");
    expect(r).not.toContain('total: 0');
    expect(read('../../prisma/schema.prisma')).toContain('VOID');
  });
});
