// PUBLIC (no login) - see middleware.ts. The customer's own account for the
// /order profile card, from their signed jd_customer cookie.

import { NextRequest, NextResponse } from 'next/server';
import { CUSTOMER_COOKIE, accountView, clearCustomerCookie, customerIdFromToken, getCustomer } from '@/lib/customers';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

export async function GET(req: NextRequest) {
  const id = await customerIdFromToken(req.cookies.get(CUSTOMER_COOKIE)?.value);
  if (!id) return NextResponse.json({ account: null }, { headers: { 'Cache-Control': 'no-store' } });
  try {
    const c = await getCustomer(id);
    if (!c) {
      const res = NextResponse.json({ account: null });
      clearCustomerCookie(res);
      return res;
    }
    return NextResponse.json({ account: await accountView(c) }, { headers: { 'Cache-Control': 'no-store' } });
  } catch {
    return NextResponse.json({ account: null }, { headers: { 'Cache-Control': 'no-store' } });
  }
}
