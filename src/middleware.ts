import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { getToken } from 'next-auth/jwt';
import { buildContentSecurityPolicy, buildStaticPageContentSecurityPolicy } from '@/lib/csp';
import routePermissions from '@/lib/route-permissions.json';

function setNoStore(res: NextResponse) {
  res.headers.set('Cache-Control', 'no-store, no-cache, must-revalidate, private');
  res.headers.set('Pragma', 'no-cache');
  res.headers.set('Expires', '0');
  return res;
}

export async function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;
  const secureCookie =
    req.cookies.has('__Secure-authjs.session-token') ||
    req.nextUrl.protocol === 'https:' ||
    req.headers.get('x-forwarded-proto') === 'https';

  // Static login assets get a strict nonce-free 'self' CSP.
  if (pathname.startsWith('/login-assets/')) {
    const res = NextResponse.next();
    res.headers.set('Content-Security-Policy', buildStaticPageContentSecurityPolicy());
    return res;
  }

  // Sign-in is static HTML served at /, /login, and /login/:slug with no inline
  // script or style. If the user already holds a valid session, bounce them to
  // their workspace so Back navigation never strands them on /login.
  if (pathname === '/' || pathname === '/login' || pathname.startsWith('/login/')) {
    const staticCsp = buildStaticPageContentSecurityPolicy();
    const hasErrorParam = req.nextUrl.searchParams.has('error');
    if (!hasErrorParam) {
      const existingToken = await getToken({ req, secret: process.env.AUTH_SECRET, secureCookie });
      if (existingToken) {
        const dest = existingToken.role === 'SUPER_ADMIN' ? '/superadmin' : '/app/dashboard';
        const res = NextResponse.redirect(new URL(dest, req.url));
        res.headers.set('Content-Security-Policy', staticCsp);
        return setNoStore(res);
      }
    }
    const res = NextResponse.next();
    res.headers.set('Content-Security-Policy', staticCsp);
    return setNoStore(res);
  }

  const nonce = Buffer.from(crypto.randomUUID()).toString('base64');
  const csp = buildContentSecurityPolicy(nonce);
  const requestHeaders = new Headers(req.headers);
  requestHeaders.set('x-nonce', nonce);
  requestHeaders.set('Content-Security-Policy', csp);

  const next = (noStore = false) => {
    const res = NextResponse.next({ request: { headers: requestHeaders } });
    res.headers.set('Content-Security-Policy', csp);
    return noStore ? setNoStore(res) : res;
  };

  const redirectWithHeaders = (url: URL) => {
    const res = NextResponse.redirect(url);
    res.headers.set('Content-Security-Policy', csp);
    return setNoStore(res);
  };

  if (!pathname.startsWith('/app') && !pathname.startsWith('/superadmin')) return next();

  const token = await getToken({ req, secret: process.env.AUTH_SECRET, secureCookie });
  const role = token?.role as string | undefined;
  if (!token) {
    const loginUrl = new URL('/login', req.url);
    loginUrl.searchParams.set('callbackUrl', pathname + req.nextUrl.search);
    return redirectWithHeaders(loginUrl);
  }

  if (pathname.startsWith('/superadmin') && role !== 'SUPER_ADMIN') {
    return redirectWithHeaders(new URL('/app/dashboard', req.url));
  }
  if (pathname.startsWith('/app') && role === 'SUPER_ADMIN') {
    return redirectWithHeaders(new URL('/superadmin', req.url));
  }
  const routeRule = routePermissions.routes.find((r) => pathname === r.path || pathname.startsWith(`${r.path}/`));
  if (routeRule && (!role || !routeRule.roles.includes(role))) {
    return redirectWithHeaders(new URL('/app/dashboard', req.url));
  }

  return next(true);
}

export const config = { matcher: ['/((?!api|_next/static|_next/image|favicon.ico).*)'] };
