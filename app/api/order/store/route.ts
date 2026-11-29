// PUBLIC (no login) - see middleware.ts. Tiny endpoint the /order pages
// poll so the OPEN / CLOSED sign updates without a reload.

import { NextResponse } from 'next/server';
import { getStoreStatus } from '@/lib/storeStatus';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

export async function GET() {
  return NextResponse.json(await getStoreStatus(), { headers: { 'Cache-Control': 'no-store' } });
}
