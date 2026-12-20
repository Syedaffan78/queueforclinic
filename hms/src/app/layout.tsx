import type { Metadata } from 'next';
import { headers } from 'next/headers';
import { Providers } from '@/components/providers';
import './globals.css';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'QueueForClinic · Multi-Tenant Hospital ERP',
  description: 'Minimal-clicks OPD Queue, EMR, e-Prescription & Billing SaaS',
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
