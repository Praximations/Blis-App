// What the car's screen shows, worked out from orders and the delivery rules.

import { CAR_LIMITS, carMenu, carPlaces, directionsUrl, phoneUrl } from '@/car/menu';
import { BUNDLED_RULES } from '@/delivery/bundled-rules';
import type { Rules, Slot } from '@/delivery/types';
import type { Order } from '@/shopify/customer';

const now = new Date('2026-11-20T15:00:00Z');

let number = 1000;
function order(options: Partial<Order> & { daysAgo?: number; quantities?: number[] } = {}): Order {
  const { daysAgo = 1, quantities = [1, 2], ...rest } = options;
  number += 1;
  return {
    id: `gid://shopify/Order/${number}`,
    name: `#${number}`,
    number,
    processedAt: new Date(now.getTime() - daysAgo * 86_400_000).toISOString(),
    cancelledAt: null,
    financialStatus: 'PAID',
    fulfillmentStatus: 'UNFULFILLED',
    statusPageUrl: 'https://blisfarms.com/account/orders/1',
    totalPrice: { amount: '40.0', currencyCode: 'USD' },
    shippingAddress: { formatted: ['100 Ocean Blvd', 'Boca Raton FL 33432'] },
    lineItems: {
      nodes: quantities.map((quantity, i) => ({
        id: `line-${number}-${i}`,
        title: 'Truffle Honey',
        name: 'Truffle Honey',
        quantity,
        productId: 'gid://shopify/Product/1',
        variantId: `gid://shopify/ProductVariant/${number}${i}`,
        variantTitle: null,
        image: null,
        totalPrice: null,
      })),
    },
    ...rest,
  };
}

const pickup = (slot: Partial<Slot>): Slot => ({
  day: 'saturday',
  type: 'pickup',
  location: 'Swank Farmers Market',
  details: '10 am – 1 pm · 14311 North Road, Loxahatchee Groves',
  cutoffDay: 'thursday',
  cutoffHour: 12,
  areas: [],
  times: [],
  ...slot,
});
const rulesWith = (slots: Slot[]): Rules => ({ ...BUNDLED_RULES, slots });

describe('pickup places', () => {
  it("reads the shop's own rules: the place, its day and hours, an address maps can find, the order-by time", () => {
    expect(carPlaces(BUNDLED_RULES)).toEqual([
      {
        name: 'Swank Farmers Market',
        days: 'Saturday',
        hours: '10 am – 1 pm',
        address: 'Swank Farmers Market, 14311 North Road, Loxahatchee Groves',
        orderBy: 'Thursday noon',
      },
    ]);
  });

  it('lists a place once however many days it has, and stops at a few', () => {
    const places = carPlaces(
      rulesWith([
        pickup({}),
        pickup({ day: 'wednesday' }),
        pickup({ location: 'The Farm', details: '9 am – 5 pm' }),
        pickup({ location: 'Third' }),
        pickup({ location: 'Fourth' }),
      ]),
    );
    expect(places.map((p) => p.name)).toEqual(['Swank Farmers Market', 'The Farm', 'Third']);
    expect(places).toHaveLength(CAR_LIMITS.places);
    expect(places[0].days).toBe('Saturday and Wednesday');
    // No address given: no directions offered, rather than a search for the hours.
    expect(places[1]).toMatchObject({ hours: '9 am – 5 pm', address: '' });
  });

  it('shows none when the shop has no pickup', () => {
    expect(carPlaces(rulesWith(BUNDLED_RULES.slots.filter((s) => s.type !== 'pickup')))).toEqual([]);
  });
});

describe('the menu', () => {
  it('signed out: the pickup place, and nothing about orders', () => {
    const menu = carMenu({ signedIn: false, orders: null, rules: BUNDLED_RULES, now });
    expect(menu).toMatchObject({ signedIn: false, loading: false, current: null, again: [] });
    expect(menu.places).toHaveLength(1);
  });

  it('says so while orders are being read, and when they could not be', () => {
    expect(carMenu({ signedIn: true, orders: null, rules: BUNDLED_RULES, now })).toMatchObject({ loading: true, failed: false });
    expect(carMenu({ signedIn: true, orders: null, failed: true, rules: BUNDLED_RULES, now })).toMatchObject({ loading: false, failed: true });
  });

  it('shows the order on its way, in a line', () => {
    const menu = carMenu({ signedIn: true, orders: [order({ quantities: [1, 2] })], rules: BUNDLED_RULES, now });
    expect(menu.current).toMatchObject({
      title: `Order #${number}`,
      status: 'Being prepared',
      summary: '3 items · $40',
      deliverTo: '100 Ocean Blvd',
    });
    expect(menu.current?.placed).toMatch(/^Nov 1[89], 2026$/);
  });

  it('an order that was delivered, cancelled, refunded or is weeks old is not "on its way"', () => {
    const past = [
      order({ fulfillmentStatus: 'FULFILLED' }),
      order({ cancelledAt: now.toISOString() }),
      order({ financialStatus: 'REFUNDED' }),
      order({ daysAgo: CAR_LIMITS.currentDays + 1 }),
    ];
    expect(carMenu({ signedIn: true, orders: past, rules: BUNDLED_RULES, now }).current).toBeNull();
    // The newest one still open is the one shown.
    const open = order({ daysAgo: 2 });
    expect(carMenu({ signedIn: true, orders: [...past, open], rules: BUNDLED_RULES, now }).current?.id).toBe(open.id);
  });

  it('"Order again": the last few orders, never a cancelled one, with what goes back in the basket', () => {
    const orders = [
      order({ cancelledAt: now.toISOString() }),
      order({ quantities: [2] }),
      order({ fulfillmentStatus: 'FULFILLED' }),
      order({}),
      order({}),
    ];
    const { again } = carMenu({ signedIn: true, orders, rules: BUNDLED_RULES, now });
    expect(again.map((o) => o.id)).toEqual([orders[1].id, orders[2].id, orders[3].id]);
    expect(again).toHaveLength(CAR_LIMITS.again);
    expect(again[0].lines).toEqual([{ merchandiseId: orders[1].lineItems.nodes[0].variantId, quantity: 2 }]);
    expect(again[0].summary).toBe('2 items · $40');
    expect(again[1].status).toBe('Delivered');
  });

  it('leaves out an order with nothing that can be ordered again', () => {
    const gone = order({});
    gone.lineItems.nodes.forEach((line) => (line.variantId = null));
    expect(carMenu({ signedIn: true, orders: [gone], rules: BUNDLED_RULES, now }).again).toEqual([]);
  });
});

describe('directions and the phone', () => {
  it("starts directions in the car's own maps", () => {
    const address = 'Swank Farmers Market, 14311 North Road';
    expect(directionsUrl(address, 'ios')).toBe('maps://?daddr=Swank%20Farmers%20Market%2C%2014311%20North%20Road&dirflg=d');
    expect(directionsUrl(address, 'android')).toBe('google.navigation:q=Swank%20Farmers%20Market%2C%2014311%20North%20Road');
  });

  it('dials the shop', () => {
    expect(phoneUrl('(954) 399-1131')).toBe('tel:+19543991131');
    expect(phoneUrl('+44 20 7946 0000')).toBe('tel:+442079460000');
    expect(phoneUrl('')).toBe('');
  });
});
