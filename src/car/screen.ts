// The car's screen: the menu from menu.ts, drawn with the car's own
// templates (a list, an information page, a message). The car draws them;
// the app only says what is in them, which is what both Apple and Google
// require of an app that isn't a navigation app.
//
// Three places, two deep at most: the list, then a pickup place or an order.
//
// This file is only loaded when a car switch is on (src/car/index.ts): the
// library below needs its native half, which is only built in then.

import {
  HybridAutoPlay,
  InformationTemplate,
  ListTemplate,
  MessageTemplate,
  type InformationItems,
  type MultiSection,
  type TextButton,
  type TextRow,
} from '@iternio/react-native-auto-play';
import { Linking, Platform } from 'react-native';

import { config } from '@/config';
import { canDirect, directionsOptions } from '@/lib/directions';
import { getOrders, type Order } from '@/shopify/customer';
import type { AuthStore } from '@/state/auth';
import type { CartStore } from '@/state/cart';
import type { DeliveryStore } from '@/state/delivery';

import { carMenu, phoneUrl, type CarMenu, type CarOrder, type CarPlace } from './menu';

export interface CarStores {
  auth: AuthStore;
  cart: CartStore;
  delivery: DeliveryStore;
}

interface Handlers {
  place(place: CarPlace): void;
  order(order: CarOrder): void;
  again(order: CarOrder): void;
}

const text = (value: string) => ({ text: value });
const pop = () => void HybridAutoPlay.popTemplate().catch(() => undefined);
const open = (url: string) => {
  if (url) void Linking.openURL(url).catch(() => undefined);
};

/** A back arrow on Android; CarPlay adds its own. */
const backHeader = { android: { startHeaderAction: { type: 'back' as const, onPress: pop } } };

const row = (title: string, detail: string): TextRow => ({ type: 'text', title: text(title), detailedText: text(detail) });

/** The list the car opens on. */
export function sectionsFor(menu: CarMenu, on: Handlers): MultiSection<ListTemplate>[] {
  const sections: MultiSection<ListTemplate>[] = [];

  if (!menu.signedIn) {
    sections.push({
      type: 'default',
      title: 'Your orders',
      items: [row('Sign in on your phone', 'Your order and "Order again" show here once you have.')],
    });
  } else if (menu.loading) {
    sections.push({ type: 'default', title: 'Your order', items: [row('One moment', 'Looking up your orders.')] });
  } else if (menu.failed) {
    sections.push({
      type: 'default',
      title: 'Your order',
      items: [row("Can't reach the shop", 'Your orders will show here when the connection is back.')],
    });
  } else if (menu.current) {
    const order = menu.current;
    sections.push({
      type: 'default',
      title: 'Your order',
      items: [
        {
          type: 'default',
          title: text(order.title),
          detailedText: text(`${order.status} · ${order.summary}`),
          browsable: true,
          onPress: () => on.order(order),
        },
      ],
    });
  }

  if (menu.places.length) {
    sections.push({
      type: 'default',
      title: 'Pickup',
      items: menu.places.map((place) => ({
        type: 'default' as const,
        title: text(place.name),
        detailedText: text([place.days, place.hours].filter(Boolean).join(' · ')),
        browsable: true,
        onPress: () => on.place(place),
      })),
    });
  }

  if (menu.again.length) {
    sections.push({
      type: 'default',
      title: 'Order again',
      items: menu.again.map((order) => ({
        type: 'default' as const,
        title: text(`${order.title} · ${order.placed}`),
        detailedText: text(order.summary),
        onPress: () => on.again(order),
      })),
    });
  }

  return sections;
}

/** Up to two buttons, as both cars allow on an information page. */
function buttons(list: TextButton<InformationTemplate>[]) {
  const [first, second] = list;
  if (!first) return undefined;
  const pair: [TextButton<InformationTemplate>] | [TextButton<InformationTemplate>, TextButton<InformationTemplate>] = second
    ? [first, second]
    : [first];
  return { android: pair, ios: pair };
}

const callButton = (): TextButton<InformationTemplate>[] => {
  const url = phoneUrl(config.supportPhone);
  return url ? [{ type: 'text', title: 'Call us', onPress: () => open(url) }] : [];
};

function showPlace(place: CarPlace) {
  const items: TextRow[] = [row('When', [place.days, place.hours].filter(Boolean).join(', '))];
  if (place.address) items.push(row('Where', place.address));
  items.push(row('Order by', `${place.orderBy}, for that week's pickup`));
  const directions: TextButton<InformationTemplate>[] = canDirect(place)
    ? [{ type: 'text', title: 'Directions', style: 'confirm', onPress: () => chooseDirections(place) }]
    : [];
  void new InformationTemplate({
    title: text(place.name),
    items: items as InformationItems,
    actions: buttons([...directions, ...callButton()]),
    headerActions: backHeader,
  })
    .push()
    .catch(() => undefined);
}

/** "Directions with…": the same choice as on the phone, as many as the car's message has room for. */
function chooseDirections(place: CarPlace) {
  const apps = directionsOptions(place, Platform.OS, { startNow: true }).map(
    (option): TextButton<MessageTemplate> => ({
      type: 'text',
      title: option.label,
      onPress: () => {
        open(option.url);
        pop();
      },
    }),
  );
  const [first, second, third] = apps;
  if (!first) return;
  void new MessageTemplate({
    title: text('Directions'),
    message: text(`Directions to ${place.name} with`),
    actions: {
      // Android's message has two buttons, CarPlay's three.
      android: second ? [first, second] : [first],
      ios: third && second ? [first, second, third] : second ? [first, second] : [first],
    },
    headerActions: backHeader,
  })
    .push()
    .catch(() => undefined);
}

function showOrder(order: CarOrder) {
  const items: TextRow[] = [row('Status', order.status), row('Ordered', [order.placed, order.summary].filter(Boolean).join(' · '))];
  if (order.deliverTo) items.push(row('Going to', order.deliverTo));
  void new InformationTemplate({
    title: text(order.title),
    items: items as InformationItems,
    actions: buttons(callButton()),
    headerActions: backHeader,
  })
    .push()
    .catch(() => undefined);
}

function say(title: string, message: string) {
  const ok: TextButton<MessageTemplate> = { type: 'text', title: 'OK', onPress: pop };
  void new MessageTemplate({ title: text(title), message: text(message), actions: { android: [ok], ios: [ok] }, headerActions: backHeader })
    .push()
    .catch(() => undefined);
}

/**
 * Shows the shop on the car's screen for as long as this car stays
 * connected. Answers how to stop following the phone (sign-in, sign-out).
 */
function show(sessionId: number, stores: CarStores): () => void {
  // The car can open the app while the phone's own screen never does, so
  // nothing has started the stores yet. Starting twice does nothing.
  stores.cart.start();
  stores.delivery.start();
  stores.auth.start();

  // A car that has gone takes its screens with it: nothing more is drawn for it.
  const here = () => HybridAutoPlay.getCurrentSessionId() === sessionId;
  let orders: Order[] | null = null;
  let failed = false;
  let adding = false;

  const menu = () =>
    carMenu({
      signedIn: !!stores.auth.getState().session,
      orders,
      failed,
      rules: stores.delivery.getState().rules,
      now: new Date(),
    });

  const handlers: Handlers = {
    place: showPlace,
    order: showOrder,
    again: (order) => {
      if (adding) return;
      adding = true;
      stores.cart
        .addMany(order.lines)
        .then(() => {
          if (!here()) return;
          // What the basket has to say about it ("Raw Milk is sold out."), if anything.
          const remark = stores.cart.getState().error;
          say('In your basket', [remark, 'Check out on your phone once you have parked.'].filter(Boolean).join(' '));
        })
        .catch(() => {
          if (here()) say("Couldn't add these", 'Some may no longer be in the shop. Nothing was added.');
        })
        .finally(() => {
          adding = false;
        });
    },
  };

  const root = new ListTemplate({
    title: text('Blis Farms'),
    sections: sectionsFor(menu(), handlers),
    headerActions: { android: { startHeaderAction: { type: 'appIcon' } } },
  });
  void root.setRootTemplate().catch(() => undefined);

  const redraw = () => {
    if (here()) void root.updateSections(sectionsFor(menu(), handlers)).catch(() => undefined);
  };

  let reading = 0;
  const read = () => {
    const mine = ++reading;
    orders = null;
    failed = false;
    if (!stores.auth.getState().session) {
      redraw();
      return;
    }
    redraw();
    stores.auth
      .request((session) => getOrders(session))
      .then((page) => {
        if (mine !== reading) return;
        orders = page.nodes;
      })
      .catch(() => {
        if (mine !== reading) return;
        failed = true;
      })
      .finally(() => {
        if (mine === reading) redraw();
      });
  };

  // Signing in or out on the phone, or the saved session being read: the list follows.
  let signedIn = !!stores.auth.getState().session;
  let rules = stores.delivery.getState().rules;
  const stopAuth = stores.auth.subscribe(() => {
    const now = !!stores.auth.getState().session;
    if (now === signedIn) return;
    signedIn = now;
    read();
  });
  // The shop's own rules arriving after the copy the app ships with.
  const stopDelivery = stores.delivery.subscribe(() => {
    const now = stores.delivery.getState().rules;
    if (now === rules) return;
    rules = now;
    redraw();
  });
  read();

  return () => {
    reading += 1;
    stopAuth();
    stopDelivery();
  };
}

/** Puts the shop on the screen of every car that connects, from now on. */
export function connectCar(stores: CarStores): void {
  let stop: (() => void) | null = null;
  // Called at once if a car is already connected, and again on every reconnect.
  HybridAutoPlay.addListener('didConnect', (sessionId) => {
    stop?.();
    stop = show(sessionId, stores);
  });
  HybridAutoPlay.addListener('didDisconnect', () => {
    stop?.();
    stop = null;
  });
}
