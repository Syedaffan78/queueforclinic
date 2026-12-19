import { NextResponse } from 'next/server';
import { db } from '@/lib/db';
export const dynamic = 'force-dynamic';
export async function GET() {
  const t = Date.now();
  try { await db.$queryRaw`SELECT 1`; return NextResponse.json({ ok: true, ms: Date.now() - t }); }
  catch { return NextResponse.json({ ok: false }, { status: 503 }); }
}
