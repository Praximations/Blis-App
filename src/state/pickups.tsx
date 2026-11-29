// The pickup orders placed from this phone (src/arrival/tickets.ts): noted
// when a basket with a pickup day goes to checkout, kept once the order has
// gone through, and tied to the order when it appears in the account.

import { createContext, useContext, useEffect, useMemo, useSyncExternalStore, type ReactNode } from 'react';

import {
  linkTickets,
  parseTickets,
  pruneTickets,
  ticketFor,
  type PickupTicket,
} from '@/arrival/tickets';
import type { DeliveryDay } from '@/delivery/types';
import { keys, readJSON, writeJSON } from '@/lib/storage';
import type { Order } from '@/shopify/customer';

export interface PickupsState {
  ready: boolean;
  tickets: PickupTicket[];
}

type Listener = () => void;

export class PickupStore {
  private state: PickupsState = { ready: false, tickets: [] };
  private listeners = new Set<Listener>();
  private started = false;
  private loaded: Promise<void> | null = null;
  /** The basket now at checkout, if it has a pickup day. Not kept unless the order goes through. */
  private pending: Omit<PickupTicket, 'placedAt'> | null = null;

  subscribe = (listener: Listener) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  getState = () => this.state;

  private set(tickets: PickupTicket[]) {
    if (tickets === this.state.tickets && this.state.ready) return;
    this.state = { ready: true, tickets };
    void writeJSON(keys.pickups, tickets.length ? tickets : null);
    this.listeners.forEach((listener) => listener());
  }

  /** Reads what the phone remembers. Safe to call again; answers when it has been read. */
  start(): Promise<void> {
    if (!this.started) {
      this.started = true;
      this.loaded = readJSON<unknown>(keys.pickups).then((saved) => {
        this.set(pruneTickets(parseTickets(saved), Date.now()));
      });
    }
    return this.loaded ?? Promise.resolve();
  }

  /** Checkout is opening with this day chosen (null, or a delivery day: nothing to note). */
  begin(day: DeliveryDay | null, now = Date.now()) {
    this.pending = ticketFor(day, now);
  }

  /** Back from checkout: the order went through (keep the note) or didn't (drop it). */
  settle(placed: boolean, now = Date.now()) {
    const pending = this.pending;
    this.pending = null;
    if (!placed || !pending || !this.state.ready) return;
    this.set(pruneTickets([{ ...pending, placedAt: now }, ...this.state.tickets], now));
  }

  /** Orders as the account has them: tickets find theirs. */
  link(orders: (Pick<Order, 'id' | 'name' | 'processedAt'> & { cancelledAt?: string | null })[]) {
    if (!this.state.ready || !orders.length) return;
    this.set(linkTickets(this.state.tickets, orders));
  }

  /** Is a ticket still waiting for its order? */
  hasUnlinked = () => this.state.tickets.some((ticket) => !ticket.orderId);

  /** The arrival alert was shown for this ticket: not again. */
  markAnnounced(startedAt: number) {
    if (!this.state.tickets.some((ticket) => ticket.startedAt === startedAt && !ticket.announced)) return;
    this.set(this.state.tickets.map((ticket) => (ticket.startedAt === startedAt ? { ...ticket, announced: true } : ticket)));
  }
}

const PickupsContext = createContext<PickupStore | null>(null);

export function PickupsProvider({ store, children }: { store: PickupStore; children: ReactNode }) {
  useEffect(() => {
    void store.start();
  }, [store]);
  return <PickupsContext.Provider value={store}>{children}</PickupsContext.Provider>;
}

export function usePickups() {
  const store = useContext(PickupsContext);
  if (!store) throw new Error('usePickups needs a PickupsProvider above it');
  const state = useSyncExternalStore(store.subscribe, store.getState, store.getState);
  return useMemo(() => ({ ...state, store }), [state, store]);
}
