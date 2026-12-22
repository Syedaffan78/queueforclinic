'use client';
import { useEffect, useMemo, useState } from 'react';
import { currentShiftForClinic, todayKey, type ShiftTimingsMap } from '@/lib/domain';

export function useAutoShift(timings?: Partial<ShiftTimingsMap> | null, timezone = 'Asia/Kolkata') {
  const [now, setNow] = useState(() => new Date());
  const [override, setOverride] = useState<{ shift: 'Morning'|'Evening'; dateKey: string; auto: 'Morning'|'Evening' } | null>(null);
  useEffect(() => { const id = setInterval(() => setNow(new Date()), 30_000); return () => clearInterval(id); }, []);
  const autoShift = useMemo(() => currentShiftForClinic(timings, now, timezone), [timings, now, timezone]);
  const dateKey = todayKey(timezone);
  const shift = override && override.dateKey === dateKey && override.auto === autoShift ? override.shift : autoShift;
  const setShift = (next: 'Morning'|'Evening') => setOverride(next === autoShift ? null : { shift: next, dateKey, auto: autoShift });
  return { shift, setShift, autoShift };
}
