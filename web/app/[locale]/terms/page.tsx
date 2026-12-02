import { Story } from '@/components/Story';
export default function Page() {
  return <Story title="Terms" paragraphs={['Orders are contracts between the buyer’s company and the factory. PackUp records the price, the payment schedule and the delivery address at the moment the order is placed.', 'A buyer confirms receipt to complete an order. Cancelling is only open before production starts, unless an admin intervenes.', 'These terms are the operating rules of this marketplace. They are not a substitute for your supply contract.']} />;
}
