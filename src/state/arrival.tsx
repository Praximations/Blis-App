// Arrival alerts: whether the customer wants them, whether the phone
// allows them, and keeping the phone watching the right places.
//
// Nothing here asks the phone for anything until the customer has said yes
// (turnOn), which only the Directions button of a pickup order offers.

import { createContext, useContext, useEffect, useMemo, useSyncExternalStore, type ReactNode } from 'react';
import { AppState } from 'react-native';

import type { ArrivalPhone } from '@/arrival/phone';
import { arrivalRegions, shopToday, type ArrivalRegion } from '@/arrival/plan';
import { config } from '@/config';
import { keys, readJSON, writeJSON } from '@/lib/storage';

import type { DeliveryStore } from './delivery';
import type { PickupStore } from './pickups';

export interface ArrivalState {
  /** This build of the app can do it (a real build, on a phone, the switch on). */
  supported: boolean;
  ready: boolean;
  /** The customer said yes. */
  wanted: boolean;
  /** They have been asked (and said yes or no): the question isn't put to them again unasked. */
  asked: boolean;
  /** The phone allows it right now: location at all times, and notifications. */
  allowed: boolean;
  /** The phone is being asked. */
  busy: boolean;
}

/**
 *   unavailable  not in this build: nothing is shown;
 *   off          not wanted (yet);
 *   on           wanted and allowed: the phone is watching;
 *   blocked      wanted, but the phone's settings don't allow it.
 */
export type ArrivalStatus = 'unavailable' | 'off' | 'on' | 'blocked';

export function arrivalStatus(state: Pick<ArrivalState, 'supported' | 'ready' | 'wanted' | 'allowed'>): ArrivalStatus {
  if (!state.supported || !state.ready) return 'unavailable';
  if (!state.wanted) return 'off';
  return state.allowed ? 'on' : 'blocked';
}

type Listener = () => void;
interface Saved {
  wanted?: boolean;
  asked?: boolean;
}

export class ArrivalStore {
  private state: ArrivalState;
  private listeners = new Set<Listener>();
  private started = false;
  /** Changes to what the phone watches happen one after another. */
  private queue: Promise<void> = Promise.resolve();
  /** What the phone was last told to watch, so it isn't told the same again. */
  private watching: string | null = null;

  constructor(
    private readonly pickups: PickupStore,
    private readonly delivery: DeliveryStore,
    /** null where the build can't do it (Expo Go, the web, the switch off). */
    private readonly phone: ArrivalPhone | null,
    private readonly now: () => Date = () => new Date(),
  ) {
    this.state = { supported: !!phone, ready: false, wanted: false, asked: false, allowed: false, busy: false };
  }

  subscribe = (listener: Listener) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  getState = () => this.state;

  private set(patch: Partial<ArrivalState>) {
    this.state = { ...this.state, ...patch };
    this.listeners.forEach((listener) => listener());
  }

  private save() {
    void writeJSON(keys.arrival, { wanted: this.state.wanted, asked: this.state.asked } satisfies Saved);
  }

  start() {
    if (this.started) return;
    this.started = true;
    if (!this.phone) {
      this.set({ ready: true });
      return;
    }
    const phone = this.phone;
    void (async () => {
      const [saved] = await Promise.all([readJSON<Saved>(keys.arrival), this.pickups.start()]);
      const wanted = saved?.wanted === true;
      // Only a customer who said yes has their permissions looked at.
      const allowed = wanted ? await phone.allowed() : false;
      this.set({ ready: true, wanted, asked: saved?.asked === true || wanted, allowed });
      // Never wanted: the phone is watching nothing, and isn't even asked whether it is.
      if (!wanted) this.watching = '[]';
      // A new pickup order, one that found its order, a pin that arrived with the shop's rules: watch again.
      this.pickups.subscribe(() => this.sync());
      let rules = this.delivery.getState().rules;
      this.delivery.subscribe(() => {
        const next = this.delivery.getState().rules;
        if (next === rules) return;
        rules = next;
        this.sync();
      });
      this.sync();
    })();
  }

  /** The customer said yes: the phone asks its questions, then starts watching. */
  async turnOn(): Promise<boolean> {
    if (!this.phone || this.state.busy) return false;
    this.set({ busy: true, wanted: true, asked: true });
    this.save();
    const allowed = await this.phone.ask();
    this.set({ busy: false, allowed });
    this.sync();
    return allowed;
  }

  /** "Not now": remembered, so Directions doesn't ask every time. */
  decline() {
    if (this.state.asked) return;
    this.set({ asked: true });
    this.save();
  }

  turnOff() {
    if (!this.state.wanted) return;
    this.set({ wanted: false });
    this.save();
    this.sync();
  }

  /** The app is back in front: the customer may have changed the phone's settings meanwhile. */
  async refresh() {
    if (!this.phone || !this.state.ready || !this.state.wanted) return;
    const allowed = await this.phone.allowed();
    if (allowed !== this.state.allowed) this.set({ allowed });
    this.sync();
  }

  openSettings() {
    this.phone?.openSettings();
  }

  /** The places that should be watched right now. */
  regions(): ArrivalRegion[] {
    if (!this.state.wanted || !this.state.allowed) return [];
    return arrivalRegions(this.pickups.getState().tickets, this.delivery.getState().rules, shopToday(config.timeZone, this.now()));
  }

  /** Tells the phone what to watch, if that has changed. Answers when it has been told. */
  sync(): Promise<void> {
    const phone = this.phone;
    if (!phone || !this.state.ready) return this.queue;
    this.queue = this.queue.then(async () => {
      const regions = this.regions();
      const wanted = JSON.stringify(regions);
      if (wanted === this.watching) return;
      try {
        await phone.watch(regions);
        this.watching = wanted;
      } catch {
        // The phone wouldn't (location switched off altogether, say): tried again at the next change.
        this.watching = null;
      }
    });
    return this.queue;
  }
}

const ArrivalContext = createContext<ArrivalStore | null>(null);

export function ArrivalProvider({ store, children }: { store: ArrivalStore; children: ReactNode }) {
  useEffect(() => {
    store.start();
    // Back from the phone's settings, or a new day: look again.
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') void store.refresh();
    });
    return () => subscription.remove();
  }, [store]);
  return <ArrivalContext.Provider value={store}>{children}</ArrivalContext.Provider>;
}

export function useArrival() {
  const store = useContext(ArrivalContext);
  if (!store) throw new Error('useArrival needs an ArrivalProvider above it');
  const state = useSyncExternalStore(store.subscribe, store.getState, store.getState);
  return useMemo(() => ({ ...state, status: arrivalStatus(state), store }), [state, store]);
}
