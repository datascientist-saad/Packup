import { SideNav } from '@/components/SideNav';

const items: Array<[string, string]> = [
  ['Overview', '/admin'],
  ['Payment terms', '/admin/payment-terms'],
  ['Reconciliation', '/admin/reconciliation'],
  ['Theme', '/admin/theme'],
];

export default function Layout({ children }: { children: React.ReactNode }) {
  return <SideNav title="Admin" items={items}>{children}</SideNav>;
}
