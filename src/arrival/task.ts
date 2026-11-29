// What happens when the phone crosses into a watched pickup place: the
// "You've arrived" notification.
//
// The phone can wake the app for this while it is closed, so the task has
// to be known the moment the app's code loads: this file is imported by the
// entry (index.js), not by a screen. Where the build can't do arrival
// alerts it does nothing.

import { config } from '@/config';
import { pickupStore } from '@/state/stores';
import type { PickupStore } from '@/state/pickups';

import { ARRIVAL_CHANNEL, ARRIVAL_TASK, arrivalBuilt, location, notifications, taskManager } from './native';
import { ensureArrivalChannel } from './phone';
import { arrivalNotice, shopToday, ticketOfRegion, type ArrivalNotice } from './plan';

/** What rides on the notification, for when it is tapped (src/arrival/taps.ts). */
export interface ArrivalTapData {
  blisArrival: true;
  orderId: string | null;
}

/**
 * The phone entered a watched place. Shows the notice if this is the day,
 * once. Answers whether it did.
 */
export async function announceArrival(
  regionIdentifier: string | null | undefined,
  deps: { pickups: PickupStore; today: string; show: (notice: ArrivalNotice) => Promise<void> },
): Promise<boolean> {
  await deps.pickups.start();
  const ticket = ticketOfRegion(deps.pickups.getState().tickets, regionIdentifier);
  const notice = arrivalNotice(ticket, deps.today);
  if (!ticket || !notice) return false;
  // Marked first: a second crossing while the notice is on its way mustn't show another.
  deps.pickups.markAnnounced(ticket.startedAt);
  await deps.show(notice);
  return true;
}

async function show(notice: ArrivalNotice) {
  const data: ArrivalTapData = { blisArrival: true, orderId: notice.orderId };
  await ensureArrivalChannel().catch(() => undefined);
  await notifications().scheduleNotificationAsync({
    content: { title: notice.title, body: notice.body, data: { ...data }, sound: true },
    // Now, on Android's "Pickup arrival" channel.
    trigger: { channelId: ARRIVAL_CHANNEL },
  });
}

if (arrivalBuilt()) {
  const Notifications = notifications();
  // Shown as a banner even while the app is open: arriving with the app in hand counts too.
  Notifications.setNotificationHandler({
    handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false }),
  });

  const { GeofencingEventType } = location();
  taskManager().defineTask<{ eventType: number; region: { identifier?: string } }>(ARRIVAL_TASK, async ({ data, error }) => {
    if (error || !data || data.eventType !== GeofencingEventType.Enter) return;
    await announceArrival(data.region?.identifier, { pickups: pickupStore, today: shopToday(config.timeZone, new Date()), show }).catch(
      () => false,
    );
  });
}
