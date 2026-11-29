// Arrival alerts ("You've arrived at Swank Farmers Market") at build time.
//
//   EXPO_PUBLIC_ARRIVAL_ALERTS=         on, on both kinds of phone (the default)
//   EXPO_PUBLIC_ARRIVAL_ALERTS=ios      iPhone only
//   EXPO_PUBLIC_ARRIVAL_ALERTS=android  Android only
//   EXPO_PUBLIC_ARRIVAL_ALERTS=off      neither
//
// The alert needs the phone's permission to use location while the app is
// closed, which both app stores review (docs/SETUP.md, part 4). Where it is
// off, the app is built without that permission, so there is nothing for a
// store to review: the way out if one of them says no.
//
// src/config.ts reads the same setting for the app itself (arrivalAlertsFrom).

const { settingsReader } = require('./env.cjs');

/** What the setting says, from a plain value: the part with the rules in it. */
function arrivalFrom(value) {
  const asked = String(value ?? '').trim().toLowerCase();
  const problems = [];
  if (asked && !['on', 'off', 'ios', 'android'].includes(asked)) {
    problems.push(`EXPO_PUBLIC_ARRIVAL_ALERTS is "${asked}": write ios, android or off, or leave it empty for both.`);
  }
  return {
    ios: asked !== 'off' && asked !== 'android',
    android: asked !== 'off' && asked !== 'ios',
    problems,
  };
}

const arrivalSettings = (root) => arrivalFrom(settingsReader(root)('EXPO_PUBLIC_ARRIVAL_ALERTS'));

/** What the phone shows when it asks. Apple's reviewers read these: they say what for, and where the data goes. */
const LOCATION_QUESTIONS = {
  whileUsing: 'Blis Farms uses your location to tell you when you have arrived at the pickup place for your order.',
  always:
    'Blis Farms uses your location, also when the app is closed, to tell you when you have arrived at the pickup place for your order. Your location stays on your phone.',
};

/** Android's location permissions: taken out of a build that has arrival alerts off. */
const ANDROID_LOCATION_PERMISSIONS = [
  'android.permission.ACCESS_FINE_LOCATION',
  'android.permission.ACCESS_COARSE_LOCATION',
  'android.permission.ACCESS_BACKGROUND_LOCATION',
];

module.exports = { ANDROID_LOCATION_PERMISSIONS, LOCATION_QUESTIONS, arrivalFrom, arrivalSettings };
