// The phone's side of arrival alerts: is it in this build, and the three
// Expo modules it uses, loaded only when it is.
//
// It needs a real build: Expo Go can't watch a place in the background, and
// a browser can't at all. There the feature switches itself off and none
// of this is loaded.

import { Platform } from 'react-native';

import { config } from '@/config';
import { hasNativeModule, isExpoGo } from '@/lib/native';

/** The background task the phone wakes when it crosses into a watched place. */
export const ARRIVAL_TASK = 'blis-arrival';
/** Android's notification channel for it (what the customer sees in the phone's settings). */
export const ARRIVAL_CHANNEL = 'arrival';

let built: boolean | null = null;

/** Can this build do arrival alerts? Worked out once. */
export function arrivalBuilt(): boolean {
  built ??= check();
  return built;
}

function check(): boolean {
  if (Platform.OS !== 'ios' && Platform.OS !== 'android') return false;
  if (!config.arrivalAlerts[Platform.OS]) return false;
  if (isExpoGo()) return false;
  if (!hasNativeModule('ExpoLocation') || !hasNativeModule('ExpoTaskManager') || !hasNativeModule('ExpoNotificationScheduler')) return false;
  try {
    // A build made before one of the three was added would fail here: better no alerts than a broken screen.
    location();
    notifications();
    taskManager();
    return true;
  } catch {
    return false;
  }
}

/* eslint-disable @typescript-eslint/no-require-imports */
export const location = () => require('expo-location') as typeof import('expo-location');
export const notifications = () => require('expo-notifications') as typeof import('expo-notifications');
export const taskManager = () => require('expo-task-manager') as typeof import('expo-task-manager');
/* eslint-enable @typescript-eslint/no-require-imports */
