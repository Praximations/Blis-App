// Arrival alerts: which orders are pickup orders, which places the phone
// watches, what it says on arriving, and what it asks the customer first.

import AsyncStorage from '@react-native-async-storage/async-storage';

import type { ArrivalPhone } from '@/arrival/phone';
import { ARRIVAL, arrivalNotice, arrivalRegions, regionId, shopToday, ticketOfRegion } from '@/arrival/plan';
import { announceArrival } from '@/arrival/task';
import { tapTarget } from '@/arrival/taps';
import { TICKET_LIMITS, isUpcoming, linkTickets, parseTickets, pruneTickets, ticketFor, ticketOfOrder, type PickupTicket } from '@/arrival/tickets';
import { BUNDLED_RULES } from '@/delivery/bundled-rules';
import type { DeliveryDay, Rules } from '@/delivery/types';
import { ArrivalStore, arrivalStatus } from '@/state/arrival';
import type { DeliveryStore } from '@/state/delivery';
import { PickupStore } from '@/state/pickups';

const TODAY = '2026-12-05';
const now = new Date('2026-12-05T15:00:00Z'); // Saturday morning in the shop
const at = (iso: string) => new Date(iso).getTime();

const day = (extra: Partial<DeliveryDay> = {}): DeliveryDay => ({
  iso: TODAY,
  pickup: true,
  label: 'Saturday, December 5',
  weekday: 'Saturday',
  weekdayShort: 'Sat',
  monthDay: 'Dec 5',
  cutoffLabel: 'Thursday at noon',
  location: 'Swank Farmers Market',
  locationId: '',
  details: '10 am – 1 pm · 14311 North Road, Loxahatchee Groves',
  cutoffTime: null,
  ...extra,
});

const ticket = (extra: Partial<PickupTicket> = {}): PickupTicket => ({
  startedAt: at('2026-12-02T14:00:00Z'),
  placedAt: at('2026-12-02T14:04:00Z'),
  date: TODAY,
  place: 'Swank Farmers Market',
  details: '10 am – 1 pm · 14311 North Road, Loxahatchee Groves',
  locationId: '',
  ...extra,
});

const order = (name: string, processedAt: string, cancelledAt: string | null = null) => ({
  id: `gid://shopify/Order/${name.slice(1)}`,
  name,
  processedAt,
  cancelledAt,
});

beforeEach(async () => {
  await AsyncStorage.clear();
});

describe('which orders are pickup orders', () => {
  it('a basket going to checkout with a pickup day is noted; a delivery day, or none, is not', () => {
    expect(ticketFor(day(), 1000)).toEqual({
      startedAt: 1000,
      date: TODAY,
      place: 'Swank Farmers Market',
      details: '10 am – 1 pm · 14311 North Road, Loxahatchee Groves',
      locationId: '',
    });
    expect(ticketFor(day({ pickup: false, location: '' }), 1000)).toBeNull();
    expect(ticketFor(null, 1000)).toBeNull();
  });

  it('finds its order: the one placed while checkout was open', () => {
    const before = order('#1041', '2026-12-02T13:00:00Z');
    const mine = order('#1042', '2026-12-02T14:03:30Z');
    const later = order('#1043', '2026-12-03T09:00:00Z');
    const [linked] = linkTickets([ticket()], [later, mine, before]);
    expect(linked).toMatchObject({ orderId: mine.id, orderName: '#1042' });
    expect(ticketOfOrder([linked], mine.id)).toBe(linked);
    expect(ticketOfOrder([linked], before.id)).toBeNull();
    expect(ticketOfOrder([linked], undefined)).toBeNull();
  });

  it('waits when the order has not shown up yet, and changes nothing', () => {
    const tickets = [ticket()];
    expect(linkTickets(tickets, [order('#1041', '2026-12-02T13:00:00Z')])).toBe(tickets);
    expect(linkTickets(tickets, [])).toBe(tickets);
  });

  it('two pickup orders in a row each find their own', () => {
    const first = ticket({ startedAt: at('2026-12-02T14:00:00Z'), placedAt: at('2026-12-02T14:04:00Z') });
    const second = ticket({ startedAt: at('2026-12-02T14:10:00Z'), placedAt: at('2026-12-02T14:12:00Z') });
    const linked = linkTickets([second, first], [order('#1043', '2026-12-02T14:11:00Z'), order('#1042', '2026-12-02T14:03:00Z')]);
    expect(linked.map((t) => t.orderName)).toEqual(['#1043', '#1042']);
  });

  it('allows for clocks that disagree a little, but not for another day’s order', () => {
    const early = order('#1042', new Date(ticket().startedAt - TICKET_LIMITS.clockSlack + 1000).toISOString());
    expect(linkTickets([ticket()], [early])[0].orderName).toBe('#1042');
    const late = order('#1050', new Date(ticket().placedAt + TICKET_LIMITS.placedSlack + 60_000).toISOString());
    expect(linkTickets([ticket()], [late])[0].orderId).toBeUndefined();
  });

  it('a cancelled order is no longer a pickup to come', () => {
    const mine = order('#1042', '2026-12-02T14:03:30Z');
    const linked = linkTickets([ticket()], [mine]);
    expect(linkTickets(linked, [{ ...mine, cancelledAt: '2026-12-03T10:00:00Z' }])).toEqual([]);
    // …and a cancelled one is never taken for a new ticket's order.
    expect(linkTickets([ticket()], [{ ...mine, cancelledAt: '2026-12-02T15:00:00Z' }])[0].orderId).toBeUndefined();
  });

  it('keeps only what is well formed, and not for ever', () => {
    expect(parseTickets([ticket({ orderId: 'gid://shopify/Order/1', orderName: '#1', announced: true }), { date: 'soon' }, null, 'x'])).toHaveLength(1);
    expect(parseTickets('nonsense')).toEqual([]);
    const old = ticket({ date: '2026-06-01', startedAt: 1 });
    expect(pruneTickets([ticket(), old], now.getTime())).toEqual([ticket()]);
    const many = Array.from({ length: TICKET_LIMITS.kept + 5 }, (_, i) => ticket({ startedAt: i + 1 }));
    expect(pruneTickets(many, now.getTime())).toHaveLength(TICKET_LIMITS.kept);
    expect(isUpcoming(ticket(), TODAY)).toBe(true);
    expect(isUpcoming(ticket({ date: '2026-12-04' }), TODAY)).toBe(false);
  });
});

describe('the places the phone watches', () => {
  it('one circle around the pickup place for each pickup order still to come', () => {
    const regions = arrivalRegions([ticket()], BUNDLED_RULES, TODAY);
    expect(regions).toEqual([
      { identifier: regionId(ticket()), latitude: 26.737397, longitude: -80.268631, radius: ARRIVAL.radius, notifyOnEnter: true, notifyOnExit: false },
    ]);
    expect(ticketOfRegion([ticket()], regions[0].identifier)).toEqual(ticket());
    expect(ticketOfRegion([ticket()], 'something-else')).toBeNull();
  });

  it('not for a pickup that has passed, one already announced, or one weeks away', () => {
    const tickets = [
      ticket({ startedAt: 1, date: '2026-12-04' }),
      ticket({ startedAt: 2, announced: true }),
      ticket({ startedAt: 3, date: '2026-12-26' }),
      ticket({ startedAt: 4, date: '2026-12-12' }),
    ];
    expect(arrivalRegions(tickets, BUNDLED_RULES, TODAY).map((r) => r.identifier)).toEqual([regionId({ startedAt: 4 })]);
  });

  it('not for a place without a pin', () => {
    expect(arrivalRegions([ticket({ place: 'New Market', details: '' })], BUNDLED_RULES, TODAY)).toEqual([]);
  });

  it('follows a pin the shop publishes later', () => {
    const moved: Rules = {
      ...BUNDLED_RULES,
      slots: BUNDLED_RULES.slots.map((slot) => (slot.type === 'pickup' ? { ...slot, latitude: 26.5, longitude: -80.1 } : slot)),
    };
    expect(arrivalRegions([ticket()], moved, TODAY)[0]).toMatchObject({ latitude: 26.5, longitude: -80.1 });
  });

  it('never more than an iPhone will watch', () => {
    const many = Array.from({ length: 30 }, (_, i) => ticket({ startedAt: i + 1 }));
    expect(arrivalRegions(many, BUNDLED_RULES, TODAY)).toHaveLength(ARRIVAL.maxRegions);
  });

  it("goes by the shop's calendar, wherever the phone is", () => {
    // 03:00 UTC on the 6th is still the evening of the 5th in Florida.
    expect(shopToday('America/New_York', new Date('2026-12-06T03:00:00Z'))).toBe('2026-12-05');
    expect(shopToday('America/New_York', new Date('2026-12-06T06:00:00Z'))).toBe('2026-12-06');
  });
});

describe('what it says on arriving', () => {
  it('names the place and the order, on the pickup day', () => {
    expect(arrivalNotice(ticket({ orderId: 'gid://shopify/Order/1042', orderName: '#1042' }), TODAY)).toEqual({
      title: "You've arrived at Swank Farmers Market",
      body: 'Order #1042 is ready. Tap to show it.',
      orderId: 'gid://shopify/Order/1042',
    });
  });

  it('still says so when the order has not been matched yet', () => {
    expect(arrivalNotice(ticket(), TODAY)).toMatchObject({ body: 'Your order is ready. Tap to open Blis Farms.', orderId: null });
  });

  it('says nothing on another day (driving past is not arriving), or a second time', () => {
    expect(arrivalNotice(ticket(), '2026-12-03')).toBeNull();
    expect(arrivalNotice(ticket({ announced: true }), TODAY)).toBeNull();
    expect(arrivalNotice(null, TODAY)).toBeNull();
  });

  it('a tap leads to the order; a notification that is not ours leads nowhere', () => {
    expect(tapTarget({ blisArrival: true, orderId: 'gid://shopify/Order/1042' })).toEqual({ orderId: 'gid://shopify/Order/1042' });
    expect(tapTarget({ blisArrival: true, orderId: null })).toEqual({ orderId: null });
    expect(tapTarget({ orderId: 'gid://shopify/Order/1042' })).toBeNull();
    expect(tapTarget(undefined)).toBeNull();
  });
});

describe('remembering pickup orders on the phone', () => {
  it('keeps the note only when the order went through', async () => {
    const pickups = new PickupStore();
    await pickups.start();
    pickups.begin(day(), 1000);
    pickups.settle(false, 2000);
    expect(pickups.getState().tickets).toEqual([]);

    pickups.begin(day(), 3000);
    pickups.settle(true, 4000);
    expect(pickups.getState().tickets).toEqual([expect.objectContaining({ startedAt: 3000, placedAt: 4000, date: TODAY })]);
    expect(pickups.hasUnlinked()).toBe(true);
    // A delivery order leaves nothing behind.
    pickups.begin(day({ pickup: false }), 5000);
    pickups.settle(true, 6000);
    expect(pickups.getState().tickets).toHaveLength(1);

    // The next time the app opens.
    const again = new PickupStore();
    await again.start();
    expect(again.getState().tickets).toEqual(pickups.getState().tickets);
  });

  it('ties the note to the order, and marks it once announced', async () => {
    const pickups = new PickupStore();
    await pickups.start();
    pickups.begin(day(), at('2026-12-02T14:00:00Z'));
    pickups.settle(true, at('2026-12-02T14:04:00Z'));
    pickups.link([order('#1042', '2026-12-02T14:03:00Z')]);
    expect(pickups.getState().tickets[0]).toMatchObject({ orderName: '#1042' });
    expect(pickups.hasUnlinked()).toBe(false);
    pickups.markAnnounced(at('2026-12-02T14:00:00Z'));
    expect(pickups.getState().tickets[0].announced).toBe(true);
  });
});

describe('the alert itself', () => {
  async function arrived(tickets: PickupTicket[], today = TODAY) {
    await AsyncStorage.setItem('blis.pickups.v1', JSON.stringify(tickets));
    const pickups = new PickupStore();
    const show = jest.fn(async () => undefined);
    const shown = await announceArrival(regionId(tickets[0]), { pickups, today, show });
    return { shown, show, pickups };
  }

  it('shows once when the phone reaches the place on the day, even if the app was closed', async () => {
    const mine = ticket({ orderId: 'gid://shopify/Order/1042', orderName: '#1042' });
    const { shown, show, pickups } = await arrived([mine]);
    expect(shown).toBe(true);
    expect(show).toHaveBeenCalledWith(expect.objectContaining({ title: "You've arrived at Swank Farmers Market", orderId: mine.orderId }));
    // Crossing the line again says nothing more, now or after the app restarts.
    expect(await announceArrival(regionId(mine), { pickups, today: TODAY, show })).toBe(false);
    expect(show).toHaveBeenCalledTimes(1);
    const later = new PickupStore();
    expect(await announceArrival(regionId(mine), { pickups: later, today: TODAY, show })).toBe(false);
  });

  it('stays quiet on any other day, and for a place it was not watching', async () => {
    const early = await arrived([ticket()], '2026-12-03');
    expect(early.shown).toBe(false);
    expect(early.show).not.toHaveBeenCalled();
    expect(await announceArrival('blis-pickup-999', { pickups: early.pickups, today: TODAY, show: early.show })).toBe(false);
  });
});

describe('asking the customer, and the phone', () => {
  function phone(allowed = false, answer = true) {
    const state = { allowed };
    const fake = {
      allowed: jest.fn(async () => state.allowed),
      ask: jest.fn(async () => (state.allowed = answer)),
      watch: jest.fn(async () => undefined),
      openSettings: jest.fn(),
    };
    return { fake: fake as unknown as ArrivalPhone, calls: fake, state };
  }
  const delivery = { getState: () => ({ rules: BUNDLED_RULES }), subscribe: () => () => undefined } as unknown as DeliveryStore;
  const settle = () => new Promise<void>((resolve) => setImmediate(() => resolve()));

  async function app(thePhone: ReturnType<typeof phone> | null, tickets: PickupTicket[] = [ticket()]) {
    await AsyncStorage.setItem('blis.pickups.v1', JSON.stringify(tickets));
    const pickups = new PickupStore();
    const arrival = new ArrivalStore(pickups, delivery, thePhone?.fake ?? null, () => now);
    arrival.start();
    await settle();
    await arrival.sync();
    return { arrival, pickups };
  }

  it('asks the phone nothing until the customer has said yes', async () => {
    const p = phone();
    const { arrival } = await app(p);
    expect(arrivalStatus(arrival.getState())).toBe('off');
    expect(p.calls.allowed).not.toHaveBeenCalled();
    expect(p.calls.ask).not.toHaveBeenCalled();
    expect(p.calls.watch).not.toHaveBeenCalled();
  });

  it('yes: the phone asks, then watches the pickup place', async () => {
    const p = phone();
    const { arrival } = await app(p);
    expect(await arrival.turnOn()).toBe(true);
    await arrival.sync();
    expect(p.calls.ask).toHaveBeenCalledTimes(1);
    expect(arrival.getState()).toMatchObject({ wanted: true, asked: true, allowed: true, busy: false });
    expect(arrivalStatus(arrival.getState())).toBe('on');
    expect(p.calls.watch).toHaveBeenLastCalledWith([expect.objectContaining({ latitude: 26.737397, longitude: -80.268631, radius: ARRIVAL.radius })]);
  });

  it('"Not now" is remembered and nothing is asked of the phone', async () => {
    const p = phone();
    const { arrival } = await app(p);
    arrival.decline();
    expect(arrival.getState()).toMatchObject({ wanted: false, asked: true });
    expect(p.calls.ask).not.toHaveBeenCalled();
    // …also the next time the app opens.
    const next = await app(p);
    expect(next.arrival.getState()).toMatchObject({ wanted: false, asked: true });
  });

  it('the phone says no: the app carries on, says why, and watches nothing', async () => {
    const p = phone(false, false);
    const { arrival } = await app(p);
    expect(await arrival.turnOn()).toBe(false);
    await arrival.sync();
    expect(arrivalStatus(arrival.getState())).toBe('blocked');
    expect(p.calls.watch).not.toHaveBeenCalledWith([expect.anything()]);
    arrival.openSettings();
    expect(p.calls.openSettings).toHaveBeenCalled();
    // Allowed in the phone's settings meanwhile: back in the app, it starts.
    p.state.allowed = true;
    await arrival.refresh();
    await arrival.sync();
    expect(arrivalStatus(arrival.getState())).toBe('on');
    expect(p.calls.watch).toHaveBeenLastCalledWith([expect.objectContaining({ identifier: regionId(ticket()) })]);
  });

  it('turning it off stops the watching, and stays off', async () => {
    const p = phone();
    const { arrival } = await app(p);
    await arrival.turnOn();
    arrival.turnOff();
    await arrival.sync();
    expect(p.calls.watch).toHaveBeenLastCalledWith([]);
    const next = await app(p);
    expect(arrivalStatus(next.arrival.getState())).toBe('off');
  });

  it('a new pickup order is watched for without asking again; an announced one no longer', async () => {
    const p = phone();
    const { arrival, pickups } = await app(p, []);
    await arrival.turnOn();
    await arrival.sync();
    // No pickup order yet: nothing to watch, and the phone isn't troubled.
    expect(p.calls.watch).not.toHaveBeenCalled();

    pickups.begin(day(), 5000);
    pickups.settle(true, 6000);
    await arrival.sync();
    expect(p.calls.watch).toHaveBeenLastCalledWith([expect.objectContaining({ identifier: regionId({ startedAt: 5000 }) })]);
    expect(p.calls.ask).toHaveBeenCalledTimes(1);

    const told = p.calls.watch.mock.calls.length;
    await arrival.sync();
    // Nothing changed: the phone isn't told the same thing twice.
    expect(p.calls.watch.mock.calls.length).toBe(told);

    pickups.markAnnounced(5000);
    await arrival.sync();
    expect(p.calls.watch).toHaveBeenLastCalledWith([]);
  });

  it('where the build cannot do it (Expo Go, a browser), there is nothing to turn on', async () => {
    const { arrival } = await app(null);
    expect(arrivalStatus(arrival.getState())).toBe('unavailable');
    expect(await arrival.turnOn()).toBe(false);
    expect(arrival.regions()).toEqual([]);
  });
});
