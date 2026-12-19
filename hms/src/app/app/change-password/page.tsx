'use client';

import { AppShell } from '@/components/layout/AppShell';
import { ChangePasswordForm } from '@/components/ChangePasswordForm';
import { Card } from '@/components/ui/card';

export default function ChangePasswordPage() {
  return (
    <AppShell>
      <div className="mx-auto max-w-[440px] py-4">
        <h1 className="text-[28px] font-semibold tracking-[-0.02em]">Change password</h1>
        <p className="mt-1.5 mb-6 text-[14px] text-[var(--color-graphite)]">
          We email a 6-digit code to your login email. Enter it with your new password.
        </p>
        <Card surface="white" className="p-5">
          <ChangePasswordForm mode="logged-in" />
        </Card>
      </div>
    </AppShell>
  );
}
