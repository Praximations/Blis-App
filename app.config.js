// What app.json can't say on its own.
//
// Sign-in: Shopify sends a customer back to shop.<shop id>.app://callback,
// so the app must answer to that address. It is built here from the same
// shop id the code uses (EXPO_PUBLIC_SHOPIFY_SHOP_ID), so the two can't
// drift apart.
//
// Arrival alerts for pickup orders (scripts/lib/arrival.cjs): the words the
// phone shows when it asks for location, and, on Android, the permission to
// use it while the app is closed. Where the alerts are switched off, the
// app is built without any location permission at all.
//
// The car screen: when Android Auto or CarPlay is switched on
// (scripts/lib/car.cjs), plugins/with-car.js adds what the native app needs
// for it. With both off, nothing here changes the app.

const { ANDROID_LOCATION_PERMISSIONS, LOCATION_QUESTIONS, arrivalSettings } = require('./scripts/lib/arrival.cjs');
const { carSettings } = require('./scripts/lib/car.cjs');

const DEFAULT_SHOP_ID = '95581405551';

// Expo's template asks for these on Android; the app uses none of them. The
// first ("display over other apps") is for React Native's error screen while
// developing, and a debug build adds it back by itself.
const UNUSED_ANDROID_PERMISSIONS = [
  'android.permission.SYSTEM_ALERT_WINDOW',
  'android.permission.READ_EXTERNAL_STORAGE',
  'android.permission.WRITE_EXTERNAL_STORAGE',
];

module.exports = ({ config }) => {
  const shopId = (process.env.EXPO_PUBLIC_SHOPIFY_SHOP_ID || DEFAULT_SHOP_ID).trim();
  const arrival = arrivalSettings();
  const car = carSettings();
  const problems = [...arrival.problems, ...car.problems];
  if (problems.length) throw new Error(`Settings (.env):\n  ${problems.join('\n  ')}`);

  const plugins = [
    ...(config.plugins ?? []),
    [
      'expo-location',
      {
        locationWhenInUsePermission: LOCATION_QUESTIONS.whileUsing,
        locationAlwaysAndWhenInUsePermission: LOCATION_QUESTIONS.always,
        locationAlwaysPermission: LOCATION_QUESTIONS.always,
        // Not used by the app, so not declared: the phone's motion sensors, and
        // asking for a more precise location for a moment.
        motionUsagePermission: false,
        locationFullAccuracyPermission: false,
        // Watching a place (a geofence) needs no "location" background mode on
        // iPhone and no foreground service on Android: neither is declared, so
        // neither has to be justified at review.
        isIosBackgroundLocationEnabled: false,
        isAndroidBackgroundLocationEnabled: arrival.android,
        isAndroidForegroundServiceEnabled: false,
      },
    ],
    [
      'expo-notifications',
      {
        icon: './assets/images/notification-icon.png',
        color: '#ba9561',
        // The only notification is the app's own "You've arrived": nothing is pushed from a server.
        enableRemoteNotifications: false,
      },
    ],
  ];
  if (car.androidAuto || car.carPlay) plugins.push(['./plugins/with-car', { androidAuto: car.androidAuto, carPlay: car.carPlay }]);

  return {
    ...config,
    scheme: ['blisfarms', `shop.${shopId}.app`],
    android: {
      ...config.android,
      blockedPermissions: [
        ...(config.android?.blockedPermissions ?? []),
        ...UNUSED_ANDROID_PERMISSIONS,
        ...(arrival.android ? [] : ANDROID_LOCATION_PERMISSIONS),
      ],
    },
    plugins,
  };
};
