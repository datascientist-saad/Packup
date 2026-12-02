import { SideNav } from '@/components/SideNav';

const items: Array<[string, string]> = [
  ['Overview', '/account'],
  ['Orders', '/account/orders'],
  ['Quotes', '/account/quotes'],
  ['Invoices', '/account/invoices'],
  ['Wishlist', '/account/wishlist'],
  ['Addresses', '/account/addresses'],
  ['Company', '/account/company'],
  ['Profile', '/account/profile'],
  ['Notifications', '/account/notifications'],
  ['Settings', '/account/settings'],
];

export default function Layout({ children }: { children: React.ReactNode }) {
  return <SideNav title="Account" items={items}>{children}</SideNav>;
}
