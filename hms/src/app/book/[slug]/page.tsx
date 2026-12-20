import Link from 'next/link';
import { ClinicMascot } from '@/components/ui/clinic-mascot';

export default async function ReceptionOnlyPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  return (
    <main className="min-h-dvh bg-[#f7f7f5] px-5 py-10 text-[#111111]">
      <section className="mx-auto flex max-w-md flex-col items-center rounded-[28px] bg-white px-6 py-10 text-center shadow-sm">
        <ClinicMascot className="h-36 w-36" />
        <p className="mt-6 text-[13px] font-semibold uppercase tracking-[0.14em] text-[#047857]">QueueForClinic</p>
        <h1 className="mt-2 text-[30px] font-semibold leading-tight">Tokens are issued by reception only</h1>
        <p className="mt-3 text-[16px] leading-relaxed text-[#555555]">
          Please visit the reception desk. Reception will add your name and send your token on WhatsApp.
        </p>
        <Link href={`/track/${slug}`} className="mt-7 inline-flex h-12 items-center rounded-full bg-[#047857] px-6 font-semibold text-white">
          Track my token
        </Link>
      </section>
    </main>
  );
}
