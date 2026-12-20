import { describe, expect, it } from 'vitest';
import { neonRealtimeConfig, queueLiveQuery } from './neon-realtime';

describe('neon realtime', () => {
  it('disabled without env, polling fallback', () => {
    expect(neonRealtimeConfig({} as unknown as NodeJS.ProcessEnv)).toBeNull();
  });
  it('derives db name without exposing secret in query', () => {
    const c = neonRealtimeConfig({ NEON_REALTIME_SECRET: 's', NEON_REALTIME_URL: 'wss://x', DATABASE_URL_DATABASE_URL: 'postgres://u:p@h/neondb' } as unknown as NodeJS.ProcessEnv);
    expect(c?.db).toBe('neondb');
    expect(JSON.stringify(queueLiveQuery('c1', 'd1', '2026-12-20', 'Morning'))).not.toContain('patient');
  });
});
