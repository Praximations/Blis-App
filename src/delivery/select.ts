// What the delivery choice comes to, worked out from one snapshot of its
// state. Pure functions: the same state and time always give the same
// answer, which is what lets the screens (and React's compiler) trust them.

import type { Extras } from '@/shopify/extras';

import type { AppConfig } from './app';
import { openAppDays, pickupSlots, upcoming } from './days';
import { isPartTown, paysFee } from './extras';
import type { CutoffMode, DayLimit, DeliveryChoice, DeliveryDay, OrderRule, Rules } from './types';

export interface DeliveryState {
  ready: boolean;
  rules: Rules;
  /** What the Blis Delivery app offers; null while it can't be reached. */
  app: AppConfig | null;
  choice: DeliveryChoice;
  /** The app's 15-minute reservation of the chosen day. */
  hold: string | null;
  /** The basket, as delivery sees it: '' when there is nothing from the shop in it. */
  lines: string;
  limits: DayLimit[];
  orderRules: OrderRule[];
  mode: CutoffMode;
  /** The basket holds something that can't be shipped, says Shopify… */
  localOnly: boolean;
  /** …which only says so to an app with a Storefront token. */
  shippingKnown: boolean;
  /** Can all of it be shipped, says the delivery app; null = not answered. */
  appShips: boolean | null;
  /** The app's open days for the checked ZIP and for the pickup places; null = not answered. */
  appDelivery: DeliveryDay[] | null;
  appPickup: DeliveryDay[] | null;
  /** The fee's and the tip's products; null = not looked up yet. */
  extras: Extras | null;
  /** How much of each is in the basket: the fee once or not at all, the tip in dollars. */
  feeInBasket: number;
  tip: number;
  /** The fee couldn't be put in the basket (or taken out). */
  feeFailed: boolean;
  /** Asking whether a ZIP is served. */
  checking: boolean;
  error: string;
}

/** What still has to be chosen before checkout ('' = nothing). */
export type Needs = 'address' | 'none' | 'day' | '';

export function hasPickup(state: DeliveryState): boolean {
  if (state.app) return state.app.methods.includes('PICKUP') && state.app.pickupLocations.length > 0;
  return pickupSlots(state.rules).length > 0;
}

/** Every basket says where it is going before checkout: delivery, pickup or shipping. */
export const needsDelivery = (state: DeliveryState) => !!state.lines && state.rules.slots.length > 0;

/** Can everything in the basket go by post? null: nobody could say. */
export function canShip(state: DeliveryState): boolean | null {
  if (state.localOnly) return false;
  return state.appShips ?? (state.shippingKnown ? true : null);
}

/** Not enough to say where it is: too few digits for a ZIP code, or a town we only partly deliver to. */
export function needsZip(state: DeliveryState): boolean {
  const { query, zip } = state.choice;
  return /^\d{1,4}$/.test(query.replace(/[\s-]/g, '')) || (!zip && isPartTown(query));
}

/** An address we don't drive to. */
const outside = (state: DeliveryState) =>
  state.choice.method !== 'pickup' && state.choice.eligible === false && !needsZip(state) && !!state.lines;

/** It goes by post: outside the delivery areas, with nothing in it that can't be shipped. */
export const shipping = (state: DeliveryState) => outside(state) && canShip(state) === true;

/** …and it might, if only someone could say whether it can be shipped. */
export const shippingUnknown = (state: DeliveryState) => outside(state) && canShip(state) === null;

/** The days on offer for the chosen way: delivery days for a served address, or pickup days. */
export function offeredDays(state: DeliveryState, now: Date, limit = 6): DeliveryDay[] {
  const pickup = state.choice.method === 'pickup';
  if (!pickup && state.choice.eligible !== true) return [];
  const { rules, limits, orderRules } = state;
  const fromApp = state.app ? (pickup ? state.appPickup : state.appDelivery) : null;
  if (fromApp) return openAppDays(rules, fromApp, { limits, orderRules, now }).slice(0, limit);
  return upcoming(rules, { area: state.choice.area, pickup, limits, orderRules, mode: state.mode, now, limit });
}

export function chosenDay(state: DeliveryState, now: Date): DeliveryDay | null {
  const date = state.choice.date;
  return date ? (offeredDays(state, now, 6).find((d) => d.iso === date) ?? null) : null;
}

export function needs(state: DeliveryState, now: Date): Needs {
  if (shipping(state)) return '';
  if (state.choice.method !== 'pickup' && state.choice.eligible !== true) return 'address';
  if (!offeredDays(state, now, 1).length) return 'none';
  return chosenDay(state, now) ? '' : 'day';
}

// ─── The fee and the tip ────────────────────────────────────────────────────

/** This address pays the outside delivery zone fee. (No such product in the shop: no fee.) */
export const feeHere = (state: DeliveryState) =>
  state.choice.eligible === true && paysFee(state.choice.area) && state.extras?.fee !== null;

/** The basket should hold the fee. */
export const feeWanted = (state: DeliveryState) => feeHere(state) && state.choice.method !== 'pickup' && !!state.lines;

export const feeSettled = (state: DeliveryState) => state.feeInBasket === (feeWanted(state) ? 1 : 0);

/** No driver goes out, so nobody to tip: pickup, shipping, or nothing in the basket. */
export const noDriver = (state: DeliveryState) => state.choice.method === 'pickup' || shipping(state) || !state.lines;

export const canCheckout = (state: DeliveryState, now: Date) =>
  !needsDelivery(state) || (needs(state, now) === '' && feeSettled(state));
