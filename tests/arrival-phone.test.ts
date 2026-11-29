// The phone's side of arrival alerts, against stand-ins for the three Expo
// modules: what is asked for and in which order, how places are watched, and
// what the background task does when the phone crosses into one.

import AsyncStorage from '@react-native-async-storage/async-storage';

import { regionId } from '@/arrival/plan';
import type { PickupTicket } from '@/arrival/tickets';

const asked: string[] = [];
const answers = { whileUsing: true, always: true, notify: true, watching: false };
const granted = (ok: boolean) => ({ granted: ok, status: ok ? 'granted' : 'denied' });

const mockLocation = {
  GeofencingEventType: { Enter: 1, Exit: 2 },
  getBackgroundPermissionsAsync: jest.fn(async () => granted(answers.always)),
  requestForegroundPermissionsAsync: jest.fn(async () => (asked.push('location while using'), granted(answers.whileUsing))),
  requestBackgroundPermissionsAsync: jest.fn(async () => (asked.push('location always'), granted(answers.always))),
  startGeofencingAsync: jest.fn(async () => void (answers.watching = true)),
  stopGeofencingAsync: jest.fn(async () => void (answers.watching = false)),
  hasStartedGeofencingAsync: jest.fn(async () => answers.watching),
};
const mockNotifications = {
  AndroidImportance: { HIGH: 6 },
  getPermissionsAsync: jest.fn(async () => granted(answers.notify)),
  requestPermissionsAsync: jest.fn(async () => (asked.push('notifications'), granted(answers.notify))),
  setNotificationChannelAsync: jest.fn(async () => (asked.push('channel'), null)),
  setNotificationHandler: jest.fn(),
  scheduleNotificationAsync: jest.fn(async () => 'id'),
};
type Executor = (body: { data?: unknown; error?: unknown }) => Promise<unknown>;
const tasks = new Map<string, Executor>();
const mockTaskManager = { defineTask: jest.fn((name: string, executor: Executor) => void tasks.set(name, executor)) };

jest.mock('@/arrival/native', () => ({
  ARRIVAL_TASK: 'blis-arrival',
  ARRIVAL_CHANNEL: 'arrival',
  arrivalBuilt: () => true,
  location: () => mockLocation,
  notifications: () => mockNotifications,
  taskManager: () => mockTaskManager,
}));

const { realPhone } = jest.requireActual('@/arrival/phone') as typeof import('@/arrival/phone');

const region = { identifier: 'blis-pickup-1', latitude: 26.7, longitude: -80.2, radius: 250, notifyOnEnter: true, notifyOnExit: false };

beforeEach(() => {
  asked.length = 0;
  Object.assign(answers, { whileUsing: true, always: true, notify: true, watching: false });
  jest.clearAllMocks();
});

describe('what the phone is asked', () => {
  it('location while using the app first, then at all times, then notifications', async () => {
    expect(await realPhone.ask()).toBe(true);
    expect(asked.filter((step) => step !== 'channel')).toEqual(['location while using', 'location always', 'notifications']);
  });

  it('stops at the first no, and asks for nothing further', async () => {
    answers.whileUsing = false;
    expect(await realPhone.ask()).toBe(false);
    expect(asked).toEqual(['location while using']);

    asked.length = 0;
    Object.assign(answers, { whileUsing: true, always: false });
    expect(await realPhone.ask()).toBe(false);
    expect(asked).toEqual(['location while using', 'location always']);
  });

  it('needs notifications too: an alert nobody sees is no alert', async () => {
    answers.notify = false;
    expect(await realPhone.ask()).toBe(false);
    expect(await realPhone.allowed()).toBe(false);
  });

  it('checking what is allowed asks nothing', async () => {
    expect(await realPhone.allowed()).toBe(true);
    expect(asked).toEqual([]);
    answers.always = false;
    expect(await realPhone.allowed()).toBe(false);
  });

  it('a phone that fails to answer counts as no', async () => {
    mockLocation.requestForegroundPermissionsAsync.mockRejectedValueOnce(new Error('no location services'));
    expect(await realPhone.ask()).toBe(false);
    mockLocation.getBackgroundPermissionsAsync.mockRejectedValueOnce(new Error('broken'));
    expect(await realPhone.allowed()).toBe(false);
  });
});

describe('watching places', () => {
  it('watches exactly the places given, and stops when there are none', async () => {
    await realPhone.watch([region]);
    expect(mockLocation.startGeofencingAsync).toHaveBeenCalledWith('blis-arrival', [region]);
    await realPhone.watch([]);
    expect(mockLocation.stopGeofencingAsync).toHaveBeenCalledWith('blis-arrival');
  });

  it("doesn't stop what was never started", async () => {
    await realPhone.watch([]);
    expect(mockLocation.stopGeofencingAsync).not.toHaveBeenCalled();
  });
});

describe('the background task', () => {
  const ticket: PickupTicket = {
    startedAt: 1,
    placedAt: 2,
    // Whatever day the test runs on is the pickup day.
    date: '',
    place: 'Swank Farmers Market',
    details: '10 am – 1 pm · 14311 North Road, Loxahatchee Groves',
    locationId: '',
    orderId: 'gid://shopify/Order/1042',
    orderName: '#1042',
  };

  it('is known as soon as the app loads, and shows the notification on arriving', async () => {
    const { shopToday } = jest.requireActual('@/arrival/plan') as typeof import('@/arrival/plan');
    const { config } = jest.requireActual('@/config') as typeof import('@/config');
    await AsyncStorage.setItem('blis.pickups.v1', JSON.stringify([{ ...ticket, date: shopToday(config.timeZone, new Date()) }]));

    // Loading the file is all it takes (the app's entry does this).
    jest.requireActual('@/arrival/task');
    const task = tasks.get('blis-arrival')!;
    expect(task).toBeDefined();
    expect(mockNotifications.setNotificationHandler).toHaveBeenCalled();

    // Leaving a place, or an error from the phone: nothing.
    await task({ data: { eventType: mockLocation.GeofencingEventType.Exit, region: { identifier: regionId(ticket) } } });
    await task({ error: new Error('location off') });
    expect(mockNotifications.scheduleNotificationAsync).not.toHaveBeenCalled();

    await task({ data: { eventType: mockLocation.GeofencingEventType.Enter, region: { identifier: regionId(ticket) } } });
    expect(mockNotifications.scheduleNotificationAsync).toHaveBeenCalledTimes(1);
    expect(mockNotifications.scheduleNotificationAsync).toHaveBeenCalledWith({
      content: {
        title: "You've arrived at Swank Farmers Market",
        body: 'Order #1042 is ready. Tap to show it.',
        data: { blisArrival: true, orderId: 'gid://shopify/Order/1042' },
        sound: true,
      },
      trigger: { channelId: 'arrival' },
    });

    // A second crossing the same day: not again.
    await task({ data: { eventType: mockLocation.GeofencingEventType.Enter, region: { identifier: regionId(ticket) } } });
    expect(mockNotifications.scheduleNotificationAsync).toHaveBeenCalledTimes(1);
  });
});
