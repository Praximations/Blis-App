// What the router does with an address the phone hands to the app.

import { isSignInReturn } from '@/shopify/sign-in';

export function redirectSystemPath({ path, initial }: { path: string; initial: boolean }): string | null {
  try {
    // Shopify coming back from a sign-in isn't a page: stay where we are. If
    // the phone closed the app meanwhile, start at the beginning.
    if (isSignInReturn(path)) return initial ? '/' : null;
  } catch {
    // An address that can't be read is the router's to deal with.
  }
  return path;
}
