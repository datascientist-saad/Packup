import { SideNav } from '@/components/SideNav';

const items: Array<[string, string]> = [
  ['Orders', '/factory'],
  ['Quote requests', '/factory/rfqs'],
  ['Products', '/factory/products'],
  ['Deferred payment', '/factory/settings'],
];

export default function Layout({ children }: { children: React.ReactNode }) {
  return <SideNav title="Factory" items={items}>{children}</SideNav>;
}
