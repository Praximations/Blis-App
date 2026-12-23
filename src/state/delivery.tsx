// The delivery choice: where to (a ZIP code in a delivery area, a pickup
// place, or an address outside the areas, which is shipped to) and which
// day. With it go the two lines that follow from it: the outside delivery
// zone fee, and the driver tip.
// It follows the website's basket (Blis repo, assets/blis-theme.js,
// createDeliveryStore): the Blis Delivery app answers the open days when it
// can be reached, the rules on the phone otherwise; the choice is written
// to the cart as attributes, which is how it reaches the order.

import { createContext, useContext, useEffect, useMemo, useSyncExternalStore, type ReactNode } from 'react';

import * as app from '@/delivery/app';
import {
  attributesMatch,
  cutoffMode,
  dayLimits,
  deliveryAttributes,
  lineRefs,
  localOnlyLines,
  mergeAttributes,
  orderRules,
  shippingKnown,
} from '@/delivery/basket';
import { BUNDLED_RULES } from '@/delivery/bundled-rules';
import {
  dayFromApp,
  deliveryDaysText,
  limitText,
  matchArea,
  orderRulesText,
  pickupSlots,
  slotsFor,
} from '@/delivery/days';
import { extraLine, FEE_HANDLE, MAX_TIP, TIP_HANDLE } from '@/delivery/extras';
import { cachedRules, fetchPublishedRules } from '@/delivery/rules';
import * as select from '@/delivery/select';
import type { DeliveryState } from '@/delivery/select';
import {
  EMPTY_CHOICE,
  type DeliveryChoice,
  type DeliveryDay,
} from '@/delivery/types';
import { formatMoney } from '@/lib/money';
import { keys, readJSON, writeJSON } from '@/lib/storage';
import { getExtras } from '@/shopify/extras';
import type { Cart } from '@/shopify/types';

import type { CartStore } from './cart';

interface Saved {
  choice: DeliveryChoice;
  hold: string | null;
}

const MESSAGES = {
  save: 'We could not save your delivery date. Please try checkout again.',
  full: 'That day just filled up. Please choose another.',
  gone: 'That day is no longer available. Please choose again.',
  tip: 'The tip could not be changed. Please try again.',
};

/** Can everything in the basket be shipped, by the app's answer? */
const ships = (answer: app.AppAvailability) => answer.localOnly.length === 0 && answer.methods.includes('SHIPPING');

/** How often the delivery app is looked for again while it doesn't answer. */
const APP_RETRY_MS = 5 * 60_000;

type Listener = () => void;

export class DeliveryStore {
  private state: DeliveryState = {
    ready: false,
    rules: BUNDLED_RULES,
    app: null,
    choice: EMPTY_CHOICE,
    hold: null,
    lines: '',
    limits: [],
    orderRules: [],
    mode: 'general',
    localOnly: false,
    shippingKnown: false,
    appShips: null,
    appDelivery: null,
    appPickup: null,
    extras: null,
    feeInBasket: 0,
    tip: 0,
    feeFailed: false,
    checking: false,
    error: '',
  };
  private listeners = new Set<Listener>();
  private started = false;
  private appAskedAt = 0;
  private appSeq = 0;
  /** The question to the app on its way, so checkout can wait for the answer. */
  private asking: Promise<void> | null = null;
  private settling: Promise<void> | null = null;
  private holdKey = '';
  private holdPending: Promise<void> | null = null;
  private syncVersion = 0;
  /** The cart last looked at, so the same cart isn't acted on twice. */
  private lastCart: Cart | null = null;

  constructor(
    private readonly cart: CartStore,
    private readonly now: () => Date = () => new Date(),
  ) {}

  subscribe = (listener: Listener) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  getState = () => this.state;

  private set(patch: Partial<DeliveryState>) {
    this.state = { ...this.state, ...patch };
    this.listeners.forEach((listener) => listener());
  }

  private persist() {
    void writeJSON(keys.delivery, { choice: this.state.choice, hold: this.state.hold } satisfies Saved);
  }

  private setChoice(patch: Partial<DeliveryChoice>, more: Partial<DeliveryState> = {}) {
    this.set({ ...more, choice: { ...this.state.choice, ...patch } });
    this.persist();
  }

  // ─── Start ────────────────────────────────────────────────────────────────

  start() {
    if (this.started) return;
    this.started = true;
    void (async () => {
      const [saved, rules] = await Promise.all([readJSON<Saved>(keys.delivery), cachedRules()]);
      const choice = saved?.choice && typeof saved.choice === 'object' ? { ...EMPTY_CHOICE, ...saved.choice } : EMPTY_CHOICE;
      this.set({ ready: true, rules, choice, hold: typeof saved?.hold === 'string' ? saved.hold : null });
      this.setBasket(this.cart.getState().cart);
      this.cart.subscribe(() => this.setBasket(this.cart.getState().cart));

      void fetchPublishedRules().then((published) => {
        if (!published) return;
        this.set({ rules: published });
        this.recheck();
      });
      void this.findApp();
      void this.findExtras();
    })();
  }

  /** Looks up the fee's and the tip's products, once. */
  private async findExtras() {
    if (this.state.extras) return;
    const extras = await getExtras().catch(() => null);
    if (!extras) return;
    this.set({ extras });
    void this.settleExtras();
  }

  /** Looks for the delivery app (again, when it didn't answer a while ago). */
  async findApp(force = false) {
    if (this.state.app && !force) return;
    if (!force && Date.now() - this.appAskedAt < APP_RETRY_MS) return;
    this.appAskedAt = Date.now();
    const found = await app.fetchAppConfig();
    if (!found && !this.state.app) return;
    this.set({ app: found });
    if (found) void this.refreshApp();
  }

  // ─── What is on offer (see delivery/select.ts) ────────────────────────────

  get hasPickup(): boolean {
    return select.hasPickup(this.state);
  }

  get needsDelivery(): boolean {
    return select.needsDelivery(this.state);
  }

  days(limit = 6): DeliveryDay[] {
    return select.offeredDays(this.state, this.now(), limit);
  }

  chosenDay(): DeliveryDay | null {
    return select.chosenDay(this.state, this.now());
  }

  needs(): select.Needs {
    return select.needs(this.state, this.now());
  }

  get canCheckout(): boolean {
    return select.canCheckout(this.state, this.now());
  }

  // ─── The basket ───────────────────────────────────────────────────────────

  /** Called whenever the basket changes. */
  setBasket(cart: Cart | null) {
    if (!this.state.ready || cart === this.lastCart) return;
    this.lastCart = cart;
    const s = this.state;
    const lines = lineRefs(cart);
    const limits = dayLimits(cart, s.rules.dayTagPrefix);
    const mode = cutoffMode(cart, s.rules.ownCutoffMatch);
    const patch = {
      lines,
      limits,
      mode,
      orderRules: orderRules(cart),
      localOnly: localOnlyLines(cart).length > 0,
      shippingKnown: shippingKnown(cart),
    };
    const linesChanged = lines !== s.lines;
    const changed = (Object.keys(patch) as (keyof typeof patch)[]).some((k) => JSON.stringify(patch[k]) !== JSON.stringify(s[k]));
    const feeInBasket = extraLine(cart, FEE_HANDLE)?.quantity ?? 0;
    const tip = extraLine(cart, TIP_HANDLE)?.quantity ?? 0;
    if (changed || feeInBasket !== s.feeInBasket || tip !== s.tip) {
      // (What the app said about the lines before stands until it answers for these.)
      this.set({ ...patch, feeInBasket, tip, appShips: lines ? s.appShips : null });
    }
    if (linesChanged) void this.refreshApp();

    if (!cart) return;
    void this.settleExtras();
    if (!this.needsDelivery) {
      // Nothing left that is going anywhere: take the choice off the cart.
      const none = deliveryAttributes(null, s.choice, null);
      if (!attributesMatch(cart.attributes, none)) void this.syncCart();
      return;
    }
    if (changed && this.ensureDate()) void this.syncCart();
    else if (changed) {
      void this.syncCart();
      void this.holdChoice();
    }
  }

  // ─── The fee and the tip ──────────────────────────────────────────────────

  /**
   * Puts the outside delivery zone fee in the basket or takes it out, and
   * takes the tip out where no driver goes. Checkout waits for it. One at a
   * time, and again if the choice changed meanwhile.
   */
  settleExtras(): Promise<void> {
    this.settling ??= this.settleNow().finally(() => {
      this.settling = null;
    });
    return this.settling;
  }

  private async settleNow() {
    for (let again = 0; again < 5; again++) {
      const s = this.state;
      const fee = select.feeWanted(s) ? 1 : 0;
      const dropTip = s.tip > 0 && select.noDriver(s);
      if (fee === s.feeInBasket && !dropTip) {
        if (s.feeFailed) this.set({ feeFailed: false });
        return;
      }
      try {
        if (dropTip) await this.cart.setExtra(TIP_HANDLE, 0);
        if (fee !== s.feeInBasket) {
          // (Looked up when the app opened, unless that failed.)
          if (fee && !this.state.extras) this.set({ extras: await getExtras() });
          const product = this.state.extras?.fee;
          if (fee && !product) continue; // The shop has no such fee: feeWanted says so now.
          const cart = await this.cart.setExtra(FEE_HANDLE, fee, product?.variantId);
          if (cart && (extraLine(cart, FEE_HANDLE)?.quantity ?? 0) !== fee) throw new Error('The fee was not saved');
        }
      } catch {
        this.set({ feeFailed: true });
        return;
      }
    }
  }

  /** "Tip your driver", in whole dollars; 0 takes it out. Answers whether it was saved. */
  async setTip(dollars: number): Promise<boolean> {
    const amount = Math.max(0, Math.min(MAX_TIP, Math.round(dollars) || 0));
    try {
      await this.cart.setExtra(TIP_HANDLE, amount, this.state.extras?.tip?.variantId);
      return true;
    } catch {
      this.set({ error: MESSAGES.tip });
      return false;
    }
  }

  // ─── The delivery app ─────────────────────────────────────────────────────

  /**
   * Asks the app for the open days of the ZIP code and of each pickup
   * place, for this basket (its product rules, capacity and closed days),
   * and whether it can be shipped. Until it answers, the days come from the
   * rules.
   */
  refreshApp(): Promise<void> {
    const asking = this.askApp().finally(() => {
      if (this.asking === asking) this.asking = null;
    });
    this.asking = asking;
    return asking;
  }

  private async askApp() {
    const config = this.state.app;
    if (!config) return;
    const seq = ++this.appSeq;
    const { choice, lines, rules } = this.state;
    // (Also for an address it turned down before: the areas may have grown.)
    const zip = choice.zip;
    const places = config.pickupLocations;

    const [delivery, pickups] = await Promise.all([
      // Without a ZIP the answer still says which lines can't be shipped.
      lines || zip ? app.fetchAvailability({ zip }, lines) : Promise.resolve(null),
      Promise.all(places.map((place) => app.fetchAvailability({ location: place.id }, lines))),
    ]);
    if (seq !== this.appSeq) return;

    const patch: Partial<DeliveryState> = {};
    const answer = delivery ?? pickups.find((p) => !!p) ?? null;
    patch.appShips = answer && lines ? ships(answer) : null;

    if (zip && delivery?.delivery) {
      const { eligible, zone } = delivery.delivery;
      patch.appDelivery = eligible ? this.appDays(delivery.delivery.dates) : [];
      if (!eligible && choice.eligible !== false) patch.choice = { ...this.state.choice, eligible: false, area: null, date: null };
      else if (eligible && (choice.eligible !== true || (zone && zone.name !== choice.area))) {
        patch.choice = { ...this.state.choice, eligible: true, area: zone?.name ?? choice.area };
      }
    } else if (!zip) {
      patch.appDelivery = null;
    }

    const answered = pickups.filter((p): p is app.AppAvailability => !!p?.pickup?.location);
    if (answered.length) {
      const days: DeliveryDay[] = [];
      for (const p of answered) {
        const place = p.pickup!.location!;
        const details = [place.hours, place.address].filter(Boolean).join(' · ');
        for (const d of p.pickup!.dates) {
          const day = dayFromApp(rules, d, true, { id: place.id, name: place.name, details });
          if (day) days.push(day);
        }
      }
      days.sort((a, b) => a.iso.localeCompare(b.iso));
      patch.appPickup = days;
    } else if (!places.length) {
      patch.appPickup = null;
    }

    const wasShipping = select.shipping(this.state);
    this.set(patch);
    if (patch.choice) this.persist();
    void this.settleExtras();
    if (this.ensureDate() || patch.choice || wasShipping !== select.shipping(this.state)) void this.syncCart();
    else void this.holdChoice();
  }

  private appDays = (dates: app.AppDate[]) =>
    dates.map((d) => dayFromApp(this.state.rules, d, false, null)).filter((d): d is DeliveryDay => !!d);

  /** Reserves the chosen day with the app for 15 minutes, so two customers can't both take the last place. */
  holdChoice(): Promise<void> {
    const s = this.state;
    if (!s.app || !this.needsDelivery) return Promise.resolve();
    const day = this.chosenDay();
    if (!day) return Promise.resolve();
    if ((!day.pickup && !s.choice.zip) || (day.pickup && !day.locationId)) return Promise.resolve();

    const method = day.pickup ? 'PICKUP' : 'DELIVERY';
    const key = [method, day.iso, day.pickup ? day.locationId : s.choice.zip, s.lines].join('|');
    if (key === this.holdKey) return this.holdPending ?? Promise.resolve();
    this.holdKey = key;

    this.holdPending = app
      .placeHold({
        method,
        date: day.iso,
        zip: s.choice.zip,
        location: day.locationId,
        lines: s.lines,
        previous: s.hold,
      })
      .then(async (result) => {
        if (key !== this.holdKey) return;
        if (result.ok) {
          this.set({ hold: result.token });
          this.persist();
          await this.syncCart();
        } else if (result.reason === 'no-window') {
          // The day stands, unheld; the order arrives with it.
          if (this.state.hold) this.set({ hold: null });
          this.persist();
        } else if (result.reason !== 'unreachable') {
          // Filled up or closed since the days were shown, or no longer served.
          this.holdKey = '';
          this.setChoice({ date: null }, { hold: null });
          void this.refreshApp();
          await this.syncCart();
          this.set({ error: result.reason === 'full' ? MESSAGES.full : MESSAGES.gone });
        } else {
          // The app didn't answer: checkout tries once more, and the order is checked when it arrives.
          this.holdKey = '';
        }
      });
    return this.holdPending;
  }

  private releaseHold() {
    const token = this.state.hold;
    this.holdKey = '';
    if (!token) return;
    this.set({ hold: null });
    if (this.state.app) void app.releaseHold(token);
  }

  // ─── Choosing ─────────────────────────────────────────────────────────────

  /**
   * Checks a ZIP code or a town. Answers true (served), false (not served)
   * or null (nothing to check).
   */
  async check(query: string): Promise<boolean | null> {
    const typed = query.trim();
    const local = matchArea(this.state.rules, typed);
    this.releaseHold();
    if (!local) {
      this.setChoice({ query: typed, area: null, zip: null, eligible: null, date: null }, { appDelivery: null, error: '' });
      void this.syncCart();
      return null;
    }

    let area = local.area;
    let eligible = !!area && slotsFor(this.state.rules, area).length > 0;
    let appDelivery: DeliveryDay[] | null = null;
    let appShips = this.state.appShips;

    // With the app connected, it decides whether the ZIP is served.
    if (this.state.app && local.zip) {
      this.set({ checking: true });
      const seq = ++this.appSeq;
      const answer = await app.fetchAvailability({ zip: local.zip }, this.state.lines);
      if (seq !== this.appSeq) return null;
      if (answer?.delivery) {
        eligible = answer.delivery.eligible;
        area = answer.delivery.zone?.name ?? area;
        appDelivery = eligible ? this.appDays(answer.delivery.dates) : [];
      }
      // (This question took the place of any that was on its way.)
      appShips = answer && this.state.lines ? ships(answer) : null;
    }

    this.setChoice(
      { query: typed, area: eligible ? area : null, zip: local.zip, eligible, date: null },
      { appDelivery, appShips, checking: false, error: '' },
    );
    void this.settleExtras();
    void this.syncCart();
    return eligible;
  }

  /** The rules changed under a saved choice: is the address still served? */
  private recheck() {
    const { choice, rules } = this.state;
    if (!choice.query || this.state.app) return;
    const local = matchArea(rules, choice.query);
    const area = local?.area ?? null;
    const eligible = !!area && slotsFor(rules, area).length > 0;
    if (eligible === choice.eligible && area === choice.area) {
      if (this.ensureDate()) void this.syncCart();
      return;
    }
    this.setChoice({ area, zip: local?.zip ?? null, eligible, date: null });
    void this.settleExtras();
    void this.syncCart();
  }

  /** "Try again", when nobody could say whether the basket can be shipped. */
  async askAgain() {
    this.set({ checking: true });
    if (this.state.app) await this.refreshApp();
    else await this.findApp(true);
    await this.asking;
    this.set({ checking: false });
  }

  /** Forgets the address. */
  reset() {
    this.releaseHold();
    this.setChoice({ query: '', area: null, zip: null, eligible: null, date: null }, { appDelivery: null, error: '' });
    void this.settleExtras();
    void this.syncCart();
  }

  chooseMethod(method: 'delivery' | 'pickup') {
    if (method === this.state.choice.method) return;
    if (method === 'pickup' && !this.hasPickup) return;
    this.releaseHold();
    this.setChoice({ method, date: null }, { error: '' });
    void this.settleExtras();
    void this.syncCart();
  }

  chooseDate(iso: string | null) {
    this.setChoice({ date: iso }, { error: '' });
    this.ensureDate();
    void this.syncCart();
    void this.holdChoice();
  }

  /**
   * Keeps the choice valid without choosing for the customer: a day that is
   * past its cut-off or no longer offered is cleared. Answers whether
   * something changed.
   */
  ensureDate(): boolean {
    const { choice } = this.state;
    if (!choice.date) return false;
    if (this.chosenDay()) return false;
    this.releaseHold();
    this.setChoice({ date: null });
    return true;
  }

  // ─── The cart ─────────────────────────────────────────────────────────────

  /** Writes the choice to the cart's attributes, so it reaches the order. */
  async syncCart(): Promise<boolean> {
    const version = ++this.syncVersion;
    const day = this.needsDelivery ? this.chosenDay() : null;
    const attributes = deliveryAttributes(day, this.state.choice, this.state.hold, this.needsDelivery && select.shipping(this.state));
    try {
      await this.cart.setAttributes((cart) =>
        attributesMatch(cart.attributes, attributes) ? null : mergeAttributes(cart.attributes, attributes),
      );
      return true;
    } catch {
      if (version === this.syncVersion) this.set({ error: MESSAGES.save });
      return false;
    }
  }

  /** Before checkout: the fee, the hold and the attributes are on the cart, and the choice is still good. */
  async prepareCheckout(): Promise<boolean> {
    // The basket may have changed a moment ago: can it still be shipped, is its day still open?
    await this.asking;
    await this.settleExtras();
    if (!this.needsDelivery) return true;
    this.ensureDate();
    if (this.needs() !== '') return false;
    await this.holdChoice();
    if (this.needs() !== '') return false;
    const saved = await this.syncCart();
    return saved && this.canCheckout;
  }

  /** After an order: the address stays, the day is for the next basket to choose. */
  afterOrder() {
    this.holdKey = '';
    this.setChoice({ date: null }, { hold: null, error: '', appDelivery: null, appPickup: null });
  }

  dismissError() {
    if (this.state.error) this.set({ error: '' });
  }

  /**
   * Called when the basket comes into view: time has passed, so a day may
   * have closed, and the delivery app may have come back.
   */
  refresh() {
    if (!this.state.ready) return;
    if (this.ensureDate()) void this.syncCart();
    else this.set({});
    void this.findApp();
    void this.findExtras();
    void this.settleExtras();
  }
}

// ─── React ──────────────────────────────────────────────────────────────────

const DeliveryContext = createContext<DeliveryStore | null>(null);

export function DeliveryProvider({ store, children }: { store: DeliveryStore; children: ReactNode }) {
  useEffect(() => {
    store.start();
  }, [store]);
  return <DeliveryContext.Provider value={store}>{children}</DeliveryContext.Provider>;
}

/** The delivery choice, with everything the basket card and the product page show. */
export function useDelivery() {
  const store = useContext(DeliveryContext);
  if (!store) throw new Error('useDelivery needs a DeliveryProvider above it');
  const state = useSyncExternalStore(store.subscribe, store.getState, store.getState);

  // Everything below is worked out from this one snapshot of the state.
  return useMemo(() => {
    const now = new Date();
    const days = select.offeredDays(state, now, 6);
    const day = state.choice.date ? (days.find((d) => d.iso === state.choice.date) ?? null) : null;
    const pickupSlot = pickupSlots(state.rules)[0];
    const appPlace = state.app?.pickupLocations[0];
    const pickupDay = state.choice.method === 'pickup' ? day : null;
    return {
      ...state,
      store,
      needsDelivery: select.needsDelivery(state),
      hasPickup: select.hasPickup(state),
      days,
      day,
      needs: select.needs(state, now),
      canCheckout: select.canCheckout(state, now),
      /** It goes by post… */
      shipping: select.shipping(state),
      /** …or would, but nobody could say whether it can be shipped. */
      shippingUnknown: select.shippingUnknown(state),
      needsZip: select.needsZip(state),
      /** "$15", for an address that pays the outside delivery zone fee. */
      fee: select.feeHere(state) && state.extras?.fee ? formatMoney(state.extras.fee.price) : '',
      /** A driver goes out, so there is someone to tip. */
      canTip: !!state.extras?.tip && !select.noDriver(state) && (state.choice.eligible === true || state.tip > 0),
      /** "Guernsey Raw Milk is available on Sundays only. Order Country Bread 3 days ahead." */
      limitNote: [limitText(state.limits), orderRulesText(state.orderRules)].filter(Boolean).join(' '),
      /** "Wednesdays, Fridays and Sundays" */
      deliveryDays: deliveryDaysText(state.rules),
      /** The pickup place for the chosen (or first) pickup day. */
      pickupPlace: pickupDay
        ? { name: pickupDay.location || 'Pickup', details: pickupDay.details }
        : appPlace
          ? { name: appPlace.name, details: [appPlace.hours, appPlace.address].filter(Boolean).join(' · ') }
          : pickupSlot
            ? { name: pickupSlot.location || 'Pickup', details: pickupSlot.details }
            : null,
      /** "Saturdays": when pickup is open. */
      pickupDays: [...new Set(pickupSlots(state.rules).map((s) => `${s.day.charAt(0).toUpperCase()}${s.day.slice(1)}s`))].join(', '),
    };
  }, [state, store]);
}
