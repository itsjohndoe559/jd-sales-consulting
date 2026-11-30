// PUBLIC (no login) - see middleware.ts. Log in with a phone / Instagram /
// Snapchat that has ordered before. No passwords (by design) - so the
// account view never includes an address.

import { NextRequest, NextResponse } from 'next/server';
import { CONTACT_TYPES, normalizeAccountContact, type ContactType } from '@/lib/orders';
import { accountView, findCustomer, setCustomerCookie } from '@/lib/customers';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

export async function POST(req: NextRequest) {
  const body = (await req.json().catch(() => ({}))) as { contactType?: string; contact?: string };
  const type = body.contactType as ContactType;
  if (!CONTACT_TYPES.includes(type)) return NextResponse.json({ error: 'Choose Phone, Instagram Or Snapchat.' }, { status: 400 });
  const contact = normalizeAccountContact(type, typeof body.contact === 'string' ? body.contact : '');
  if (!contact) {
    return NextResponse.json(
      { error: type === 'phone' ? 'Enter A 10-Digit Phone Number.' : 'Enter Your Username.' },
      { status: 400 }
    );
  }
  try {
    const c = await findCustomer(type, contact);
    if (!c) return NextResponse.json({ error: 'NO ACCOUNT FOUND', notFound: true }, { status: 404 });
    const res = NextResponse.json({ account: await accountView(c) });
    await setCustomerCookie(res, c.id);
    return res;
  } catch {
    return NextResponse.json({ error: 'Log In Is Unavailable Right Now.' }, { status: 500 });
  }
}
