'use client';

import { useEffect } from 'react';

export default function GlobalErrorPage({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error('[global-error-boundary]', error);
  }, [error]);

  return (
    <html lang="en">
      <body
        style={{
          margin: 0,
          minHeight: '100dvh',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: '24px',
          backgroundColor: '#f4f2f0',
          color: '#0c0a08',
          fontFamily: 'Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
        }}
      >
        <div
          style={{
            maxWidth: '440px',
            width: '100%',
            backgroundColor: '#ffffff',
            border: '1px solid #e5e7eb',
            borderRadius: '16px',
            padding: '32px',
            textAlign: 'center',
          }}
        >
          <div
            style={{
              display: 'inline-block',
              padding: '4px 10px',
              borderRadius: '6px',
              backgroundColor: '#e4f222',
              color: '#0c0a08',
              fontSize: '11px',
              fontWeight: 400,
              letterSpacing: '0.02em',
            }}
          >
            Error 500
          </div>
          <h1
            style={{
              margin: '14px 0 8px',
              fontSize: '24px',
              fontWeight: 400,
              letterSpacing: '-0.015em',
              color: '#0c0a08',
            }}
          >
            Application error
          </h1>
          <p style={{ margin: '0 0 20px', fontSize: '14px', lineHeight: 1.5, color: '#6d6c6b' }}>
            A critical error interrupted QueueForClinic. Reload to recover your session safely.
          </p>
          {error.digest ? (
            <p style={{ margin: '0 0 20px', fontSize: '12px', color: '#6d6c6b' }}>
              Reference ID: <code>{error.digest}</code>
            </p>
          ) : null}
          <div style={{ display: 'flex', gap: '10px', justifyContent: 'center', flexWrap: 'wrap' }}>
            <button
              type="button"
              onClick={reset}
              style={{
                height: '44px',
                padding: '0 22px',
                borderRadius: '6px',
                border: 'none',
                backgroundColor: '#e4f222',
                color: '#0c0a08',
                fontSize: '14px',
                fontWeight: 400,
                cursor: 'pointer',
              }}
            >
              Try Again
            </button>
            <a
              href="/"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                height: '44px',
                padding: '0 22px',
                borderRadius: '6px',
                border: '1px solid #0c0a08',
                backgroundColor: 'transparent',
                color: '#0c0a08',
                fontSize: '14px',
                fontWeight: 400,
                textDecoration: 'none',
              }}
            >
              Go Home
            </a>
          </div>
        </div>
      </body>
    </html>
  );
}
