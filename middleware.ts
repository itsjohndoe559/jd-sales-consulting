import { NextRequest, NextResponse } from 'next/server';
import { verifySessionToken, SESSION_COOKIE_NAME } from './lib/session';

export async function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;

  // Always allow the login page itself and its API route, plus Next.js internals.
  // /api/reports/auto-generate is also exempted - it's called by an external
  // cron service with no session, and authenticates itself via a shared
  // secret instead (see that route's isAuthorized check).
  //
  // The customer ordering pages are public too: /order, /order/<token>,
  // and /api/order/... Matched exactly (=== or with a trailing slash) on
  // purpose - a bare startsWith('/order') would also unlock the private
  // /orders dashboard page and /api/orders admin routes.
  const isPublicOrderPath =
    pathname === '/order' ||
    pathname.startsWith('/order/') ||
    pathname === '/api/order' ||
    pathname.startsWith('/api/order/');

  if (
    isPublicOrderPath ||
    pathname.startsWith('/login') ||
    pathname.startsWith('/api/login') ||
    pathname.startsWith('/api/reports/auto-generate') ||
    pathname.startsWith('/_next') ||
    pathname.startsWith('/favicon')
  ) {
    return NextResponse.next();
  }

  const token = req.cookies.get(SESSION_COOKIE_NAME)?.value;
  const valid = await verifySessionToken(token);

  if (!valid) {
    const loginUrl = new URL('/login', req.url);
    return NextResponse.redirect(loginUrl);
  }

  return NextResponse.next();
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico).*)'],
};
