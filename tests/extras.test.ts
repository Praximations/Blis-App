import { isPartTown, itemCount, itemLines, orderAgainLines, paysFee } from '@/delivery/extras';
import { formatPhone, phoneComplete } from '@/lib/phone';

import { cartWith, line } from './helpers';

describe('the tip and the outside delivery zone fee', () => {
  const honey = line({ variantId: '1', quantity: 2, title: 'Truffle Honey' });
  const tip = line({ variantId: '2', quantity: 8, title: 'Driver tip', handle: 'driver-tip' });
  const fee = line({ variantId: '3', title: 'Outside delivery zone', handle: 'outside-delivery-zone' });

  it("aren't items", () => {
    const cart = cartWith([tip, honey, fee]);
    expect(itemLines(cart)).toEqual([honey]);
    expect(itemCount(cart)).toBe(2);
    expect(itemCount(cartWith([tip, fee]))).toBe(0);
    expect(itemCount(null)).toBe(0);
  });

  it('are left out of "Order again"', () => {
    const nodes = [
      { productId: 'gid://shopify/Product/15558630998383', variantId: 'v-tip', quantity: 5 },
      { productId: 'gid://shopify/Product/1', variantId: 'v-honey', quantity: 2 },
      { productId: 'gid://shopify/Product/15660399952239', variantId: 'v-fee', quantity: 1 },
      { productId: null, variantId: null, quantity: 1 },
    ];
    expect(orderAgainLines({ lineItems: { nodes } })).toEqual([{ merchandiseId: 'v-honey', quantity: 2 }]);
  });

  it('the fee is for North Broward', () => {
    expect(paysFee('North Broward')).toBe(true);
    expect(paysFee('Boca Raton')).toBe(false);
    expect(paysFee(null)).toBe(false);
  });

  it('a town we only partly deliver to needs its ZIP code', () => {
    expect(['Pompano Beach', 'pompano', 'Fort Lauderdale, FL', 'lauderdale by the sea'].every(isPartTown)).toBe(true);
    expect(['Boca Raton', 'Miami', 'for', ''].some(isPartTown)).toBe(false);
  });
});

describe('phone numbers', () => {
  it('are written as they are typed', () => {
    expect(['5', '5615', '5615550', '5615550123', '+1 (561) 555-0123', '15615550123'].map(formatPhone)).toEqual([
      '(5',
      '(561) 5',
      '(561) 555-0',
      '(561) 555-0123',
      '+1 561 5550123',
      '(561) 555-0123',
    ]);
    expect(formatPhone('')).toBe('');
  });

  it('are whole or not', () => {
    expect(phoneComplete('(561) 555-0123')).toBe(true);
    expect(phoneComplete('(561) 555-012')).toBe(false);
    expect(phoneComplete('+44 20 7946 0958')).toBe(true);
    expect(phoneComplete('+44 20')).toBe(false);
  });
});
