/**
 * Typed fetch wrapper that throws on non-2xx HTTP responses instead of silently
 * caching error payloads as valid TanStack Query data.
 */
export async function fetchJson<T>(input: RequestInfo | URL, init?: RequestInit): Promise<T> {
  const res = await fetch(input, init);
  if (!res.ok) {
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
