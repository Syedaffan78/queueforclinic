'use client';

import { Command } from 'cmdk';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  BarChart3,
  Building2,
  CreditCard,
  LayoutGrid,
  Search,
  Settings,
  Sparkles,
  Stethoscope,
  Users,
} from 'lucide-react';
import { AnimatedIcon } from '@/components/ui/animated-icon';
import { usePermissions } from '@/lib/use-permissions';

interface PaletteItem {
  label: string;
  href: string;
  moduleKey?: string;
}

const ITEMS: Array<PaletteItem & { icon: typeof Activity }> = [
  { label: 'Workspace Dashboard', href: '/app/dashboard', icon: LayoutGrid },
  { label: 'OPD Queue Desk', href: '/app/desk', moduleKey: 'OPD_QUEUE', icon: Activity },
  { label: 'Doctor OPD Queue', href: '/app/doctor', moduleKey: 'OPD_QUEUE', icon: Stethoscope },
  { label: 'Patients', href: '/app/patients', moduleKey: 'PATIENT_MASTER', icon: Users },
  { label: 'Billing & Invoices', href: '/app/billing', moduleKey: 'OPD_BILLING', icon: CreditCard },
  { label: 'Analytics', href: '/app/analytics', moduleKey: 'OPD_QUEUE', icon: BarChart3 },
  { label: 'Your Plan', href: '/app/plan', icon: Sparkles },
  { label: 'Settings', href: '/app/settings', moduleKey: 'SETTINGS', icon: Settings },
];

const SUPERADMIN_ITEMS: Array<PaletteItem & { icon: typeof Activity }> = [
  { label: 'Hospitals', href: '/superadmin', icon: Building2 },
  { label: 'Action Required', href: '/superadmin/action-required', icon: AlertTriangle },
];

export function CommandPalette() {
  const [open, setOpen] = useState(false);
  const router = useRouter();
  const { isSuperAdmin, canAccessPage } = usePermissions();

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setOpen((v) => !v);
      } else if (e.key === 'Escape') {
        setOpen(false);
      }
    };
    const onOpen = () => setOpen(true);
    window.addEventListener('keydown', onKey);
    window.addEventListener('open-command-palette', onOpen);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('open-command-palette', onOpen);
    };
  }, []);

  if (!open) return null;

  const visible = isSuperAdmin
    ? SUPERADMIN_ITEMS
    : ITEMS.filter((i) => canAccessPage(i.href));

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-[#0c0a08]/40 px-4 pt-24 backdrop-blur-[8px]"
      onClick={() => setOpen(false)}
    >
      <div
        className="w-full max-w-lg overflow-hidden rounded-[16px] border border-[#e5e7eb] bg-white p-3"
        onClick={(e) => e.stopPropagation()}
      >
        <Command label="Quick Jump">
          <div className="flex items-center gap-2.5 border-b border-[#e5e7eb] px-2.5 pb-2.5">
            <AnimatedIcon icon={Search} className="h-4 w-4 text-[#6d6c6b]" motion="none" />
            <Command.Input
              autoFocus
              placeholder="Jump to page…"
              className="w-full bg-transparent text-[14px] text-[#0c0a08] placeholder:text-[#6d6c6b] focus-visible:outline-2 focus-visible:outline-[#0c0a08]/40 rounded-[6px] px-1"
            />
          </div>
          <Command.List className="mt-2 max-h-72 overflow-y-auto">
            <Command.Empty className="px-3 py-6 text-center text-[13px] text-[#6d6c6b]">
              No matching page.
            </Command.Empty>
            {visible.map((item) => (
              <Command.Item
                key={item.href}
                onSelect={() => {
                  setOpen(false);
                  router.push(item.href);
                }}
                className="group flex cursor-pointer items-center gap-2.5 rounded-[6px] px-3 py-2.5 text-[14px] font-normal text-[#0c0a08] aria-selected:bg-[#e4f222] aria-selected:text-[#0c0a08]"
              >
                <AnimatedIcon icon={item.icon} className="h-4 w-4 text-[#6d6c6b] group-aria-selected:text-[#0c0a08]" />
                <span>{item.label}</span>
              </Command.Item>
            ))}
          </Command.List>
        </Command>
      </div>
    </div>
  );
}
