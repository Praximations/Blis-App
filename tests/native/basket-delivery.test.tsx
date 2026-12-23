// Where a basket is going, on the real screens and with the Blis Delivery
// app answering: the $15 for an address outside the usual zone, the driver's
// tip, and shipping where no driver goes.

import AsyncStorage from '@react-native-async-storage/async-storage';
import { router, type Href } from 'expo-router';
import { act, fireEvent, renderRouter, screen, waitFor } from 'expo-router/testing-library';
import { Platform } from 'react-native';

import { FakeShop } from './fake-shop';

const shop = new FakeShop();
const wait = { timeout: 15000 };

/** Goes to a screen the way the app's own links do. */
const go = (path: string, how: 'push' | 'navigate' = 'push') =>
  act(async () => {
    router[how](path as Href);
  });

beforeAll(async () => {
  shop.deliveryApp = { ships: true };
  globalThis.fetch = jest.fn(shop.fetch) as unknown as typeof fetch;
  // Someone who is already past the sign-in page (welcome.test.tsx walks through it).
  await AsyncStorage.setItem('blis.guest.v1', 'true');
});

it(`adds the delivery fee and the tip by themselves, and ships where no driver goes (${Platform.OS})`, async () => {
  await renderRouter('./src/app', { initialUrl: '/products/truffle-honey' });
  await waitFor(() => expect(screen.getByText('Truffle Honey')).toBeTruthy(), wait);
  await act(async () => fireEvent.press(screen.getByTestId('add-to-basket')));
  await waitFor(() => expect(shop.cart?.lines.length).toBe(1), wait);
  await go('/basket', 'navigate');
  await waitFor(() => expect(screen.getByText('Your basket')).toBeTruthy(), wait);
  const check = async (zip: string) => {
    await act(async () => fireEvent.changeText(screen.getByLabelText('ZIP code or city'), zip));
    await act(async () => fireEvent.press(screen.getByLabelText('Check this ZIP code or city')));
  };
  const change = () => act(async () => fireEvent.press(screen.getByLabelText('Change the delivery address')));

  // North Broward pays $15, said on the card and in the totals. It is not an item.
  await check('33062');
  await waitFor(() => expect(screen.getByText('Outside delivery zone: $15')).toBeTruthy(), wait);
  await waitFor(() => expect(shop.extra('outside-delivery-zone')).toBe(1), wait);
  await waitFor(() => expect(screen.getByText('$15.00')).toBeTruthy(), wait);
  expect(screen.getByText('1 item selected. Review your choices before checkout.')).toBeTruthy();
  expect(screen.getAllByText('Outside delivery zone').length).toBe(1);
  expect(screen.getByText('Choose a day')).toBeTruthy();

  // A day is enough: nobody is asked for a time, and the app's "no window" doesn't undo it.
  const days = screen.getAllByRole('radio').filter((node) => /day,/.test(String(node.props.accessibilityLabel)));
  await act(async () => fireEvent.press(days[0]));
  await waitFor(() => expect(shop.attribute('_blis_method')).toBe('DELIVERY'), wait);
  await waitFor(() => expect(screen.getByText('Continue to checkout')).toBeTruthy(), wait);
  expect(shop.attribute('_blis_slot')).toBe('');

  // A tip: $5, then an amount of their own.
  await act(async () => fireEvent.press(screen.getByTestId('tip-5')));
  await waitFor(() => expect(screen.getByText('$5 tip added for your driver.')).toBeTruthy(), wait);
  await waitFor(() => expect(shop.extra('driver-tip')).toBe(5), wait);
  await act(async () => fireEvent.press(screen.getByTestId('tip-other')));
  await act(async () => fireEvent.changeText(screen.getByTestId('tip-amount'), '12'));
  await act(async () => fireEvent.press(screen.getByLabelText('Add')));
  await waitFor(() => expect(shop.extra('driver-tip')).toBe(12), wait);
  expect(screen.getByText('1 item selected. Review your choices before checkout.')).toBeTruthy();

  // Somewhere we don't drive: shipped, with no fee, no tip and no day.
  await change();
  await check('10001');
  await waitFor(() => expect(screen.getByText("Outside our delivery area, so we'll ship it.")).toBeTruthy(), wait);
  await waitFor(() => expect(shop.attribute('_blis_method')).toBe('SHIPPING'), wait);
  await waitFor(() => expect([shop.extra('driver-tip'), shop.extra('outside-delivery-zone')]).toEqual([0, 0]), wait);
  expect(shop.attribute('Delivery date')).toBe('');
  expect(screen.queryByText('Tip your driver')).toBeNull();
  await waitFor(() => expect(screen.getByTestId('checkout').props.accessibilityState).toMatchObject({ disabled: false }), wait);
}, 90000);
