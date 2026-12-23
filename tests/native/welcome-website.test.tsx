// No way to sign in inside the app (no client id yet, or Expo Go on
// Android): the page still works. It signs the customer in on the website
// and lets them into the shop, and nobody is ever stuck on it.

import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, fireEvent, renderRouter, screen, waitFor } from 'expo-router/testing-library';
import { Platform } from 'react-native';

import { FakeShop } from './fake-shop';

jest.mock('@/lib/links', () => ({ ...jest.requireActual('@/lib/links'), openWeb: jest.fn(async () => undefined) }));

const web = jest.requireMock('@/lib/links') as { openWeb: jest.Mock };
const shop = new FakeShop();
const wait = { timeout: 15000 };

beforeAll(() => {
  globalThis.fetch = jest.fn(shop.fetch) as unknown as typeof fetch;
});

it(`signs in on the website, then opens the shop (${Platform.OS})`, async () => {
  await renderRouter('./src/app', { initialUrl: '/' });
  await waitFor(() => expect(screen.getByText('Create your free account')).toBeTruthy(), wait);
  // There is a way in without it, and no newsletter box (there is nobody signed in to subscribe).
  expect(screen.getByText('Look around first')).toBeTruthy();
  expect(screen.queryByTestId('welcome-news')).toBeNull();

  await act(async () => fireEvent.changeText(screen.getByTestId('welcome-email'), 'dana@example.com'));
  await act(async () => fireEvent.changeText(screen.getByTestId('welcome-phone'), '5615550123'));
  await act(async () => fireEvent.press(screen.getByTestId('welcome-continue')));
  expect(web.openWeb).toHaveBeenCalledWith(expect.stringMatching(/^https:\/\/blisfarms\.com\/customer_authentication\/login\?.*login_hint=dana%40example\.com&login_hint_mode=submit$/));
  await waitFor(() => expect(screen.getByText('Food with a story')).toBeTruthy(), wait);
  // The number waits for a basket to go on.
  expect(await AsyncStorage.getItem('blis.mobile.v1')).toBe(JSON.stringify('(561) 555-0123'));
}, 90000);
