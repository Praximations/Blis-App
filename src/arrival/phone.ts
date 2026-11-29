// What arrival alerts ask of the phone: three permissions, and a set of
// places to watch. Kept behind this small interface so the rest can be
// tested without a phone.

import { Linking, Platform } from 'react-native';

import { ARRIVAL_CHANNEL, ARRIVAL_TASK, location, notifications } from './native';
import type { ArrivalRegion } from './plan';

export interface ArrivalPhone {
  /** Is everything allowed (location at all times, and notifications)? Doesn't ask. */
  allowed(): Promise<boolean>;
  /** Asks for what is missing, one thing at a time; answers whether everything is now allowed. */
  ask(): Promise<boolean>;
  /** Watches exactly these places, replacing any watched before. None stops the watching. */
  watch(regions: ArrivalRegion[]): Promise<void>;
  /** The app's page in the phone's settings, where a refusal can be undone. */
  openSettings(): void;
}

/** Android's "Pickup arrival" channel. Making it again changes nothing. */
export async function ensureArrivalChannel() {
  if (Platform.OS !== 'android') return;
  const Notifications = notifications();
  // Android only asks about notifications once the app has a channel to show them on.
  await Notifications.setNotificationChannelAsync(ARRIVAL_CHANNEL, {
    name: 'Pickup arrival',
    description: 'Tells you when you reach the pickup place with an order waiting.',
    importance: Notifications.AndroidImportance.HIGH,
  });
}

export const realPhone: ArrivalPhone = {
  async allowed() {
    try {
      const [always, notify] = await Promise.all([location().getBackgroundPermissionsAsync(), notifications().getPermissionsAsync()]);
      return always.granted && notify.granted;
    } catch {
      return false;
    }
  },

  async ask() {
    try {
      const Location = location();
      // In this order: the phone only offers "at all times" to an app that may already use location.
      const whileUsing = await Location.requestForegroundPermissionsAsync();
      if (!whileUsing.granted) return false;
      const always = await Location.requestBackgroundPermissionsAsync();
      if (!always.granted) return false;
      await ensureArrivalChannel();
      const notify = await notifications().requestPermissionsAsync();
      return notify.granted;
    } catch {
      return false;
    }
  },

  async watch(regions) {
    const Location = location();
    if (regions.length) {
      await Location.startGeofencingAsync(ARRIVAL_TASK, regions);
    } else if (await Location.hasStartedGeofencingAsync(ARRIVAL_TASK)) {
      await Location.stopGeofencingAsync(ARRIVAL_TASK);
    }
  },

  openSettings() {
    void Linking.openSettings().catch(() => undefined);
  },
};
