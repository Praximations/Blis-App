// The addresses of signing in: where Shopify sends the customer back to, and
// the website's own sign-in, used where the app can't finish one itself.
// Plain functions, no browser and no network.

import { config } from '@/config';

/** What a phone app must use as its way back: a scheme of the shop's own (app.config.js registers it). */
export const PHONE_CALLBACK = `shop.${config.shopId}.app://callback`;

/**
 * Is this address Shopify coming back from a sign-in? Android hands it to
 * the whole app, the router included, which has no such page: the router is
 * told to leave it alone (src/app/+native-intent.ts). The code waiting for
 * the sign-in reads it by itself.
 */
export function isSignInReturn(url: string): boolean {
  return url.toLowerCase().startsWith(`shop.${config.shopId}.app:`);
}

/** Adds the email typed in the app, so Shopify's page goes straight to the 6-digit code instead of asking again. */
export function withEmail(url: string, email: string | undefined): string {
  if (!email) return url;
  return `${url}${url.includes('?') ? '&' : '?'}login_hint=${encodeURIComponent(email)}&login_hint_mode=submit`;
}

/** Signing in on the website, as its own pop-up does it. Needs nothing set up. */
export const websiteSignInUrl = (email?: string) =>
  withEmail(`${config.storeUrl}/customer_authentication/login?return_to=${encodeURIComponent('/pages/account')}`, email);
