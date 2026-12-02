import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { Prisma } from '@prisma/client';
import { evaluatePurchase, fromFils, splitByPercent, toFils } from './pricing';

describe('splitByPercent', () => {
  it('lets the last line absorb the remainder so parts reconcile', () => {
    const shares = splitByPercent(100, [50, 50]);
    assert.deepEqual(shares, [50, 50]);
    assert.equal(shares.reduce((a, b) => a + b, 0), 100);
  });

  it('does not lose a fil when the total does not divide evenly', () => {
    const shares = splitByPercent(100, [33, 33, 34]);
    assert.equal(shares.reduce((a, b) => a + b, 0), 100);
    const awkward = splitByPercent(10, [50, 50]);
    assert.deepEqual(awkward, [5, 5]);
    const thirds = splitByPercent(100, [30, 30, 40]);
    assert.equal(thirds.reduce((a, b) => a + b, 0), 100);
    const leftover = splitByPercent(1, [50, 50]);
    assert.deepEqual(leftover, [0, 1]);
    assert.equal(fromFils(leftover[0]).add(fromFils(leftover[1])).toFixed(2), '0.01');
  });

  it('rejects percentages that do not sum to 100', () => {
    assert.throws(() => splitByPercent(1000, [40, 40]));
  });
});

describe('toFils', () => {
  it('rounds half up from a decimal string', () => {
    assert.equal(toFils('10.005'), 1001);
    assert.equal(toFils(new Prisma.Decimal('19.99')), 1999);
  });
});

describe('evaluatePurchase', () => {
  const base = {
    active: true,
    stockStatus: 'available' as const,
    moq: 100,
    price: new Prisma.Decimal('1.50'),
    directPurchaseThreshold: 1000,
    priceTiers: [{ minQty: 500, price: new Prisma.Decimal('1.20') }],
  };

  it('applies the volume tier at the threshold quantity', () => {
    const result = evaluatePurchase(base, 500);
    assert.equal(result.mode, 'buy');
    assert.equal(result.unitPrice, '1.20');
    assert.equal(result.lineTotal, '600.00');
  });

  it('rejects a quantity below MOQ', () => {
    assert.equal(evaluatePurchase(base, 50).mode, 'unavailable');
  });

  it('treats a null price as quote only', () => {
    assert.equal(evaluatePurchase({ ...base, price: null }, 200).mode, 'rfq');
  });

  it('treats a null direct-purchase threshold as quote only even with a price', () => {
    assert.equal(evaluatePurchase({ ...base, directPurchaseThreshold: null }, 200).mode, 'rfq');
  });

  it('requires a quote above the direct-purchase threshold', () => {
    assert.equal(evaluatePurchase(base, 1001).mode, 'rfq');
  });

  it('blocks out of stock', () => {
    assert.equal(evaluatePurchase({ ...base, stockStatus: 'out_of_stock' }, 200).mode, 'unavailable');
  });
});
