// The car screen (Android Auto, CarPlay): docs/CAR.md.
//
// Off unless its switch is on (EXPO_PUBLIC_ANDROID_AUTO, EXPO_PUBLIC_CARPLAY).
// The same switches decide whether the car library's native half is built
// into the app, so with them off none of this loads, and in Expo Go (which
// never has it) the app carries on without a car screen.

import { Platform } from 'react-native';

import { config } from '@/config';

/** Is this build meant for the car on this kind of phone? */
export function carWanted(os: string = Platform.OS, car: { androidAuto: boolean; carPlay: boolean } = config.car): boolean {
  return (os === 'android' && car.androidAuto) || (os === 'ios' && car.carPlay);
}

let started = false;

/** Called once from the app's entry (index.js), outside any screen: the car can open the app on its own. */
export function startCar(): void {
  if (started || !carWanted()) return;
  started = true;
  try {
    // Not imported at the top on purpose: see the note above.
    /* eslint-disable @typescript-eslint/no-require-imports */
    const { connectCar } = require('./screen') as typeof import('./screen');
    const { authStore, cartStore, deliveryStore } = require('@/state/stores') as typeof import('@/state/stores');
    /* eslint-enable @typescript-eslint/no-require-imports */
    connectCar({ auth: authStore, cart: cartStore, delivery: deliveryStore });
  } catch (error) {
    // The native half isn't in this build (Expo Go, or built before the switch was turned on).
    if (__DEV__) console.warn('The car screen is switched on but not built into this app:', error);
  }
}
