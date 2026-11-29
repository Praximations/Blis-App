// What the car's screen shows (Android Auto, CarPlay): the order on its way,
// where and when to pick up, and "Order again". Worked out here from what
// the app already knows; src/car/screen.ts puts it on the screen.
//
// Pure: no clock (callers pass `now`), no network, nothing from the car
// library. A car screen is glanced at, so everything is a short line and
// the lists are short (both stores ask for that: Apple allows a few recent
// orders, Google tasks of five screens or fewer).

import { capitalize, clockText, pickupSlots, sentenceList } from '@/delivery/days';
import type { Rules } from '@/delivery/types';
import { orderDate } from '@/lib/dates';
import { formatMoney } from '@/lib/money';
import type { Order } from '@/shopify/customer';

export const CAR_LIMITS = {
  /** Pickup places listed. */
  places: 3,
  /** Orders offered under "Order again". */
  again: 3,
  /** An order older than this is no longer "your order" on the way. */
  currentDays: 21,
};

export interface CarPlace {
  name: string;
  /** "Saturday", "Wednesday and Saturday" */
  days: string;
  /** "10 am – 1 pm", '' when the shop gave none. */
  hours: string;
  /** For maps: "Swank Farmers Market, 14311 North Road, Loxahatchee Groves". '' when the shop gave none. */
  address: string;
  /** "Thursday noon" */
  orderBy: string;
}

export interface CarOrder {
  id: string;
  /** "Order #1042" */
  title: string;
  /** "Being prepared" */
  status: string;
  /** "Nov 19, 2026" */
  placed: string;
  /** "3 items · $40" */
  summary: string;
  /** The first line of where it is going, '' for pickup or when unknown. */
  deliverTo: string;
  /** What "Order again" puts in the basket. */
  lines: { merchandiseId: string; quantity: number }[];
}

export interface CarMenu {
  signedIn: boolean;
  /** Orders are still being read. */
  loading: boolean;
  /** Orders couldn't be read. */
  failed: boolean;
  /** The order on its way, if there is one. */
  current: CarOrder | null;
  places: CarPlace[];
  again: CarOrder[];
}

export interface CarMenuInput {
  signedIn: boolean;
  /** null: not read yet. */
  orders: Order[] | null;
  failed?: boolean;
  rules: Rules;
  now: Date;
}

const DAY = 24 * 60 * 60 * 1000;

const parts = (details: string) =>
  details
    .split('·')
    .map((part) => part.trim())
    .filter(Boolean);

const isHours = (part: string) => /\b(am|pm)\b/i.test(part) || /\d{1,2}:\d{2}/.test(part);

/** The pickup places in the rules, one entry per place however many days it has. */
export function carPlaces(rules: Rules): CarPlace[] {
  const places = new Map<string, CarPlace & { dayNames: string[] }>();
  for (const slot of pickupSlots(rules)) {
    const name = slot.location.trim();
    if (!name) continue;
    const found = places.get(name);
    if (found) {
      if (!found.dayNames.includes(slot.day)) found.dayNames.push(slot.day);
      continue;
    }
    const pieces = parts(slot.details);
    const address = pieces.filter((part) => !isHours(part)).join(', ');
    places.set(name, {
      name,
      dayNames: [slot.day],
      days: '',
      hours: pieces.filter(isHours).join(', '),
      address: address ? `${name}, ${address}` : '',
      orderBy: `${capitalize(slot.cutoffDay)} ${clockText(slot.cutoffHour, slot.cutoffMinute ?? 0)}`,
    });
  }
  return [...places.values()].slice(0, CAR_LIMITS.places).map(({ dayNames, ...place }) => ({
    ...place,
    days: sentenceList(dayNames.map(capitalize)),
  }));
}

function statusOf(order: Order): string {
  if (order.cancelledAt) return 'Cancelled';
  if (order.fulfillmentStatus === 'FULFILLED') return 'Delivered';
  if (order.fulfillmentStatus === 'PARTIALLY_FULFILLED') return 'Partly on its way';
  if (order.fulfillmentStatus === 'ON_HOLD') return 'On hold';
  if (order.financialStatus === 'REFUNDED') return 'Refunded';
  return 'Being prepared';
}

function carOrder(order: Order): CarOrder {
  const lines = order.lineItems.nodes
    .filter((line) => line.variantId && line.quantity > 0)
    .map((line) => ({ merchandiseId: line.variantId as string, quantity: line.quantity }));
  const count = order.lineItems.nodes.reduce((sum, line) => sum + line.quantity, 0);
  return {
    id: order.id,
    title: `Order ${order.name}`,
    status: statusOf(order),
    placed: orderDate(order.processedAt),
    summary: [`${count} item${count === 1 ? '' : 's'}`, formatMoney(order.totalPrice)].filter(Boolean).join(' · '),
    deliverTo: order.shippingAddress?.formatted?.[0] ?? '',
    lines,
  };
}

/** Still on its way: not cancelled, refunded or delivered, and recent. */
function isOpen(order: Order, now: Date): boolean {
  if (order.cancelledAt || order.fulfillmentStatus === 'FULFILLED' || order.financialStatus === 'REFUNDED') return false;
  const placed = new Date(order.processedAt).getTime();
  return Number.isFinite(placed) && now.getTime() - placed < CAR_LIMITS.currentDays * DAY;
}

export function carMenu({ signedIn, orders, failed = false, rules, now }: CarMenuInput): CarMenu {
  const places = carPlaces(rules);
  if (!signedIn) return { signedIn: false, loading: false, failed: false, current: null, places, again: [] };
  const list = orders ?? [];
  const open = list.find((order) => isOpen(order, now));
  return {
    signedIn: true,
    loading: orders === null && !failed,
    failed: orders === null && failed,
    current: open ? carOrder(open) : null,
    places,
    again: list
      .filter((order) => !order.cancelledAt)
      .map(carOrder)
      .filter((order) => order.lines.length > 0)
      .slice(0, CAR_LIMITS.again),
  };
}

/**
 * The address that starts directions in the car's maps: Apple Maps on
 * CarPlay, Google Maps on Android Auto.
 */
export function directionsUrl(address: string, os: string): string {
  const to = encodeURIComponent(address);
  return os === 'ios' ? `maps://?daddr=${to}&dirflg=d` : `google.navigation:q=${to}`;
}

/** "(954) 399-1131" → "tel:+19543991131" (a ten-digit number is a US one). */
export function phoneUrl(phone: string): string {
  const digits = phone.replace(/\D/g, '');
  if (!digits) return '';
  return `tel:+${digits.length === 10 ? `1${digits}` : digits}`;
}
