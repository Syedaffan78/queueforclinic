import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { getToken } from 'next-auth/jwt';
import { buildContentSecurityPolicy, buildStaticPageContentSecurityPolicy } from '@/lib/csp';
import routePermissions from '@/lib/route-permissions.json';
export async function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;
  // Sign-in is static HTML served at /, /login, and /login/:slug with no inline
  // script or style, so it gets a strict nonce-free 'self' CSP.
  if (
    pathname === '/' ||
    pathname === '/login' ||
    pathname.startsWith('/login/') ||
    pathname.startsWith('/login-assets/')
  ) {
    const res = NextResponse.next();
    res.headers.set('Content-Security-Policy', buildStaticPageContentSecurityPolicy());
    return res;
  }
  const nonce = Buffer.from(crypto.randomUUID()).toString('base64');
  const csp = buildContentSecurityPolicy(nonce);
  const requestHeaders = new Headers(req.headers);
  requestHeaders.set('x-nonce', nonce);
  requestHeaders.set('Content-Security-Policy', csp);
  const next = () => {
    const res = NextResponse.next({ request: { headers: requestHeaders } });
    res.headers.set('Content-Security-Policy', csp);
    return res;
  };
  if (!pathname.startsWith('/app') && !pathname.startsWith('/superadmin')) return next();
  const secureCookie = req.cookies.has('__Secure-authjs.session-token') || req.nextUrl.protocol === 'https:' || req.headers.get('x-forwarded-proto') === 'https';
  const token = await getToken({ req, secret: process.env.AUTH_SECRET, secureCookie });
  const role = token?.role as string | undefined;
  if (!token) {
    const loginUrl = new URL('/login', req.url);
    loginUrl.searchParams.set('callbackUrl', pathname + req.nextUrl.search);
    const res = NextResponse.redirect(loginUrl);
    res.headers.set('Content-Security-Policy', csp);
    return res;
  }
  if (pathname.startsWith('/superadmin') && role !== 'SUPER_ADMIN') return NextResponse.redirect(new URL('/app/dashboard', req.url));
  if (pathname.startsWith('/app') && role === 'SUPER_ADMIN') return NextResponse.redirect(new URL('/superadmin', req.url));
  const routeRule = routePermissions.routes.find((r) => pathname === r.path || pathname.startsWith(`${r.path}/`));
  if (routeRule && (!role || !routeRule.roles.includes(role))) {
    return NextResponse.redirect(new URL('/app/dashboard', req.url));
  }
  return next();
}
export const config = { matcher: ['/((?!api|_next/static|_next/image|favicon.ico).*)'] };
