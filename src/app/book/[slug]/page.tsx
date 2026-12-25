import Link from 'next/link';
import { ClinicMascot } from '@/components/ui/clinic-mascot';

export default async function ReceptionOnlyPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  return (
    <main className="flex min-h-dvh items-center justify-center bg-[#f4f2f0] px-5 py-10 text-[#0c0a08]">
      <section className="mx-auto flex w-full max-w-md flex-col items-center rounded-[16px] border border-[#e5e7eb] bg-white px-6 py-10 text-center">
        <ClinicMascot className="h-32 w-32" />
        <p className="mt-5 text-[11px] font-normal uppercase tracking-[0.05em] text-[#6d6c6b]">QueueForClinic</p>
        <h1 className="mt-2 text-[28px] font-normal leading-[1.14] tracking-[-0.015em] text-[#0c0a08]">
          Tokens are issued by reception only
        </h1>
        <p className="mt-3 text-[15px] font-normal leading-relaxed text-[#6d6c6b]">
          Please visit the reception desk. Reception will add your name and send your token on WhatsApp.
        </p>
        <Link
          href={`/track/${slug}`}
          className="mt-7 inline-flex min-h-[44px] items-center justify-center rounded-[6px] bg-[#e4f222] px-6 text-[14px] font-normal text-[#0c0a08] transition-colors hover:bg-[#d8e61e] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0c0a08]"
        >
          Track my token
        </Link>
      </section>
    </main>
  );
}
