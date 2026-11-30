// PUBLIC (no login) - see middleware.ts. Clears the customer's cookie.

import { NextResponse } from 'next/server';
import { clearCustomerCookie } from '@/lib/customers';

export const dynamic = 'force-dynamic';

export async function POST() {
  const res = NextResponse.json({ ok: true });
  clearCustomerCookie(res);
  return res;
}
