// The pickup places in the rules: one entry per place however many days it
// has, with what a map, directions and the arrival alert need. Pure.

import { BUNDLED_RULES } from './bundled-rules';
import { capitalize, clockText, pickupSlots, sentenceList } from './days';
import type { Rules, Slot } from './types';

export interface Coordinates {
  latitude: number;
  longitude: number;
}

export interface PickupPlace {
  /** The id the Blis Delivery app gave the place, or its name. */
  key: string;
  name: string;
  /** "Saturday", "Wednesday and Saturday" */
  days: string;
  /** "10 am – 1 pm", '' when the shop gave none. */
  hours: string;
  /** For maps: "Swank Farmers Market, 14311 North Road, Loxahatchee Groves". '' when the shop gave no street. */
  address: string;
  /** "Thursday noon" */
  orderBy: string;
  /** Where exactly, when the rules (or the copy shipped in the app) say. */
  coordinates: Coordinates | null;
}

/** Both numbers, and somewhere on Earth other than 0°, 0° (what an empty form field becomes). */
export function validCoordinates(latitude: unknown, longitude: unknown): Coordinates | null {
  if (typeof latitude !== 'number' || typeof longitude !== 'number') return null;
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return null;
  if (Math.abs(latitude) > 90 || Math.abs(longitude) > 180) return null;
  if (latitude === 0 && longitude === 0) return null;
  return { latitude, longitude };
}

const parts = (details: string) =>
  details
    .split('·')
    .map((part) => part.trim())
    .filter(Boolean);

const isHours = (part: string) => /\b(am|pm)\b/i.test(part) || /\d{1,2}:\d{2}/.test(part);

/**
 * The address in a pickup place's details ("10 am – 1 pm · 14311 North Road,
 * Loxahatchee Groves" → the part with the street), with the place's name
 * in front so maps finds the right door. '' when there is no address.
 */
export function pickupAddress(name: string, details: string): string {
  const address = parts(details)
    .filter((part) => /\d/.test(part) && /[A-Za-z]{3,}\s+[A-Za-z]/.test(part) && !isHours(part))
    .pop();
  return address ? [name, address].filter(Boolean).join(', ') : '';
}

const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/** Is this slot that place? By the delivery app's id when both have one, else by name. */
const isPlace = (slot: Pick<Slot, 'location' | 'locationId'>, place: { name: string; locationId?: string }) =>
  slot.locationId && place.locationId ? slot.locationId === place.locationId : !!place.name && same(slot.location, place.name);

/**
 * Where a pickup slot is. Its own coordinates when it has them; otherwise
 * those of the same place in the rules shipped with the app, so that rules
 * published without coordinates don't lose the pin.
 */
export function slotCoordinates(slot: Pick<Slot, 'location' | 'locationId' | 'latitude' | 'longitude'>): Coordinates | null {
  const own = validCoordinates(slot.latitude, slot.longitude);
  if (own) return own;
  const known = pickupSlots(BUNDLED_RULES).find((bundled) => same(bundled.location, slot.location) && bundled.location !== '');
  return known ? validCoordinates(known.latitude, known.longitude) : null;
}

export function pickupPlaces(rules: Rules): PickupPlace[] {
  const places = new Map<string, PickupPlace & { dayNames: string[] }>();
  for (const slot of pickupSlots(rules)) {
    const name = slot.location.trim();
    if (!name) continue;
    const key = slot.locationId || name;
    const found = places.get(key);
    if (found) {
      if (!found.dayNames.includes(slot.day)) found.dayNames.push(slot.day);
      found.coordinates ??= slotCoordinates(slot);
      continue;
    }
    places.set(key, {
      key,
      name,
      dayNames: [slot.day],
      days: '',
      hours: parts(slot.details).filter(isHours).join(', '),
      address: pickupAddress(name, slot.details),
      orderBy: `${capitalize(slot.cutoffDay)} ${clockText(slot.cutoffHour, slot.cutoffMinute ?? 0)}`,
      coordinates: slotCoordinates(slot),
    });
  }
  return [...places.values()].map(({ dayNames, ...place }) => ({ ...place, days: sentenceList(dayNames.map(capitalize)) }));
}

/**
 * The place an order was booked for, as the rules have it now. Falls back
 * to the place as the order knew it (its name and details), so an order
 * keeps its directions after a place leaves the rules.
 */
export function placeOf(rules: Rules, booked: { name: string; details: string; locationId?: string }): PickupPlace {
  const slot = pickupSlots(rules).find((candidate) => isPlace(candidate, booked));
  const listed = slot ? pickupPlaces(rules).find((place) => place.key === (slot.locationId || slot.location.trim())) : undefined;
  if (listed) return listed;
  return {
    key: booked.locationId || booked.name,
    name: booked.name,
    days: '',
    hours: parts(booked.details).filter(isHours).join(', '),
    address: pickupAddress(booked.name, booked.details),
    orderBy: '',
    coordinates: slotCoordinates({ location: booked.name, locationId: booked.locationId }),
  };
}
