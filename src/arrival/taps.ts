// Tapping the arrival notification opens the order it is about.

import { router } from 'expo-router';
import { useEffect } from 'react';

import { arrivalBuilt, notifications } from './native';
import type { ArrivalTapData } from './task';

/** Where a tapped notification leads; null when it isn't one of ours. */
export function tapTarget(data: unknown): { orderId: string | null } | null {
  if (!data || typeof data !== 'object' || (data as Partial<ArrivalTapData>).blisArrival !== true) return null;
  const orderId = (data as Partial<ArrivalTapData>).orderId;
  return { orderId: typeof orderId === 'string' && orderId ? orderId : null };
}

/**
 * Listens for taps once the shop's screens can be shown (`open`): a tap
 * that started the app waits for sign-in to be read, or done, first.
 */
export function useArrivalTaps(open: boolean) {
  useEffect(() => {
    if (!open || !arrivalBuilt()) return;
    const Notifications = notifications();
    const follow = (response: { notification?: { request?: { content?: { data?: unknown } } } } | null | undefined) => {
      const target = tapTarget(response?.notification?.request?.content?.data);
      if (!target) return;
      // Forgotten once followed, so coming back to the app later doesn't open the order again.
      Notifications.clearLastNotificationResponse();
      if (target.orderId) router.push({ pathname: '/orders/[id]', params: { id: target.orderId } });
      else router.navigate('/account');
    };
    // The tap that opened the app, then any while it is open.
    follow(Notifications.getLastNotificationResponse());
    const subscription = Notifications.addNotificationResponseReceivedListener(follow);
    return () => subscription.remove();
  }, [open]);
}
