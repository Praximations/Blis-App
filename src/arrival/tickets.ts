// Pickup orders placed from this phone.
//
// Shopify tells a customer's app what was in an order, not how it was to be
// collected: the delivery choice travels on the order for the shop and the
// Blis Delivery app (src/delivery/basket.ts), where the customer's own
// sign-in can't read it. So when a basket with a pickup day goes to
// checkout, the app keeps a note of it here (a "ticket"), and ties it to
// the order as soon as the order shows up in the customer's account.
//
// That is why only orders placed in the app, on this phone, show as pickup
// orders. Pure: no clock, no storage.

import type { DeliveryDay } from '@/delivery/types';
import type { Order } from '@/shopify/customer';

export interface PickupTicket {
  /** When checkout was opened. Also what tells one ticket from another. */
  startedAt: number;
  /** When the app saw that the order had gone through. */
  placedAt: number;
  /** The pickup day: "2026-12-05". */
  date: string;
  /** "Swank Farmers Market" */
  place: string;
  /** "10 am – 1 pm · 14311 North Road, Loxahatchee Groves" */
  details: string;
  /** The Blis Delivery app's id for the place, '' when the rules had none. */
  locationId: string;
  orderId?: string;
  /** "#1042" */
  orderName?: string;
  /** The arrival alert has been shown for it. */
  announced?: boolean;
}

const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;

export const TICKET_LIMITS = {
  /** Tickets kept, newest first. */
  kept: 20,
  /** …and for how long after the pickup day. */
  keptDays: 120,
  /** An order's time may run a little ahead of the phone's clock. */
  clockSlack: 2 * MINUTE,
  /** Shopify may stamp the order a little after the app saw it placed. */
  placedSlack: 15 * MINUTE,
};

/** The ticket for a basket going to checkout: only when a pickup day is chosen. */
export function ticketFor(day: DeliveryDay | null, startedAt: number): Omit<PickupTicket, 'placedAt'> | null {
  if (!day || !day.pickup || !day.location.trim()) return null;
  return { startedAt, date: day.iso, place: day.location.trim(), details: day.details, locationId: day.locationId };
}

/** Tickets as read back from the phone: only what is well formed is kept. */
export function parseTickets(raw: unknown): PickupTicket[] {
  if (!Array.isArray(raw)) return [];
  const tickets: PickupTicket[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const t = item as Record<string, unknown>;
    if (typeof t.startedAt !== 'number' || typeof t.date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(t.date)) continue;
    if (typeof t.place !== 'string' || !t.place) continue;
    tickets.push({
      startedAt: t.startedAt,
      placedAt: typeof t.placedAt === 'number' ? t.placedAt : t.startedAt,
      date: t.date,
      place: t.place,
      details: typeof t.details === 'string' ? t.details : '',
      locationId: typeof t.locationId === 'string' ? t.locationId : '',
      ...(typeof t.orderId === 'string' && t.orderId ? { orderId: t.orderId } : {}),
      ...(typeof t.orderName === 'string' && t.orderName ? { orderName: t.orderName } : {}),
      ...(t.announced === true ? { announced: true } : {}),
    });
  }
  return tickets;
}

type Linkable = Pick<Order, 'id' | 'name' | 'processedAt'> & { cancelledAt?: string | null };

/**
 * Ties tickets to the orders they became: the first order placed between
 * the moment checkout was opened and the moment the app saw it done. A
 * ticket whose order was cancelled is dropped. Answers the same list when
 * nothing changed.
 */
export function linkTickets(tickets: PickupTicket[], orders: Linkable[]): PickupTicket[] {
  const cancelled = new Set(orders.filter((order) => order.cancelledAt).map((order) => order.id));
  const taken = new Set(tickets.map((ticket) => ticket.orderId).filter(Boolean));
  let changed = false;

  const next: PickupTicket[] = [];
  for (const ticket of [...tickets].sort((a, b) => a.startedAt - b.startedAt)) {
    if (ticket.orderId) {
      if (cancelled.has(ticket.orderId)) changed = true;
      else next.push(ticket);
      continue;
    }
    const order = orders
      .filter((candidate) => !candidate.cancelledAt && !taken.has(candidate.id))
      .map((candidate) => ({ candidate, at: new Date(candidate.processedAt).getTime() }))
      .filter(({ at }) => at >= ticket.startedAt - TICKET_LIMITS.clockSlack && at <= ticket.placedAt + TICKET_LIMITS.placedSlack)
      .sort((a, b) => a.at - b.at)[0]?.candidate;
    if (!order) {
      next.push(ticket);
      continue;
    }
    taken.add(order.id);
    changed = true;
    next.push({ ...ticket, orderId: order.id, orderName: order.name });
  }
  return changed ? next.sort((a, b) => b.startedAt - a.startedAt) : tickets;
}

/** Old tickets go: the newest few, and nothing long past its day. */
export function pruneTickets(tickets: PickupTicket[], now: number): PickupTicket[] {
  const kept = tickets
    .filter((ticket) => new Date(`${ticket.date}T00:00:00Z`).getTime() > now - TICKET_LIMITS.keptDays * DAY)
    .sort((a, b) => b.startedAt - a.startedAt)
    .slice(0, TICKET_LIMITS.kept);
  return kept.length === tickets.length ? tickets : kept;
}

export const ticketOfOrder = (tickets: PickupTicket[], orderId: string | null | undefined): PickupTicket | null =>
  (orderId ? tickets.find((ticket) => ticket.orderId === orderId) : undefined) ?? null;

/** Is the pickup still to come ("2026-12-05" on or after today, both as the shop's calendar has them)? */
export const isUpcoming = (ticket: Pick<PickupTicket, 'date'>, today: string) => ticket.date >= today;
