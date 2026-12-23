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
          backgroundColor: '#f7f8f7',
          color: '#111111',
          fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
        }}
      >
        <div
          style={{
            maxWidth: '440px',
            width: '100%',
            backgroundColor: '#ffffff',
            border: '1px solid rgba(0,0,0,0.08)',
            borderRadius: '16px',
            padding: '32px',
            textAlign: 'center',
          }}
        >
          <div
            style={{
              display: 'inline-block',
              padding: '4px 12px',
              borderRadius: '999px',
              backgroundColor: '#e6f3fe',
              color: '#0066e8',
              fontSize: '12px',
              fontWeight: 600,
            }}
          >
            Error 500
          </div>
          <h1 style={{ margin: '14px 0 8px', fontSize: '22px', fontWeight: 700, letterSpacing: '-0.02em' }}>
            Application error
          </h1>
          <p style={{ margin: '0 0 20px', fontSize: '14px', lineHeight: 1.55, color: '#615d59' }}>
            A critical error interrupted QueueForClinic. Reload to recover your session safely.
          </p>
          {error.digest ? (
            <p style={{ margin: '0 0 20px', fontSize: '11px', color: '#757575' }}>
              Reference ID: <code>{error.digest}</code>
            </p>
          ) : null}
          <div style={{ display: 'flex', gap: '10px', justifyContent: 'center', flexWrap: 'wrap' }}>
            <button
              type="button"
              onClick={reset}
              style={{
                height: '44px',
                padding: '0 20px',
                borderRadius: '10px',
                border: 'none',
                backgroundColor: '#0066e8',
                color: '#ffffff',
                fontSize: '14px',
                fontWeight: 600,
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
                padding: '0 20px',
                borderRadius: '10px',
                border: '1px solid rgba(0,0,0,0.1)',
                backgroundColor: '#ffffff',
                color: '#111111',
                fontSize: '14px',
                fontWeight: 500,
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
