// Maps and arrival on the real screens, as a phone renders them: the
// directions chooser, the map (iPhone only), and a pickup order's Directions
// button, which is the one place the app ever asks about location.
//
// The phone's permissions and geofences, and Apple's map view, are stood in
// for; a real phone is the only place those can be tried.

import AsyncStorage from '@react-native-async-storage/async-storage';
import { router, type Href } from 'expo-router';
import { act, fireEvent, renderRouter, screen, waitFor } from 'expo-router/testing-library';
import { Linking, Platform } from 'react-native';

import { FakeShop } from './fake-shop';

// A build with everything in it; one test turns the map off again, as in Expo Go.
const mockBuild = { map: true };
jest.mock('@/lib/native', () => ({
  isExpoGo: () => false,
  hasNativeModule: (name: string) => (name === 'ExpoAppleMaps' ? mockBuild.map : true),
  iosVersion: () => (jest.requireActual('react-native').Platform.OS === 'ios' ? 18 : 0),
}));
jest.mock('expo-maps', () => {
  const { View } = jest.requireActual('react-native');
  const { createElement } = jest.requireActual('react');
  return { AppleMaps: { View: (props: object) => createElement(View, { testID: 'apple-map', ...props }) } };
});

// The phone, for arrival alerts.
const mockPhone = { allowed: false };
const mockTaps: ((response: unknown) => void)[] = [];
jest.mock('@/arrival/native', () => ({
  ARRIVAL_TASK: 'blis-arrival',
  ARRIVAL_CHANNEL: 'arrival',
  arrivalBuilt: () => true,
  notifications: () => ({
    getLastNotificationResponse: () => null,
    clearLastNotificationResponse: () => undefined,
    addNotificationResponseReceivedListener: (listener: (response: unknown) => void) => {
      mockTaps.push(listener);
      return { remove: () => void mockTaps.splice(mockTaps.indexOf(listener), 1) };
    },
  }),
}));
jest.mock('@/arrival/phone', () => ({
  ensureArrivalChannel: async () => undefined,
  realPhone: {
    allowed: jest.fn(async () => mockPhone.allowed),
    ask: jest.fn(async () => (mockPhone.allowed = true)),
    watch: jest.fn(async () => undefined),
    openSettings: jest.fn(),
  },
}));

jest.mock('@/shopify/customer', () => ({
  ...jest.requireActual('@/shopify/customer'),
  signInWay: () => 'app',
  prepareSignIn: jest.fn(async () => undefined),
  subscribeToNews: jest.fn(async () => undefined),
  signIn: jest.fn(),
  signOut: jest.fn(async () => undefined),
  getCustomer: jest.fn(),
  getOrders: jest.fn(),
  getOrder: jest.fn(),
}));

const shopify = jest.requireMock('@/shopify/customer') as { signIn: jest.Mock; getCustomer: jest.Mock; getOrders: jest.Mock; getOrder: jest.Mock };
const phone = (jest.requireMock('@/arrival/phone') as { realPhone: { allowed: jest.Mock; ask: jest.Mock; watch: jest.Mock; openSettings: jest.Mock } }).realPhone;
const shop = new FakeShop();
const wait = { timeout: 15000 };

// A pickup order for the day after tomorrow, placed in the app, and a delivery order.
const pickupDate = new Date(Date.now() + 2 * 86_400_000).toISOString().slice(0, 10);
const anOrder = (number: number) => ({
  id: `gid://shopify/Order/${number}`,
  name: `#${number}`,
  number,
  processedAt: new Date(Date.now() - 3_600_000).toISOString(),
  cancelledAt: null,
  financialStatus: 'PAID',
  fulfillmentStatus: 'UNFULFILLED',
  statusPageUrl: 'https://blisfarms.com/account/orders/1',
  totalPrice: { amount: '39.5', currencyCode: 'USD' },
  shippingAddress: { formatted: ['100 Ocean Blvd', 'Boca Raton FL 33432'] },
  lineItems: { nodes: [{ id: `line-${number}`, title: 'Guernsey Raw Milk', name: 'Guernsey Raw Milk', quantity: 2, productId: 'p', variantId: 'v', variantTitle: null, image: null, totalPrice: null }] },
});
const pickupOrder = anOrder(1042);
const deliveryOrder = anOrder(1037);

const SWANK = 'Swank%20Farmers%20Market%2C%2014311%20North%20Road%2C%20Loxahatchee%20Groves%2C%2033470';
const press = (node: Parameters<typeof fireEvent.press>[0]) => act(async () => fireEvent.press(node));
const openOrder = (id: string) => act(async () => router.push({ pathname: '/orders/[id]', params: { id } }));

beforeAll(async () => {
  globalThis.fetch = jest.fn(shop.fetch) as unknown as typeof fetch;
  jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
  shopify.signIn.mockResolvedValue({ accessToken: 'access', refreshToken: 'refresh', idToken: 'id', expiresAt: Date.now() + 3600_000 });
  shopify.getCustomer.mockResolvedValue({ id: 'gid://shopify/Customer/1', firstName: 'Dana', lastName: 'Shopper', displayName: 'Dana Shopper', emailAddress: { emailAddress: 'dana@example.com' }, phoneNumber: null, defaultAddress: null });
  shopify.getOrders.mockResolvedValue({ nodes: [pickupOrder, deliveryOrder], pageInfo: { hasNextPage: false, endCursor: null } });
  shopify.getOrder.mockImplementation(async (_session: unknown, id: string) => [pickupOrder, deliveryOrder].find((order) => order.id === id) ?? null);
  // What the phone remembers of the pickup order: noted when its basket went to checkout.
  await AsyncStorage.setItem(
    'blis.pickups.v1',
    JSON.stringify([
      {
        startedAt: Date.now() - 3_700_000,
        placedAt: Date.now() - 3_500_000,
        date: pickupDate,
        place: 'Swank Farmers Market',
        details: '10 am – 1 pm · 14311 North Road, Loxahatchee Groves, 33470',
        locationId: '',
        orderId: pickupOrder.id,
        orderName: pickupOrder.name,
      },
    ]),
  );
});

it(`a pickup order: Directions asks about arrival alerts first, once, and works whatever the answer (${Platform.OS})`, async () => {
  await renderRouter('./src/app', { initialUrl: '/' });
  await waitFor(() => expect(screen.getByTestId('welcome-email')).toBeTruthy(), wait);
  await act(async () => fireEvent.changeText(screen.getByTestId('welcome-email'), 'dana@example.com'));
  await press(screen.getByTestId('welcome-continue'));
  await waitFor(() => expect(screen.getByText('Food with a story')).toBeTruthy(), wait);
  // Signing in, browsing: the phone has been asked nothing.
  expect(phone.ask).not.toHaveBeenCalled();
  expect(phone.allowed).not.toHaveBeenCalled();

  await openOrder(pickupOrder.id);
  await waitFor(() => expect(screen.getByTestId('pickup-card')).toBeTruthy(), wait);
  expect(screen.getByText('Order #1042')).toBeTruthy();
  expect(screen.getByText('Swank Farmers Market')).toBeTruthy();
  expect(screen.getByText('14311 North Road, Loxahatchee Groves, 33470')).toBeTruthy();
  expect(screen.getByText('Tell me when I arrive')).toBeTruthy();

  // Directions: the question first, in plain words, with what the stores require said.
  await press(screen.getByTestId('order-directions'));
  expect(screen.getByText('Shall we tell you when you arrive?')).toBeTruthy();
  expect(screen.getByTestId('arrival-disclosure').props.children).toMatch(
    /^Blis Farms collects location data to enable arrival alerts for your pickup, even when the app is closed or not in use\./,
  );
  expect(screen.queryByTestId('directions-google')).toBeNull();
  expect(phone.ask).not.toHaveBeenCalled();

  // "Not now": nothing is asked of the phone, and the directions follow.
  await press(screen.getByTestId('arrival-no'));
  expect(phone.ask).not.toHaveBeenCalled();
  expect(screen.getByText('Directions to Swank Farmers Market')).toBeTruthy();
  expect(screen.queryByTestId('directions-apple') !== null).toBe(Platform.OS === 'ios');
  await press(screen.getByTestId('directions-waze'));
  expect(Linking.openURL).toHaveBeenLastCalledWith('https://waze.com/ul?ll=26.737397%2C-80.268631&navigate=yes');
  expect(screen.queryByTestId('directions-sheet')).toBeNull();

  // Directions again: straight to the maps apps. The question isn't put twice.
  await press(screen.getByTestId('order-directions'));
  expect(screen.queryByText('Shall we tell you when you arrive?')).toBeNull();
  await press(screen.getByTestId('directions-google'));
  expect(Linking.openURL).toHaveBeenLastCalledWith(`https://www.google.com/maps/dir/?api=1&destination=${SWANK}&travelmode=driving`);

  // Changing their mind: the order offers it, the phone asks, and the pickup place is watched.
  await press(screen.getByText('Tell me when I arrive'));
  expect(screen.getByTestId('arrival-disclosure')).toBeTruthy();
  await press(screen.getByTestId('arrival-yes'));
  expect(phone.ask).toHaveBeenCalledTimes(1);
  await waitFor(() => expect(screen.getByText("We'll tell you when you arrive.")).toBeTruthy(), wait);
  await waitFor(
    () => expect(phone.watch).toHaveBeenLastCalledWith([expect.objectContaining({ latitude: 26.737397, longitude: -80.268631, notifyOnEnter: true })]),
    wait,
  );

  // And off again.
  await press(screen.getByText('Turn off'));
  await waitFor(() => expect(phone.watch).toHaveBeenLastCalledWith([]), wait);
  expect(screen.getByText('Tell me when I arrive')).toBeTruthy();
}, 90000);

it(`a delivery order never asks about location (${Platform.OS})`, async () => {
  const asked = phone.ask.mock.calls.length;
  await renderRouter('./src/app', { initialUrl: '/' });
  await waitFor(() => expect(screen.getByText('Food with a story')).toBeTruthy(), wait);
  await openOrder(deliveryOrder.id);
  await waitFor(() => expect(screen.getByText('Order #1037')).toBeTruthy(), wait);
  expect(screen.queryByTestId('pickup-card')).toBeNull();
  expect(screen.queryByTestId('order-directions')).toBeNull();
  expect(screen.queryByText('Tell me when I arrive')).toBeNull();
  expect(screen.getByText('Delivery address')).toBeTruthy();
  expect(phone.ask.mock.calls.length).toBe(asked);
}, 90000);

it(`tapping "You've arrived" opens the order (${Platform.OS})`, async () => {
  await renderRouter('./src/app', { initialUrl: '/shop' });
  await waitFor(() => expect(screen.getByText('Our Products')).toBeTruthy(), wait);
  expect(mockTaps.length).toBeGreaterThan(0);
  const tap = (data: unknown) => act(async () => mockTaps.forEach((listener) => listener({ notification: { request: { content: { data } } } })));

  // Someone else's notification leads nowhere.
  await tap({ url: '/delete-account' });
  expect(screen.queryByText('Order #1042')).toBeNull();

  await tap({ blisArrival: true, orderId: pickupOrder.id });
  await waitFor(() => expect(screen.getByText('Order #1042')).toBeTruthy(), wait);
  expect(screen.getByTestId('pickup-card')).toBeTruthy();
}, 90000);

it(`Delivery & pickup: the chooser for everyone, the map on iPhone only (${Platform.OS})`, async () => {
  const asked = phone.ask.mock.calls.length;
  mockBuild.map = true;
  await renderRouter('./src/app', { initialUrl: '/shop' });
  await waitFor(() => expect(screen.getByText('Our Products')).toBeTruthy(), wait);
  await act(async () => router.push('/delivery' as Href));
  await waitFor(() => expect(screen.getByText('The week')).toBeTruthy(), wait);

  if (Platform.OS === 'ios') {
    // Apple's own map, with the pin on the pickup place; tapping it asks for directions.
    const map = screen.getByTestId('apple-map');
    expect(map.props.cameraPosition.coordinates).toEqual({ latitude: 26.737397, longitude: -80.268631 });
    expect(map.props.markers).toEqual([expect.objectContaining({ title: 'Swank Farmers Market', coordinates: { latitude: 26.737397, longitude: -80.268631 } })]);
    await press(screen.getByTestId('pickup-map'));
    expect(screen.getByText('Directions to Swank Farmers Market')).toBeTruthy();
    await press(screen.getAllByLabelText('Close')[0]);
  } else {
    // Android: no map (Google's needs an account with a payment card), the Directions button as before.
    expect(screen.queryByTestId('pickup-map')).toBeNull();
    expect(screen.queryByTestId('apple-map')).toBeNull();
  }

  await press(screen.getByLabelText('Directions'));
  expect(screen.getByText('Directions to Swank Farmers Market')).toBeTruthy();
  const offered = ['apple', 'google', 'waze'].filter((app) => screen.queryByTestId(`directions-${app}`));
  expect(offered).toEqual(Platform.OS === 'ios' ? ['apple', 'google', 'waze'] : ['google', 'waze']);
  if (Platform.OS === 'ios') {
    await press(screen.getByLabelText('Directions with Apple Maps'));
    expect(Linking.openURL).toHaveBeenLastCalledWith(`https://maps.apple.com/?daddr=${SWANK}&dirflg=d`);
  } else {
    await press(screen.getByLabelText('Directions with Google Maps'));
    expect(Linking.openURL).toHaveBeenLastCalledWith(`https://www.google.com/maps/dir/?api=1&destination=${SWANK}&travelmode=driving`);
  }
  // Looking up where to pick up is not a reason to ask about location.
  expect(phone.ask.mock.calls.length).toBe(asked);
}, 90000);

it(`without the map in the build (Expo Go), the page simply has no map (${Platform.OS})`, async () => {
  mockBuild.map = false;
  await renderRouter('./src/app', { initialUrl: '/shop' });
  await waitFor(() => expect(screen.getByText('Our Products')).toBeTruthy(), wait);
  await act(async () => router.push('/delivery' as Href));
  await waitFor(() => expect(screen.getByText('The week')).toBeTruthy(), wait);
  expect(screen.queryByTestId('pickup-map')).toBeNull();
  expect(screen.getByLabelText('Directions')).toBeTruthy();
  expect(screen.getByText('Saturday · Pickup')).toBeTruthy();
}, 90000);
