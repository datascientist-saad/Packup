import { Story } from '@/components/Story';
export default function Page() {
  return <Story title="How it works" paragraphs={['Buyers browse without an account. A list price, a minimum and a direct-purchase limit mean the item can go in the cart. A missing price, or a quantity above the limit, opens a quote instead.', 'Factories answer a quote with their own price and lead time. The buyer compares them side by side and accepts one. Other factories do not see those prices.', 'The accepted quote becomes an order. Installments follow the buyer’s terms unless the factory has not opted into deferred payment, in which case the order falls back to pay-in-full and says why.']} />;
}
