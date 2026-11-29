// Directions to a place, in the maps app the customer prefers.
//
// Each choice is a plain web address. A phone that has the app opens it
// there; one that doesn't opens the same directions in the browser. Nothing
// is asked of the phone (no location, no list of installed apps).

import { Linking, Platform } from 'react-native';

export type MapsApp = 'apple' | 'google' | 'waze';

export interface Destination {
  /** "Swank Farmers Market" */
  name: string;
  /** Name and street, as a maps search finds it. '' when not known. */
  address: string;
  /** Where exactly, when known. */
  coordinates?: { latitude: number; longitude: number } | null;
}

export interface DirectionsOption {
  app: MapsApp;
  /** "Apple Maps" */
  label: string;
  url: string;
}

const LABELS: Record<MapsApp, string> = { apple: 'Apple Maps', google: 'Google Maps', waze: 'Waze' };

/** Can directions be given at all? Needs a street address or a pin. */
export const canDirect = (to: Destination | null | undefined): to is Destination => !!to && (!!to.address || !!to.coordinates);

/**
 * The maps apps on offer for a destination, in the order shown: the
 * phone's own first. Apple Maps isn't offered on Android, where it doesn't
 * exist.
 *
 * Apple Maps and Google Maps are given the name and street, which they find
 * reliably and show by name. Waze is given the pin when there is one: its
 * own search for a rural address can land well off the mark.
 */
export function directionsOptions(to: Destination, os: string = Platform.OS, { startNow = false } = {}): DirectionsOption[] {
  if (!canDirect(to)) return [];
  const pin = to.coordinates ? `${to.coordinates.latitude},${to.coordinates.longitude}` : '';
  const where = encodeURIComponent(to.address || pin);
  const urls: Record<MapsApp, string> = {
    apple: `https://maps.apple.com/?daddr=${where}&dirflg=d`,
    // (On a car's screen there is no looking the route over first: it starts.)
    google: `https://www.google.com/maps/dir/?api=1&destination=${where}&travelmode=driving${startNow ? '&dir_action=navigate' : ''}`,
    waze: pin ? `https://waze.com/ul?ll=${encodeURIComponent(pin)}&navigate=yes` : `https://waze.com/ul?q=${where}&navigate=yes`,
  };
  const apps: MapsApp[] = os === 'android' ? ['google', 'waze'] : os === 'ios' ? ['apple', 'google', 'waze'] : ['google', 'apple', 'waze'];
  return apps.map((app) => ({ app, label: LABELS[app], url: urls[app] }));
}

/** Opens the directions: in the app if the phone has it, otherwise in the browser. */
export async function openDirections(option: Pick<DirectionsOption, 'url'>): Promise<void> {
  if (Platform.OS === 'web') {
    window.open(option.url, '_blank', 'noopener');
    return;
  }
  await Linking.openURL(option.url).catch(() => undefined);
}
