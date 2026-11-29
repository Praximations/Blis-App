// The pickup place on a map. Only the iPhone has one (PickupMap.ios.tsx,
// Apple's own maps, which cost nothing). On Android an in-app map means
// Google's, which needs a Google Cloud account with a payment card, so
// Android and the web show the Directions button without a map.

import type { PickupPlace } from '@/delivery/places';

export interface PickupMapProps {
  place: PickupPlace;
  /** The map is a picture to tap, not one to pan: tapping it asks for directions. */
  onPress: () => void;
}

export const mapAvailable = () => false;

export function PickupMap(_props: PickupMapProps) {
  return null;
}
