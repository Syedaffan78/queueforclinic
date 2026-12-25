/**
 * Login URL for an expired session: return to the app page (with its query
 * string) after sign-in. Anything outside /app and /superadmin falls back
 * to the dashboard, so a stray path can never become an open redirect.
 */
export function loginUrlFor401(pathname: string, search = ''): string {
  const target =
    pathname === '/app' ||
    pathname.startsWith('/app/') ||
    pathname === '/superadmin' ||
    pathname.startsWith('/superadmin/')
      ? pathname + search
      : '/app/dashboard';
  return `/login?callbackUrl=${encodeURIComponent(target)}`;
}

/** On 401, send the browser to login with a return path. Returns true if it did. */
export function redirectToLoginOn401(status: number): boolean {
  if (status !== 401 || typeof window === 'undefined') return false;
  if (window.location.pathname.startsWith('/login')) return false;
  window.location.replace(loginUrlFor401(window.location.pathname, window.location.search));
  return true;
}

/**
 * Typed fetch wrapper that throws on non-2xx HTTP responses instead of silently
 * caching error payloads as valid TanStack Query data.
 */
export async function fetchJson<T>(input: RequestInfo | URL, init?: RequestInit): Promise<T> {
  const res = await fetch(input, init);
  if (!res.ok) {
    redirectToLoginOn401(res.status);
    let message = `Request failed (${res.status})`;
    try {
      const body = (await res.json()) as { error?: string | { formErrors?: string[] } };
      if (typeof body?.error === 'string' && body.error.trim()) {
        message = body.error;
      }
    } catch {
      // ignore JSON parse failure on non-JSON error responses
    }
    throw new Error(message);
  }
  return (await res.json()) as T;
}
