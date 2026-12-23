// Directions: which maps apps are offered, and the links they open.

import { BUNDLED_RULES } from '@/delivery/bundled-rules';
import { pickupAddress, pickupPlaces, placeOf, slotCoordinates, validCoordinates } from '@/delivery/places';
import { parseRules } from '@/delivery/rules';
import type { Rules, Slot } from '@/delivery/types';
import { canDirect, directionsOptions, type Destination } from '@/lib/directions';

const swank: Destination = {
  name: 'Swank Farmers Market',
  address: 'Swank Farmers Market, 14311 North Road, Loxahatchee Groves',
  coordinates: { latitude: 26.737397, longitude: -80.268631 },
};
const where = 'Swank%20Farmers%20Market%2C%2014311%20North%20Road%2C%20Loxahatchee%20Groves';

describe('the maps apps on offer', () => {
  it('iPhone: Apple Maps first, then Google Maps and Waze', () => {
    expect(directionsOptions(swank, 'ios').map((o) => o.label)).toEqual(['Apple Maps', 'Google Maps', 'Waze']);
  });

  it("Android: Google Maps and Waze (Apple Maps doesn't exist there)", () => {
    expect(directionsOptions(swank, 'android').map((o) => o.app)).toEqual(['google', 'waze']);
  });

  it('a browser: all three', () => {
    expect(directionsOptions(swank, 'web').map((o) => o.app)).toEqual(['google', 'apple', 'waze']);
  });

  it('none without an address or a pin', () => {
    const nowhere = { name: 'The Farm', address: '', coordinates: null };
    expect(canDirect(nowhere)).toBe(false);
    expect(directionsOptions(nowhere, 'ios')).toEqual([]);
    expect(canDirect(null)).toBe(false);
    expect(canDirect(swank)).toBe(true);
  });
});

describe('the links', () => {
  const link = (app: string, to = swank, os = 'ios', options = {}) => directionsOptions(to, os, options).find((o) => o.app === app)!.url;

  it('are plain web addresses: the app if the phone has it, the browser if not', () => {
    for (const os of ['ios', 'android', 'web']) {
      for (const option of directionsOptions(swank, os)) expect(option.url).toMatch(/^https:\/\//);
    }
  });

  it('Apple Maps and Google Maps go by name and street, driving', () => {
    expect(link('apple')).toBe(`https://maps.apple.com/?daddr=${where}&dirflg=d`);
    expect(link('google')).toBe(`https://www.google.com/maps/dir/?api=1&destination=${where}&travelmode=driving`);
  });

  it('Waze goes by the pin, so it lands on the right spot', () => {
    expect(link('waze')).toBe('https://waze.com/ul?ll=26.737397%2C-80.268631&navigate=yes');
  });

  it('Waze falls back to the address when a place has no pin', () => {
    expect(link('waze', { ...swank, coordinates: null })).toBe(`https://waze.com/ul?q=${where}&navigate=yes`);
  });

  it('a place with a pin but no street still gets directions, by the pin', () => {
    const pinned = { name: 'The Farm', address: '', coordinates: { latitude: 26.7, longitude: -80.2 } };
    expect(link('google', pinned)).toBe('https://www.google.com/maps/dir/?api=1&destination=26.7%2C-80.2&travelmode=driving');
    expect(link('apple', pinned)).toBe('https://maps.apple.com/?daddr=26.7%2C-80.2&dirflg=d');
  });

  it("on a car's screen Google Maps starts at once", () => {
    expect(link('google', swank, 'android', { startNow: true })).toMatch(/&dir_action=navigate$/);
    expect(link('google', swank, 'android')).not.toMatch(/dir_action/);
  });
});

describe('where the pickup place is', () => {
  const pickup = (slot: Partial<Slot>): Slot => ({
    day: 'saturday',
    type: 'pickup',
    location: 'Swank Farmers Market',
    details: '10 am – 1 pm · 14311 North Road, Loxahatchee Groves',
    cutoffDay: 'thursday',
    cutoffHour: 12,
    areas: [],
    times: [],
    ...slot,
  });
  const rulesWith = (slots: Slot[]): Rules => ({ ...BUNDLED_RULES, slots });

  it('the rules shipped in the app carry the pin', () => {
    const [place] = pickupPlaces(BUNDLED_RULES);
    expect(place).toMatchObject({ name: 'Swank Farmers Market', days: 'Saturday', hours: '10 am – 1 pm', orderBy: 'Thursday noon' });
    expect(place.address).toBe(`${swank.address}, 33470`);
    expect(place.coordinates).toEqual(swank.coordinates);
  });

  it("rules published without a pin keep the app's own for the same place", () => {
    expect(pickupPlaces(rulesWith([pickup({})]))[0].coordinates).toEqual(swank.coordinates);
    // A pin in the published rules wins.
    expect(pickupPlaces(rulesWith([pickup({ latitude: 26.5, longitude: -80.1 })]))[0].coordinates).toEqual({ latitude: 26.5, longitude: -80.1 });
    // A place the app has never heard of has none.
    expect(pickupPlaces(rulesWith([pickup({ location: 'New Market' })]))[0].coordinates).toBeNull();
  });

  it('lists a place once, whatever its days', () => {
    const places = pickupPlaces(rulesWith([pickup({}), pickup({ day: 'wednesday' }), pickup({ location: 'The Farm', details: '9 am – 5 pm' })]));
    expect(places.map((p) => `${p.name}: ${p.days}`)).toEqual(['Swank Farmers Market: Saturday and Wednesday', 'The Farm: Saturday']);
    expect(places[1].address).toBe('');
  });

  it("an order keeps its place's directions even after the place has left the rules", () => {
    const booked = { name: 'Old Barn', details: '9 am – 11 am · 12 Mill Lane, Wellington', locationId: '' };
    const place = placeOf(rulesWith([pickup({})]), booked);
    expect(place).toMatchObject({ name: 'Old Barn', hours: '9 am – 11 am', address: 'Old Barn, 12 Mill Lane, Wellington', coordinates: null });
    // One still in the rules is taken from them, pin and all.
    expect(placeOf(BUNDLED_RULES, { name: 'swank farmers market', details: '' }).coordinates).toEqual(swank.coordinates);
  });

  it('reads the address out of a place\'s details', () => {
    expect(pickupAddress('Swank Farmers Market', '10 am – 1 pm · 14311 North Road, Loxahatchee Groves')).toBe(swank.address);
    expect(pickupAddress('The Farm', '9 am – 5 pm')).toBe('');
  });

  it('only believes coordinates that are somewhere', () => {
    expect(validCoordinates(26.7, -80.2)).toEqual({ latitude: 26.7, longitude: -80.2 });
    expect(validCoordinates(0, 0)).toBeNull();
    expect(validCoordinates(126, -80)).toBeNull();
    expect(validCoordinates('26.7', -80.2)).toBeNull();
    expect(validCoordinates(NaN, 1)).toBeNull();
    expect(slotCoordinates({ location: 'Nowhere', latitude: 0, longitude: 0 })).toBeNull();
  });

  it('takes coordinates from rules someone else wrote, when they are well formed', () => {
    const raw = (extra: object) => ({ slots: [{ day: 'saturday', type: 'pickup', location: 'New Market', details: '', cutoffDay: 'thursday', cutoffHour: 12, ...extra }] });
    expect(parseRules(raw({ latitude: 26.6, longitude: -80.3 }))?.slots[0]).toMatchObject({ latitude: 26.6, longitude: -80.3 });
    expect(parseRules(raw({ latitude: '26.6', longitude: '-80.3' }))?.slots[0]).toMatchObject({ latitude: 26.6, longitude: -80.3 });
    for (const junk of [{}, { latitude: '', longitude: '' }, { latitude: null, longitude: null }, { latitude: 'north', longitude: 'west' }, { latitude: 26.6 }]) {
      const slot = parseRules(raw(junk))?.slots[0];
      expect(slot).toBeDefined();
      expect(slot).not.toHaveProperty('latitude');
      expect(slot).not.toHaveProperty('longitude');
    }
  });
});
