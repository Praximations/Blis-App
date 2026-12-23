// The car's screen, against a stand-in for the car: what is on the list when
// a car connects, what its rows open, and "Order again".

import { BUNDLED_RULES } from '@/delivery/bundled-rules';
import type { CarStores } from '@/car/screen';

// A car that remembers what it was asked to show.
jest.mock('@iternio/react-native-auto-play', () => {
  const listeners: Record<string, ((id: number) => void)[]> = { didConnect: [], didDisconnect: [] };
  const shown: { kind: string; how: string; config: Record<string, unknown> }[] = [];
  let session: number | undefined;
  // Plain constructor functions: jest lifts this factory above the imports, where class helpers aren't loaded yet.
  function template(kind: string) {
    return function Template(this: any, config: Record<string, unknown>) {
      this.config = config;
      this.push = async () => void shown.push({ kind, how: 'push', config: this.config });
      this.setRootTemplate = async () => void shown.push({ kind, how: 'root', config: this.config });
      this.updateSections = async (sections: unknown) => {
        this.config = { ...this.config, sections };
        shown.push({ kind, how: 'update', config: this.config });
      };
    };
  }
  const ListTemplate = template('list');
  const InformationTemplate = template('information');
  const MessageTemplate = template('message');
  return {
    car: {
      shown,
      connect(id: number) {
        session = id;
        listeners.didConnect.forEach((listener) => listener(id));
      },
      disconnect(id: number) {
        session = undefined;
        listeners.didDisconnect.forEach((listener) => listener(id));
      },
    },
    HybridAutoPlay: {
      addListener: (event: string, listener: (id: number) => void) => void listeners[event].push(listener),
      getCurrentSessionId: () => session,
      popTemplate: jest.fn(async () => undefined),
    },
    ListTemplate,
    InformationTemplate,
    MessageTemplate,
  };
});
jest.mock('@/shopify/customer', () => ({ getOrders: jest.fn() }));

const { car, HybridAutoPlay } = jest.requireMock('@iternio/react-native-auto-play') as {
  car: { shown: { kind: string; how: string; config: any }[]; connect(id: number): void; disconnect(id: number): void };
  HybridAutoPlay: { popTemplate: jest.Mock };
};
const shopify = jest.requireMock('@/shopify/customer') as { getOrders: jest.Mock };
const { Linking } = jest.requireActual('react-native') as typeof import('react-native');
const { connectCar } = jest.requireActual('@/car/screen') as typeof import('@/car/screen');

const order = (name: string, daysAgo: number, fulfillmentStatus = 'UNFULFILLED') => ({
  id: `gid://shopify/Order/${name}`,
  name,
  number: 1,
  processedAt: new Date(Date.now() - daysAgo * 86_400_000).toISOString(),
  cancelledAt: null,
  financialStatus: 'PAID',
  fulfillmentStatus,
  statusPageUrl: '',
  totalPrice: { amount: '25.5', currencyCode: 'USD' },
  shippingAddress: { formatted: ['100 Ocean Blvd'] },
  lineItems: { nodes: [{ id: 'l', title: 'Honey', name: 'Honey', quantity: 2, productId: 'p', variantId: `variant-${name}`, variantTitle: null, image: null, totalPrice: null }] },
});

/** The app's stores, as far as the car uses them. */
function stores(signedIn: boolean) {
  const session = { accessToken: 'a', refreshToken: null, idToken: null, expiresAt: Date.now() + 3600_000 };
  const auth = { ready: true, session: signedIn ? session : null };
  const authListeners = new Set<() => void>();
  const cart = { error: null as string | null };
  const made = {
    auth: {
      start: jest.fn(),
      getState: () => auth,
      subscribe: (listener: () => void) => (authListeners.add(listener), () => void authListeners.delete(listener)),
      request: jest.fn((run: (s: typeof session) => unknown) => Promise.resolve(run(session))),
    },
    cart: { start: jest.fn(), getState: () => cart, addMany: jest.fn(async () => null) },
    delivery: { start: jest.fn(), getState: () => ({ rules: BUNDLED_RULES }), subscribe: () => () => undefined },
  };
  return {
    stores: made as unknown as CarStores,
    made,
    cart,
    signIn() {
      auth.session = session;
      authListeners.forEach((listener) => listener());
    },
    watching: () => authListeners.size,
  };
}

const settle = () => new Promise<void>((resolve) => setImmediate(() => resolve()));
const last = (kind: string) => [...car.shown].reverse().find((t) => t.kind === kind)!;
const sections = () => last('list').config.sections as { title: string; items: any[] }[];
const titles = () => sections().map((s) => s.title);

// One car for the whole file, as in the app; each test brings its own stores.
let app = stores(false);
const proxy = new Proxy({}, { get: (_, part: keyof CarStores) => app.stores[part] }) as CarStores;
connectCar(proxy);
let sessionId = 0;
async function connect(signedIn: boolean) {
  app = stores(signedIn);
  car.shown.length = 0;
  car.connect(++sessionId);
  await settle();
}

beforeEach(() => {
  shopify.getOrders.mockReset();
  shopify.getOrders.mockResolvedValue({ nodes: [order('#1042', 1), order('#1037', 15, 'FULFILLED')], pageInfo: { hasNextPage: false, endCursor: null } });
  HybridAutoPlay.popTemplate.mockClear();
  jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
});

it('shows the shop when a car connects, having started what the phone screen normally starts', async () => {
  await connect(true);
  expect(app.made.auth.start).toHaveBeenCalled();
  expect(app.made.cart.start).toHaveBeenCalled();
  expect(app.made.delivery.start).toHaveBeenCalled();
  expect(car.shown[0]).toMatchObject({ kind: 'list', how: 'root' });
  expect(car.shown[0].config.title).toEqual({ text: 'Blis Farms' });

  expect(titles()).toEqual(['Your order', 'Pickup', 'Order again']);
  const [mine, pickup, again] = sections();
  expect(mine.items[0]).toMatchObject({ title: { text: 'Order #1042' }, detailedText: { text: 'Being prepared · 2 items · $25.50' } });
  expect(pickup.items[0]).toMatchObject({ title: { text: 'Swank Farmers Market' }, detailedText: { text: 'Saturday · 10 am – 1 pm' } });
  expect(again.items.map((item) => item.detailedText.text)).toEqual(['2 items · $25.50', '2 items · $25.50']);
});

it('signed out: says where to sign in, and still shows the pickup place', async () => {
  await connect(false);
  expect(titles()).toEqual(['Your orders', 'Pickup']);
  expect(sections()[0].items[0].title.text).toBe('Sign in on your phone');
  expect(shopify.getOrders).not.toHaveBeenCalled();

  // Signing in on the phone: the list follows.
  app.signIn();
  await settle();
  expect(titles()).toEqual(['Your order', 'Pickup', 'Order again']);
});

it('says so when the orders cannot be read', async () => {
  shopify.getOrders.mockRejectedValue(new Error('offline'));
  await connect(true);
  expect(sections()[0].items[0].title.text).toBe("Can't reach the shop");
  expect(titles()).toEqual(['Your order', 'Pickup']);
});

it('a pickup place opens with when, where and order-by, directions and the phone', async () => {
  await connect(false);
  sections()[1].items[0].onPress();
  const page = last('information');
  expect(page.how).toBe('push');
  expect(page.config.title).toEqual({ text: 'Swank Farmers Market' });
  expect(page.config.items.map((item: any) => `${item.title.text}: ${item.detailedText.text}`)).toEqual([
    'When: Saturday, 10 am – 1 pm',
    'Where: Swank Farmers Market, 14311 North Road, Loxahatchee Groves, 33470',
    "Order by: Thursday noon, for that week's pickup",
  ]);
  const buttons = page.config.actions.ios as { title: string; onPress(): void }[];
  expect(buttons.map((b) => b.title)).toEqual(['Directions', 'Call us']);
  expect(page.config.actions.android).toEqual(buttons);
  buttons[1].onPress();
  expect(Linking.openURL).toHaveBeenLastCalledWith('tel:+19543991131');

  // Directions: the same choice of maps apps as on the phone, as many as each car's message holds.
  buttons[0].onPress();
  const choice = last('message');
  expect(choice.config.message).toEqual({ text: 'Directions to Swank Farmers Market with' });
  const apple = choice.config.actions.ios as { title: string; onPress(): void }[];
  const android = choice.config.actions.android as { title: string; onPress(): void }[];
  expect(android.length).toBeLessThanOrEqual(2);
  expect(apple.length).toBeLessThanOrEqual(3);
  const waze = [...apple, ...android].find((b) => b.title === 'Waze')!;
  waze.onPress();
  // Waze goes by the pin, and starts.
  expect(Linking.openURL).toHaveBeenLastCalledWith('https://waze.com/ul?ll=26.737397%2C-80.268631&navigate=yes');
  const google = [...apple, ...android].find((b) => b.title === 'Google Maps')!;
  google.onPress();
  expect(Linking.openURL).toHaveBeenLastCalledWith(expect.stringMatching(/^https:\/\/www\.google\.com\/maps\/dir\/\?api=1&destination=Swank%20Farmers%20Market.*&dir_action=navigate$/));

  // Android's back arrow goes back.
  page.config.headerActions.android.startHeaderAction.onPress();
  expect(HybridAutoPlay.popTemplate).toHaveBeenCalled();
});

it('the order on its way opens with its status', async () => {
  await connect(true);
  sections()[0].items[0].onPress();
  const page = last('information');
  expect(page.config.title).toEqual({ text: 'Order #1042' });
  expect(page.config.items.map((item: any) => item.title.text)).toEqual(['Status', 'Ordered', 'Going to']);
  expect(page.config.actions.ios.map((b: any) => b.title)).toEqual(['Call us']);
});

it('"Order again" fills the basket and says to check out on the phone', async () => {
  await connect(true);
  sections()[2].items[1].onPress();
  await settle();
  expect(app.made.cart.addMany).toHaveBeenCalledWith([{ merchandiseId: 'variant-#1037', quantity: 2 }]);
  const message = last('message');
  expect(message.config.title).toEqual({ text: 'In your basket' });
  expect(message.config.message).toEqual({ text: 'Check out on your phone once you have parked.' });
  message.config.actions.ios[0].onPress();
  expect(HybridAutoPlay.popTemplate).toHaveBeenCalled();
});

it('passes on what the basket says when something sold out, and says so when nothing went in', async () => {
  await connect(true);
  app.cart.error = 'Honey is sold out.';
  sections()[2].items[0].onPress();
  await settle();
  expect(last('message').config.message.text).toBe('Honey is sold out. Check out on your phone once you have parked.');

  app.made.cart.addMany.mockRejectedValueOnce(new Error('gone'));
  sections()[2].items[0].onPress();
  await settle();
  expect(last('message').config.title).toEqual({ text: "Couldn't add these" });
});

it('draws nothing more for a car that has gone, and stops following the phone', async () => {
  let answer: (page: unknown) => void = () => undefined;
  shopify.getOrders.mockReturnValue(new Promise((resolve) => (answer = resolve)));
  await connect(true);
  expect(app.watching()).toBe(1);
  const before = car.shown.length;
  car.disconnect(sessionId);
  expect(app.watching()).toBe(0);
  answer({ nodes: [order('#1', 1)], pageInfo: { hasNextPage: false, endCursor: null } });
  await settle();
  expect(car.shown.length).toBe(before);
});
