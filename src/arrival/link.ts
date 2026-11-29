// After a pickup order is placed, find it in the customer's account so its
// ticket knows which order it is. The order can take a moment to appear,
// so it is looked for a few times; Account does the same whenever it loads.

import { getOrders } from '@/shopify/customer';
import type { AuthStore } from '@/state/auth';
import type { PickupStore } from '@/state/pickups';

export async function linkPickupOrders(auth: AuthStore, pickups: PickupStore, waits: number[] = [0, 5_000, 20_000]): Promise<void> {
  for (const wait of waits) {
    if (!pickups.hasUnlinked() || !auth.getState().session) return;
    if (wait) await new Promise((resolve) => setTimeout(resolve, wait));
    try {
      const page = await auth.request((session) => getOrders(session));
      pickups.link(page.nodes);
    } catch {
      // Offline, or signed out meanwhile: the next try, or the next visit to Account.
    }
  }
}
