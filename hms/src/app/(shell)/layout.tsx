import { Providers } from '@/components/providers';

export default function ShellLayout({ children }: { children: React.ReactNode }) {
  return <Providers>{children}</Providers>;
}
