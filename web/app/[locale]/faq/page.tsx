import { Story } from '@/components/Story';
export default function Page() {
  return <Story title="FAQ" paragraphs={['Why is there no card payment? Bank transfer avoids gateway fees. You upload the receipt and an admin confirms it.', 'Why was my payment schedule different from the one on my company? The factory has to opt in to deferred terms, and the order cannot push them past their exposure cap.', 'Can I order before an overdue invoice is paid? No. The checkout names the invoice that is blocking you.', 'Is the mobile app on this site? The storefront is the web. Published mobile apps keep calling /v1, so response shapes there do not change in place.']} />;
}
