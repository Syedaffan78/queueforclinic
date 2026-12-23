import { Prisma } from '@prisma/client';
import { NextResponse } from 'next/server';
import { AuthError } from '@/lib/guard';
import { QueueError } from '@/lib/queue';
import { reportError } from '@/lib/monitor';

export function apiError(err: unknown) {
  if (err instanceof AuthError || err instanceof QueueError) {
    return NextResponse.json({ error: err.message, ...(err instanceof QueueError && err.code ? { code: err.code } : {}) }, { status: err.status });
  }
  if (err instanceof Prisma.PrismaClientKnownRequestError) {
    if (err.code === 'P2002') {
      const rawTarget = err.meta?.target;
      const fields = Array.isArray(rawTarget)
        ? rawTarget.map((t) => String(t).toLowerCase())
        : typeof rawTarget === 'string'
        ? [rawTarget.toLowerCase()]
        : [];
      const has = (name: string) => fields.some((f) => f.includes(name));
      if (has('email')) {
        return NextResponse.json({ error: 'That email is already used by another login. Use a different email.' }, { status: 409 });
      }
      if (has('slug')) {
        return NextResponse.json({ error: 'That clinic URL slug is already taken. Choose another one.' }, { status: 409 });
      }
      if (has('mrn')) {
        return NextResponse.json({ error: 'A patient with that MRN already exists in this clinic.' }, { status: 409 });
      }
      if (has('invoiceno')) {
        return NextResponse.json({ error: 'That invoice number already exists. Please retry.' }, { status: 409 });
      }
      if (has('tokennumber')) {
        return NextResponse.json({ error: 'That token number was just assigned. Please retry.' }, { status: 409 });
      }
      return NextResponse.json({ error: 'A record with those unique details already exists.' }, { status: 409 });
    }
    if (err.code === 'P2025') {
      return NextResponse.json({ error: 'Requested record was not found.' }, { status: 404 });
    }
    if (err.code === 'P2003') {
      return NextResponse.json(
        { error: 'Operation blocked because related financial or queue records exist.' },
        { status: 409 }
      );
    }
  }
  reportError(err, 'api');
  return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
}
