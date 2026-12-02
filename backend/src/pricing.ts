import { Prisma, StockStatus } from '@prisma/client';

export const GRACE_DAYS = 7;

export function toFils(amount: Prisma.Decimal | number | string): number {
  return new Prisma.Decimal(amount).mul(100).toDecimalPlaces(0, Prisma.Decimal.ROUND_HALF_UP).toNumber();
}

export function fromFils(fils: number): Prisma.Decimal {
  return new Prisma.Decimal(fils).dividedBy(100);
}

export function money(value: Prisma.Decimal | number | string | null | undefined): string | null {
  if (value == null) return null;
  return new Prisma.Decimal(value).toFixed(2);
}

/** Split a total in fils by integer percentages. The last line absorbs the remainder. */
export function splitByPercent(totalFils: number, percentages: number[]): number[] {
  if (!percentages.length) throw new Error('At least one percentage is required.');
  const sum = percentages.reduce((total, value) => total + value, 0);
  if (sum !== 100) throw new Error('Percentages must sum to 100.');
  const shares: number[] = [];
  let used = 0;
  percentages.forEach((percentage, index) => {
    if (index === percentages.length - 1) {
      shares.push(totalFils - used);
      return;
    }
    const share = Math.floor((totalFils * percentage) / 100);
    shares.push(share);
    used += share;
  });
  return shares;
}

type Tier = { minQty: number; price: Prisma.Decimal };

export function unitPrice(
  product: { price: Prisma.Decimal | null; priceTiers: Tier[] },
  quantity: number,
): Prisma.Decimal | null {
  if (product.price == null) return null;
  const tier = [...product.priceTiers].sort((a, b) => b.minQty - a.minQty).find((row) => quantity >= row.minQty);
  return new Prisma.Decimal(tier ? tier.price : product.price);
}

export type PurchaseMode = 'buy' | 'rfq' | 'unavailable';

export function evaluatePurchase(
  product: {
    active: boolean;
    stockStatus: StockStatus;
    moq: number;
    price: Prisma.Decimal | null;
    directPurchaseThreshold: number | null;
    priceTiers: Tier[];
  },
  quantity: number,
) {
  const unit = unitPrice(product, quantity);
  const line = unit ? unit.mul(quantity) : null;
  const priced = {
    unitPrice: money(unit),
    lineTotal: money(line),
  };

  if (!product.active) {
    return { mode: 'unavailable' as PurchaseMode, reason: 'This product is no longer available.', ...priced };
  }
  if (product.stockStatus === 'out_of_stock') {
    return { mode: 'unavailable' as PurchaseMode, reason: 'Out of stock.', ...priced };
  }
  if (quantity < product.moq) {
    return {
      mode: 'unavailable' as PurchaseMode,
      reason: `Minimum order quantity is ${product.moq}.`,
      ...priced,
    };
  }
  if (product.price == null || product.directPurchaseThreshold == null) {
    return { mode: 'rfq' as PurchaseMode, reason: 'This product is available by quote only.', ...priced };
  }
  if (quantity > product.directPurchaseThreshold) {
    return {
      mode: 'rfq' as PurchaseMode,
      reason: `Quantities above ${product.directPurchaseThreshold.toLocaleString('en-QA')} need a quote.`,
      ...priced,
    };
  }
  return { mode: 'buy' as PurchaseMode, reason: null, ...priced };
}

export function addDays(date: Date, days: number) {
  const next = new Date(date);
  next.setDate(next.getDate() + days);
  return next;
}
