// The app's stores, made once.

import { arrivalBuilt } from '@/arrival/native';
import { realPhone } from '@/arrival/phone';

import { ArrivalStore } from './arrival';
import { AuthStore } from './auth';
import { CartStore } from './cart';
import { DeliveryStore } from './delivery';
import { PickupStore } from './pickups';
import { ShelfStore } from './shelf';

export const cartStore = new CartStore();
export const deliveryStore = new DeliveryStore(cartStore);
export const authStore = new AuthStore(cartStore);
export const shelfStore = new ShelfStore();
export const pickupStore = new PickupStore();
// Arrival alerts only where this build can do them (not Expo Go, not the web).
export const arrivalStore = new ArrivalStore(pickupStore, deliveryStore, arrivalBuilt() ? realPhone : null);
