import type { Metadata } from 'next';
import { headers } from 'next/headers';
import './globals.css';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'QueueForClinic · OPD Queue',
  description: 'Live OPD queue tokens for clinics. No app for patients.',
  icons: { icon: '/icon.svg', apple: '/icon.svg' },
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  await headers();
  return (
    <html lang="en">
      <body className="min-h-dvh bg-[#f4f2f0] font-sans text-[#0c0a08] antialiased">{children}</body>
    </html>
  );
}
