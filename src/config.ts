// Everything that ties the app to one Shopify store. Values come from
// EXPO_PUBLIC_* variables (see .env.example), which Expo inlines at build
// time; the defaults are the Blis Farms store. Nothing here is secret: the
// Storefront token is a public one, made to be shipped in an app.

import { Platform } from 'react-native';

const env = (value: string | undefined, fallback = '') => (value ?? '').trim() || fallback;

export type SignInFirst = 'required' | 'optional' | 'off';

/**
 * Arrival alerts (EXPO_PUBLIC_ARRIVAL_ALERTS): "You've arrived at Swank
 * Farmers Market" for a customer picking up an order. On unless it says
 * otherwise; `ios` or `android` keeps it on one kind of phone only (if one
 * store's review turns background location down), `off` on neither. The
 * same setting decides at build time whether the app asks for background
 * location at all (scripts/lib/arrival.cjs).
 */
export function arrivalAlertsFrom(value: string | undefined): { ios: boolean; android: boolean } {
  const asked = env(value).toLowerCase();
  if (asked === 'off') return { ios: false, android: false };
  if (asked === 'ios') return { ios: true, android: false };
  if (asked === 'android') return { ios: false, android: true };
  return { ios: true, android: true };
}

/**
 * Does the app open on the sign-in page? (EXPO_PUBLIC_SIGN_IN_FIRST)
 *   required  nobody gets in without signing in or creating an account
 *             (once there is a client id; until then as "optional");
 *   optional  the page comes first, with "Look around first";
 *   off       the app opens on Home and sign-in waits under Account.
 * Left unset it is required on phones and optional in a browser: sign-in in
 * a browser needs the link's own addresses entered in Shopify (docs/SETUP.md),
 * and a link nobody can get past is no use to anyone.
 */
export function signInFirstFrom(value: string | undefined, web: boolean): SignInFirst {
  const asked = env(value).toLowerCase();
  if (asked === 'required' || asked === 'optional' || asked === 'off') return asked;
  return web ? 'optional' : 'required';
}

/** The storefront's domain, e.g. "blisfarms.com". */
const storeDomain = env(process.env.EXPO_PUBLIC_SHOPIFY_STORE_DOMAIN, 'blisfarms.com')
  .replace(/^https?:\/\//, '')
  .replace(/\/+$/, '');

export const config = {
  storeDomain,
  storeUrl: `https://${storeDomain}`,
  /** Storefront API version (quarterly: 2026-10, 2027-01…). */
  apiVersion: env(process.env.EXPO_PUBLIC_SHOPIFY_API_VERSION, '2026-10'),
  /**
   * Public Storefront access token. Optional: products, collections, search
   * and the cart work without one; metafields (the delivery rules the
   * delivery app publishes) need it.
   */
  storefrontToken: env(process.env.EXPO_PUBLIC_SHOPIFY_STOREFRONT_TOKEN),
  /**
   * Customer Account API client id (Shopify admin > Headless or Hydrogen >
   * Customer Account API). Without it people sign in on the website instead
   * of inside the app (signInWay in src/shopify/customer.ts).
   */
  customerClientId: env(process.env.EXPO_PUBLIC_SHOPIFY_CUSTOMER_CLIENT_ID),
  /**
   * Whether the app opens on the sign-in page (see signInFirstFrom). It
   * never locks people out of a shop they can't sign in to: without a
   * client id the page keeps a way past it (src/state/gate.ts).
   */
  signInFirst: signInFirstFrom(process.env.EXPO_PUBLIC_SIGN_IN_FIRST, Platform.OS === 'web'),
  /**
   * The car screen (docs/CAR.md): Android Auto and CarPlay, each off unless
   * its switch is on. The same two settings decide at build time whether the
   * car library is built into the app at all (scripts/lib/car.cjs).
   */
  car: {
    androidAuto: env(process.env.EXPO_PUBLIC_ANDROID_AUTO).toLowerCase() === 'on',
    carPlay: ['driving-task', 'quick-ordering'].includes(env(process.env.EXPO_PUBLIC_CARPLAY).toLowerCase()),
  },
  /** Arrival alerts for pickup orders, per kind of phone (see arrivalAlertsFrom). */
  arrivalAlerts: arrivalAlertsFrom(process.env.EXPO_PUBLIC_ARRIVAL_ALERTS),
  /** Numeric shop id: the app's sign-in callback is shop.<id>.app://callback. */
  shopId: env(process.env.EXPO_PUBLIC_SHOPIFY_SHOP_ID, '95581405551'),
  /** The delivery app's proxy path on the storefront. */
  deliveryProxyPath: env(process.env.EXPO_PUBLIC_DELIVERY_PROXY_PATH, '/apps/blis-delivery'),
  /** The shop's time zone: delivery cut-offs are in shop time, not phone time. */
  timeZone: env(process.env.EXPO_PUBLIC_SHOP_TIME_ZONE, 'America/New_York'),
  // Contact details, as on the website's Contact page.
  supportEmail: env(process.env.EXPO_PUBLIC_SUPPORT_EMAIL, 'hello@blismarket.com'),
  /** For privacy requests, as in the shop's privacy policy and on /pages/delete-account. */
  privacyEmail: env(process.env.EXPO_PUBLIC_PRIVACY_EMAIL, 'marketing@blisfoods.com'),
  supportPhone: env(process.env.EXPO_PUBLIC_SUPPORT_PHONE, '(954) 399-1131'),
  instagramUrl: env(process.env.EXPO_PUBLIC_INSTAGRAM_URL, 'https://www.instagram.com/blismarket/'),
} as const;

export const storefrontEndpoint = `${config.storeUrl}/api/${config.apiVersion}/graphql.json`;
