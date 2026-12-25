// Arrival alerts in the build: the switch, the permissions it adds or takes
// out, and the words the phone shows when it asks.

import { arrivalAlertsFrom } from '@/config';

/* eslint-disable @typescript-eslint/no-require-imports */
const { ANDROID_LOCATION_PERMISSIONS, LOCATION_QUESTIONS, arrivalFrom } = require('../scripts/lib/arrival.cjs') as {
  ANDROID_LOCATION_PERMISSIONS: string[];
  LOCATION_QUESTIONS: { whileUsing: string; always: string };
  arrivalFrom(value?: string): { ios: boolean; android: boolean; problems: string[] };
};
const packageJson = require('../package.json') as { expo?: { autolinking?: { android?: { exclude?: string[] } } }; main: string };
/* eslint-enable @typescript-eslint/no-require-imports */

// Never needed, whatever the settings: Expo's template asks for them.
const UNUSED = ['android.permission.SYSTEM_ALERT_WINDOW', 'android.permission.READ_EXTERNAL_STORAGE', 'android.permission.WRITE_EXTERNAL_STORAGE'];

type Plugin = string | [string, Record<string, unknown>];
type AppConfig = (input: { config: { plugins: Plugin[]; android?: object } }) => { plugins: Plugin[]; android: { blockedPermissions: string[] } };

function appConfig(setting: string) {
  const before = process.env.EXPO_PUBLIC_ARRIVAL_ALERTS;
  process.env.EXPO_PUBLIC_ARRIVAL_ALERTS = setting;
  try {
    let built!: ReturnType<AppConfig>;
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    jest.isolateModules(() => (built = (require('../app.config.js') as AppConfig)({ config: { plugins: ['expo-router'] } })));
    return built;
  } finally {
    if (before === undefined) delete process.env.EXPO_PUBLIC_ARRIVAL_ALERTS;
    else process.env.EXPO_PUBLIC_ARRIVAL_ALERTS = before;
  }
}
const options = (config: ReturnType<AppConfig>, name: string) =>
  (config.plugins.find((plugin) => Array.isArray(plugin) && plugin[0] === name) as [string, Record<string, unknown>] | undefined)?.[1];

describe('the switch', () => {
  it('is on for both kinds of phone unless it says otherwise', () => {
    expect(arrivalFrom()).toEqual({ ios: true, android: true, problems: [] });
    expect(arrivalFrom('on')).toMatchObject({ ios: true, android: true });
    expect(arrivalFrom(' iOS ')).toMatchObject({ ios: true, android: false });
    expect(arrivalFrom('android')).toMatchObject({ ios: false, android: true });
    expect(arrivalFrom('off')).toMatchObject({ ios: false, android: false });
  });

  it('a value that means nothing leaves it on, and is reported', () => {
    expect(arrivalFrom('maybe')).toMatchObject({ ios: true, android: true });
    expect(arrivalFrom('maybe').problems).toHaveLength(1);
    expect(() => appConfig('maybe')).toThrow(/EXPO_PUBLIC_ARRIVAL_ALERTS is "maybe"/);
  });

  it('the app and the build read it the same way', () => {
    for (const value of [undefined, '', 'on', 'ios', 'android', 'off', 'IOS']) {
      const { ios, android } = arrivalFrom(value);
      expect(arrivalAlertsFrom(value)).toEqual({ ios, android });
    }
  });
});

describe('what the build asks of the phone', () => {
  it('on: location while the app is closed on Android, and nothing more than a geofence needs', () => {
    const config = appConfig('');
    expect(options(config, 'expo-location')).toMatchObject({
      isAndroidBackgroundLocationEnabled: true,
      // No "location" background mode and no foreground service: nothing extra to justify at review.
      isIosBackgroundLocationEnabled: false,
      isAndroidForegroundServiceEnabled: false,
    });
    expect(config.android.blockedPermissions).toEqual(UNUSED);
  });

  it('off on Android: built without any location permission, so there is nothing for Google to review', () => {
    for (const setting of ['off', 'ios']) {
      const config = appConfig(setting);
      expect(options(config, 'expo-location')).toMatchObject({ isAndroidBackgroundLocationEnabled: false });
      expect(config.android.blockedPermissions).toEqual([...UNUSED, ...ANDROID_LOCATION_PERMISSIONS]);
    }
    expect(ANDROID_LOCATION_PERMISSIONS).toContain('android.permission.ACCESS_BACKGROUND_LOCATION');
  });

  it("says what the location is for, in the phone's own question", () => {
    const location = options(appConfig(''), 'expo-location')!;
    expect(location.locationWhenInUsePermission).toBe(LOCATION_QUESTIONS.whileUsing);
    expect(location.locationAlwaysAndWhenInUsePermission).toBe(LOCATION_QUESTIONS.always);
    expect(location.locationAlwaysPermission).toBe(LOCATION_QUESTIONS.always);
    // Nothing is declared that the app doesn't use (the phone's motion sensors, for one).
    expect(location).toMatchObject({ motionUsagePermission: false, locationFullAccuracyPermission: false });
    for (const question of Object.values(LOCATION_QUESTIONS)) expect(question).toMatch(/arrived at the pickup place/);
    expect(LOCATION_QUESTIONS.always).toMatch(/when the app is closed/);
  });

  it('notifications are the app\'s own: no push from a server is set up', () => {
    expect(options(appConfig(''), 'expo-notifications')).toMatchObject({ enableRemoteNotifications: false, icon: './assets/images/notification-icon.png' });
  });

  it("keeps Google's map out of the Android app: the in-app map is Apple's, on iPhone", () => {
    expect(packageJson.expo?.autolinking?.android?.exclude).toEqual(['expo-maps']);
  });
});
