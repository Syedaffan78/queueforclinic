import type { Metadata } from 'next';
import { headers } from 'next/headers';
import { Providers } from '@/components/providers';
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
      <body className="min-h-screen bg-[#ffffff] text-[#1d1d1f]">
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
