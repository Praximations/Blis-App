// The arrival alert, worked out: which places to watch for which orders,
// and what to say on arriving. Pure: callers pass today's date.
//
// The phone itself does the watching (a "geofence": a circle around the
// pickup place). The app is only woken when the phone crosses into one.

import { isoDay, shopClock } from '@/delivery/days';
import { placeOf } from '@/delivery/places';
import type { Rules } from '@/delivery/types';

import type { PickupTicket } from './tickets';

export const ARRIVAL = {
  /** How close counts as arrived, in metres. Wide enough for a car park and a pin that is a little off. */
  radius: 250,
  /** Pickups further off than this aren't watched for yet. */
  daysAhead: 14,
  /** iPhones watch at most 20 places for one app. */
  maxRegions: 20,
};

/** A circle for the phone to watch (the shape expo-location's geofencing takes). */
export interface ArrivalRegion {
  identifier: string;
  latitude: number;
  longitude: number;
  radius: number;
  notifyOnEnter: boolean;
  notifyOnExit: boolean;
}

const PREFIX = 'blis-pickup-';
export const regionId = (ticket: Pick<PickupTicket, 'startedAt'>) => `${PREFIX}${ticket.startedAt}`;

export const ticketOfRegion = (tickets: PickupTicket[], identifier: string | null | undefined): PickupTicket | null =>
  tickets.find((ticket) => regionId(ticket) === identifier) ?? null;

/** Today on the shop's calendar ("2026-12-05"): pickup days are the shop's days, wherever the phone is. */
export const shopToday = (timeZone: string, now: Date) => isoDay(shopClock(timeZone, now).today);

const addDays = (iso: string, days: number) => isoDay(new Date(`${iso}T00:00:00Z`).getTime() + days * 86_400_000);

/**
 * The places to watch: one circle per pickup order still to come (and not
 * yet announced), where the place has a pin. Soonest first.
 */
export function arrivalRegions(tickets: PickupTicket[], rules: Rules, today: string): ArrivalRegion[] {
  const until = addDays(today, ARRIVAL.daysAhead);
  const regions: ArrivalRegion[] = [];
  for (const ticket of [...tickets].sort((a, b) => a.date.localeCompare(b.date) || a.startedAt - b.startedAt)) {
    if (ticket.announced || ticket.date < today || ticket.date > until) continue;
    const spot = placeOf(rules, { name: ticket.place, details: ticket.details, locationId: ticket.locationId }).coordinates;
    if (!spot) continue;
    regions.push({ identifier: regionId(ticket), ...spot, radius: ARRIVAL.radius, notifyOnEnter: true, notifyOnExit: false });
  }
  return regions.slice(0, ARRIVAL.maxRegions);
}

export interface ArrivalNotice {
  title: string;
  body: string;
  /** The order to open when it is tapped; null opens Account. */
  orderId: string | null;
}

/**
 * What to say on arriving, or null to say nothing: the alert is for the
 * pickup day itself (driving past on another day isn't arriving), and once.
 */
export function arrivalNotice(ticket: PickupTicket | null, today: string): ArrivalNotice | null {
  if (!ticket || ticket.announced || ticket.date !== today) return null;
  return {
    title: `You've arrived at ${ticket.place}`,
    body: ticket.orderName ? `Order ${ticket.orderName} is ready. Tap to show it.` : 'Your order is ready. Tap to open Blis Farms.',
    orderId: ticket.orderId ?? null,
  };
}
