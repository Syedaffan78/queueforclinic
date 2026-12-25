'use client';

import { KeyRound } from 'lucide-react';
import { AppShell } from '@/components/layout/AppShell';
import { ChangePasswordForm } from '@/components/ChangePasswordForm';
import { Card } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { usePermissions } from '@/lib/use-permissions';

export default function ChangePasswordPage() {
  const { data, isLoading } = usePermissions();

  return (
    <AppShell>
      <div className="mx-auto max-w-[440px] space-y-5 py-4">
        <div className="flex items-start gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[10px] border border-[#e5e7eb] bg-white text-[#0c0a08]">
            <KeyRound className="h-4 w-4" strokeWidth={1.6} />
          </span>
          <div className="min-w-0">
            <h1 className="text-[28px] font-normal leading-tight tracking-[-0.015em] text-[#0c0a08]">
              Change password
            </h1>
            <p className="mt-1 text-[13px] leading-relaxed text-[#6d6c6b]">
              We email a 6-digit verification code to{' '}
              {isLoading && !data ? (
                <Skeleton className="inline-block h-3.5 w-32 align-middle rounded-[4px]" />
              ) : (
                <span className="font-mono text-[#0c0a08]">{data?.user?.email ?? 'your login email'}</span>
              )}
              .
            </p>
          </div>
        </div>
        <Card surface="white" className="p-5">
          <ChangePasswordForm mode="logged-in" />
        </Card>
      </div>
    </AppShell>
  );
}
