import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { getToken } from 'next-auth/jwt';
import { buildContentSecurityPolicy, buildStaticPageContentSecurityPolicy } from '@/lib/csp';
import routePermissions from '@/lib/route-permissions.json';

const ROLE_ROUTES: Record<string, string[]> = routePermissions;

function isRouteAllowedForRole(role: string | undefined, pathname: string): boolean {
  if (!role) return false;
  const allowed = ROLE_ROUTES[role];
  if (!allowed) return false;
  return allowed.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`));
}

export async function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;
  // Landing pages are rewritten from the static landing deployment; its
  // same-origin bundle has no nonce, so the app CSP would block it.
  const landingPaths = ['/', '/features', '/features.html', '/how', '/how.html', '/plans', '/plans.html', '/pricing', '/contact', '/contact.html', '/robots.txt', '/sitemap.xml'];
  if (landingPaths.includes(pathname) || pathname.startsWith('/assets/') || pathname.startsWith('/img/')) return NextResponse.next();
  // Sign-in is static HTML with no inline script or style, so it gets a nonce-free
  // policy; the app's nonce policy would block its external script and stylesheet.
  if (pathname === '/login' || pathname.startsWith('/login/') || pathname.startsWith('/login-assets/')) {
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
    loginUrl.searchParams.set('callbackUrl', pathname);
    const res = NextResponse.redirect(loginUrl);
    res.headers.set('Content-Security-Policy', csp);
    return res;
  }
  if (pathname.startsWith('/superadmin') && role !== 'SUPER_ADMIN') {
    const res = NextResponse.redirect(new URL('/app/dashboard', req.url));
    res.headers.set('Content-Security-Policy', csp);
    return res;
  }
  if (pathname.startsWith('/app') && role === 'SUPER_ADMIN') {
    const res = NextResponse.redirect(new URL('/superadmin', req.url));
    res.headers.set('Content-Security-Policy', csp);
    return res;
  }
  if (pathname.startsWith('/app/') && !isRouteAllowedForRole(role, pathname)) {
    const fallback = role === 'RECEPTIONIST' ? '/app/desk' : '/app/dashboard';
    const res = NextResponse.redirect(new URL(fallback, req.url));
    res.headers.set('Content-Security-Policy', csp);
    return res;
  }
  return next();
}
export const config = { matcher: ['/((?!api|_next/static|_next/image|favicon.ico).*)'] };
