import { NextResponse } from 'next/server';

const gone = () => NextResponse.json(
  { error: 'Patient self-booking is disabled. Tokens are issued by reception only.' },
  { status: 410 }
);

export async function GET() { return gone(); }
export async function POST() { return gone(); }
