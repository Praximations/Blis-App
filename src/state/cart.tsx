// The basket. Shopify holds it; the phone remembers its id. Changes go to
// Shopify one after another (so an older change can't overwrite a newer
// one) and the screen shows Shopify's answer.

import { createContext, useContext, useEffect, useMemo, useSyncExternalStore, type ReactNode } from 'react';
import { Platform } from 'react-native';

import { extraLine, itemCount, itemLines, type ExtraHandle } from '@/delivery/extras';
import { keys, readJSON, writeJSON } from '@/lib/storage';
import * as api from '@/shopify/cart';
import { StorefrontError } from '@/shopify/storefront';
import type { Cart, CartLine } from '@/shopify/types';

export interface CartState {
  /** false until the saved basket has been looked up. */
  ready: boolean;
  cart: Cart | null;
  /** Changes on their way to Shopify. */
  pending: number;
  error: string | null;
  /** The last thing put in the basket, for the "Added to basket" note. */
  added: { title: string; at: number } | null;
}

type Listener = () => void;

/**
 * Goes on every basket made here, and so on its order: "Additional details"
 * in the Shopify admin then tells an app order from a website order. The
 * underscore keeps it out of sight at checkout.
 */
const SOURCE = [{ key: '_source', value: `Blis Farms app (${Platform.OS})` }];

/** The website's name for the number (blis-theme.js, keepMobile). */
const MOBILE = 'Mobile';

/** The basket without lines of quantity 0 (what a sold-out product leaves behind). */
function withoutEmptyLines(cart: Cart): Cart {
  const nodes = cart.lines.nodes.filter((line) => line.quantity > 0);
  return nodes.length === cart.lines.nodes.length ? cart : { ...cart, lines: { nodes } };
}

export class CartStore {
  private state: CartState = { ready: false, cart: null, pending: 0, error: null, added: null };
  private listeners = new Set<Listener>();
  private queue: Promise<unknown> = Promise.resolve();
  private started = false;
  /** The signed-in customer's token, so checkout knows who is ordering. */
  private buyerToken: string | null = null;
  /** The mobile number given when joining, for delivery texts. */
  private mobile: string | null = null;

  subscribe = (listener: Listener) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  getState = () => this.state;

  private set(patch: Partial<CartState>) {
    this.state = { ...this.state, ...patch };
    this.listeners.forEach((listener) => listener());
  }

  /** What a new basket starts with. */
  private firstAttributes = () => (this.mobile ? [...SOURCE, { key: MOBILE, value: this.mobile }] : SOURCE);

  /**
   * Shopify's sign-in can't store a phone number, so the one given when
   * joining travels on the basket, as on the website, and arrives with the
   * order as "Mobile". null takes it off again.
   */
  async setMobile(phone: string | null): Promise<void> {
    if (phone === this.mobile) return;
    this.mobile = phone;
    await writeJSON(keys.mobile, phone);
    await this.setAttributes((cart) => {
      const others = cart.attributes.filter((a) => a.key !== MOBILE && a.value).map((a) => ({ key: a.key, value: a.value as string }));
      return phone ? [...others, { key: MOBILE, value: phone }] : others;
    }).catch(() => undefined);
  }

  private async remember(cart: Cart | null) {
    await writeJSON(keys.cartId, cart ? cart.id : null);
  }

  /**
   * Runs one change after the ones before it. `quiet`: the app's own
   * housekeeping, which neither wipes a remark the customer should read nor
   * makes one; whoever asked for it says what went wrong.
   */
  private run<T>(change: () => Promise<T>, quiet = false): Promise<T> {
    this.set(quiet ? { pending: this.state.pending + 1 } : { pending: this.state.pending + 1, error: null });
    const result = this.queue.then(change);
    this.queue = result.catch(() => undefined);
    return result
      .catch((error: unknown) => {
        const message =
          error instanceof StorefrontError ? error.message : "The basket couldn't be updated. Please try again.";
        if (!quiet) this.set({ error: message });
        throw error;
      })
      .finally(() => this.set({ pending: Math.max(0, this.state.pending - 1) }));
  }

  private async apply(cart: Cart) {
    const kept = withoutEmptyLines(cart);
    this.set({ cart: kept });
    await this.remember(kept);
    return kept;
  }

  /**
   * Tidies what Shopify answered. A product that sold out leaves a line of
   * quantity 0 behind, and Shopify repeats its remark about it on every
   * later change: the line is taken out, and only the remarks about the
   * lines this change touched are kept, in the basket's own words.
   */
  private async settle(cart: Cart, touched: (line: CartLine) => boolean): Promise<{ cart: Cart; remark: string | null }> {
    const lines = cart.lines.nodes;
    const remarks: string[] = [];
    for (const warning of api.warningsFor(cart)) {
      const line = lines.find((l) => l.id === warning.target);
      if (!line || !touched(line)) continue;
      const title = line.merchandise.product.title;
      const remark =
        warning.code === 'MERCHANDISE_OUT_OF_STOCK' || line.quantity <= 0
          ? `${title} is sold out.`
          : warning.code === 'MERCHANDISE_NOT_ENOUGH_STOCK'
            ? `Only ${line.quantity} of ${title} ${line.quantity === 1 ? 'is' : 'are'} available.`
            : warning.message.replace(/\bcart\b/g, 'basket');
      if (!remarks.includes(remark)) remarks.push(remark);
    }
    const empty = lines.filter((l) => l.quantity <= 0).map((l) => l.id);
    const tidy = empty.length ? await api.removeLines(cart.id, empty).catch(() => cart) : cart;
    return { cart: withoutEmptyLines(tidy), remark: remarks.join(' ') || null };
  }

  /** Looks up the basket saved on the phone. */
  start() {
    if (this.started) return;
    this.started = true;
    this.queue = this.queue
      .then(async () => {
        const [id, mobile] = await Promise.all([readJSON<string>(keys.cartId), readJSON<string>(keys.mobile)]);
        if (typeof mobile === 'string' && mobile) this.mobile ??= mobile;
        if (!id) return;
        const cart = await api.fetchCart(id);
        if (cart) this.set({ cart: (await this.settle(cart, () => false)).cart });
        else await this.remember(null);
      })
      .catch(() => undefined)
      .then(() => this.set({ ready: true }));
  }

  /** Reads the basket again. null means it is gone: the order was placed, or it expired. */
  refresh(): Promise<Cart | null> {
    return this.run(async () => {
      const id = this.state.cart?.id;
      if (!id) return null;
      const read = await api.fetchCart(id);
      const cart = read ? (await this.settle(read, () => false)).cart : null;
      this.set({ cart });
      await this.remember(cart);
      return cart;
    });
  }

  add(merchandiseId: string, quantity = 1, title = '', attributes?: api.AttributeInput[]): Promise<Cart> {
    return this.run(async () => {
      const line = { merchandiseId, quantity, ...(attributes?.length ? { attributes } : {}) };
      const current = this.state.cart;
      const inBasket = (cart: Cart | null) =>
        (cart?.lines.nodes ?? []).filter((l) => l.merchandise.id === merchandiseId).reduce((sum, l) => sum + l.quantity, 0);
      const before = inBasket(current);

      const answer = current ? await api.addLines(current.id, [line]) : await api.createCart([line], this.firstAttributes());
      const settled = await this.settle(answer, (l) => l.merchandise.id === merchandiseId);
      let cart = settled.cart;
      if (inBasket(cart) <= before) {
        // Nothing went in: it sold out since the page was read, or the basket
        // already holds all there is. A basket made just for it isn't kept.
        if (current) await this.apply(cart);
        throw new StorefrontError(settled.remark ?? "That couldn't be added to your basket. Please try again.", 200, 'NOT_ADDED');
      }
      if (!current && this.buyerToken) cart = withoutEmptyLines(await api.setBuyer(cart.id, this.buyerToken).catch(() => cart));
      this.set({ added: { title, at: Date.now() } });
      await this.apply(cart);
      // Fewer went in than were asked for.
      if (settled.remark) this.set({ error: settled.remark });
      return cart;
    });
  }

  /** Puts several things in the basket at once ("Order again"). What is sold out is said, the rest goes in. */
  addMany(lines: { merchandiseId: string; quantity: number }[]): Promise<Cart | null> {
    return this.run(async () => {
      if (!lines.length) return this.state.cart;
      const current = this.state.cart;
      const wanted = new Set(lines.map((l) => l.merchandiseId));
      const answer = current ? await api.addLines(current.id, lines) : await api.createCart(lines, this.firstAttributes());
      const settled = await this.settle(answer, (l) => wanted.has(l.merchandise.id));
      const cart = await this.apply(settled.cart);
      if (settled.remark) this.set({ error: settled.remark });
      return cart;
    });
  }

  setQuantity(lineId: string, quantity: number): Promise<Cart | null> {
    // Shown at once; Shopify's answer follows.
    const current = this.state.cart;
    if (current) {
      const nodes = current.lines.nodes
        .map((line) => (line.id === lineId ? { ...line, quantity } : line))
        .filter((line) => line.quantity > 0);
      this.set({
        cart: { ...current, lines: { nodes }, totalQuantity: nodes.reduce((sum, line) => sum + line.quantity, 0) },
      });
    }
    return this.run(async () => {
      const id = this.state.cart?.id;
      if (!id) return null;
      try {
        const answer =
          quantity > 0 ? await api.updateLines(id, [{ id: lineId, quantity }]) : await api.removeLines(id, [lineId]);
        const settled = await this.settle(answer, (l) => l.id === lineId);
        const cart = await this.apply(settled.cart);
        // The shop has fewer than were asked for.
        if (settled.remark) this.set({ error: settled.remark });
        return cart;
      } catch (error) {
        // Put back what Shopify has.
        const cart = await api.fetchCart(id).catch(() => null);
        if (cart) this.set({ cart });
        throw error;
      }
    });
  }

  remove(lineId: string) {
    return this.setQuantity(lineId, 0);
  }

  /** Replaces the cart's attributes (see delivery/basket.ts: mergeAttributes). */
  setAttributes(build: (cart: Cart) => { key: string; value: string }[] | null): Promise<Cart | null> {
    return this.run(async () => {
      const current = this.state.cart;
      if (!current) return null;
      const attributes = build(current);
      if (!attributes) return current;
      return this.apply(await api.setAttributes(current.id, attributes));
    }, true);
  }

  /**
   * How much of an extra the basket holds: the tip in dollars, or the
   * outside delivery zone fee once (delivery/extras.ts). 0 takes it out.
   */
  setExtra(handle: ExtraHandle, quantity: number, variantId?: string): Promise<Cart | null> {
    return this.run(async () => {
      const current = this.state.cart;
      if (!current) return null;
      const line = extraLine(current, handle);
      if ((line?.quantity ?? 0) === quantity) return current;
      let answer: Cart;
      if (line) {
        answer = quantity > 0 ? await api.updateLines(current.id, [{ id: line.id, quantity }]) : await api.removeLines(current.id, [line.id]);
      } else {
        if (!variantId) return current;
        answer = await api.addLines(current.id, [{ merchandiseId: variantId, quantity }]);
      }
      return this.apply((await this.settle(answer, () => false)).cart);
    }, true);
  }

  setNote(note: string): Promise<Cart | null> {
    return this.run(async () => {
      const id = this.state.cart?.id;
      return id ? this.apply(await api.setNote(id, note)) : null;
    });
  }

  /** Applies a discount code; answers whether Shopify accepted it. */
  applyDiscount(code: string): Promise<boolean> {
    return this.run(async () => {
      const current = this.state.cart;
      const wanted = code.trim();
      if (!current || !wanted) return false;
      const codes = [...new Set([...current.discountCodes.map((d) => d.code), wanted])];
      const cart = await this.apply(await api.setDiscountCodes(current.id, codes));
      const applied = cart.discountCodes.some((d) => d.code.toLowerCase() === wanted.toLowerCase() && d.applicable);
      if (!applied) {
        // Leave no dead code on the basket.
        const kept = cart.discountCodes.filter((d) => d.applicable).map((d) => d.code);
        await this.apply(await api.setDiscountCodes(cart.id, kept));
      }
      return applied;
    });
  }

  removeDiscount(code: string): Promise<Cart | null> {
    return this.run(async () => {
      const current = this.state.cart;
      if (!current) return null;
      const codes = current.discountCodes.map((d) => d.code).filter((c) => c !== code);
      return this.apply(await api.setDiscountCodes(current.id, codes));
    });
  }

  /** Called on sign-in and sign-out, so checkout starts signed in (or not). */
  setBuyer(token: string | null): Promise<void> {
    this.buyerToken = token;
    return this.run(async () => {
      const id = this.state.cart?.id;
      if (!id) return;
      await this.apply(await api.setBuyer(id, token));
    }).catch(() => undefined);
  }

  /** Forgets the basket (after an order). */
  async clear() {
    this.set({ cart: null, error: null, added: null });
    await this.remember(null);
  }

  dismissError() {
    if (this.state.error) this.set({ error: null });
  }
}

const CartContext = createContext<CartStore | null>(null);

export function CartProvider({ store, children }: { store: CartStore; children: ReactNode }) {
  useEffect(() => {
    store.start();
  }, [store]);
  return <CartContext.Provider value={store}>{children}</CartContext.Provider>;
}

export function useCartStore(): CartStore {
  const store = useContext(CartContext);
  if (!store) throw new Error('useCartStore needs a CartProvider above it');
  return store;
}

/** The basket and what can be done with it. The tip and the fee aren't items: they are neither listed nor counted. */
export function useCart() {
  const store = useCartStore();
  const state = useSyncExternalStore(store.subscribe, store.getState, store.getState);
  return useMemo(() => ({ ...state, store, items: itemLines(state.cart), count: itemCount(state.cart) }), [state, store]);
}
