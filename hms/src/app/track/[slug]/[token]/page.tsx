import { redirect } from 'next/navigation';

// Legacy/shared links: /track/<slug>/<token>?phone=... -> canonical /track/<slug>?token=<token>
export default async function TrackTokenRedirect({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string; token: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { slug, token } = await params;
  const sp = await searchParams;
  const q = new URLSearchParams();
  const n = Number(token);
  if (Number.isFinite(n) && n > 0) q.set('token', String(n));
  for (const k of ['dt', 'shift'] as const) {
    const v = sp[k];
    if (typeof v === 'string' && v) q.set(k, v);
  }
  redirect(`/track/${encodeURIComponent(slug)}${q.size ? `?${q.toString()}` : ''}`);
}
