// The car switches: what they turn on in the app and in the native build.

import { carWanted } from '@/car';

// The build's own files are plain Node scripts, loaded here the way the build loads them.
/* eslint-disable @typescript-eslint/no-require-imports */
const { execFileSync } = require('child_process') as { execFileSync(file: string, args: string[], options: { encoding: 'utf8' }): string };
const expoFolder = (require as unknown as { resolve(id: string): string }).resolve('expo/package.json').replace(/package\.json$/, '');
/* eslint-enable @typescript-eslint/no-require-imports */

// eslint-disable-next-line @typescript-eslint/no-require-imports
const { carFrom } = require('../scripts/lib/car.cjs') as {
  carFrom(auto?: string, play?: string): { androidAuto: boolean; carPlay: string | null; carPlayEntitlement: string | null; problems: string[] };
};
// eslint-disable-next-line @typescript-eslint/no-require-imports
const plugin = require('../plugins/with-car.js') as {
  carPlayAppDelegate(source: string): string;
  sceneManifest(): { UISceneConfigurations: Record<string, { UISceneDelegateClassName: string }[]> };
  UNUSED_PERMISSIONS: string[];
};

/** Loads a config file the way the build does, with these settings in the environment. */
function withSettings<T>(settings: Record<string, string>, load: () => T): T {
  const names = ['EXPO_PUBLIC_ANDROID_AUTO', 'EXPO_PUBLIC_CARPLAY', 'EXPO_PUBLIC_ARRIVAL_ALERTS'];
  const before = names.map((name) => process.env[name]);
  names.forEach((name) => (process.env[name] = settings[name] ?? ''));
  try {
    let loaded!: T;
    jest.isolateModules(() => (loaded = load()));
    return loaded;
  } finally {
    names.forEach((name, i) => (before[i] === undefined ? delete process.env[name] : (process.env[name] = before[i])));
  }
}

describe('the two switches', () => {
  it('are off unless they say otherwise', () => {
    expect(carFrom()).toEqual({ androidAuto: false, carPlay: null, carPlayEntitlement: null, problems: [] });
    expect(carFrom('off', 'off')).toMatchObject({ androidAuto: false, carPlay: null, problems: [] });
  });

  it('CarPlay names the entitlement Apple granted', () => {
    expect(carFrom(' On ', 'Driving-Task')).toMatchObject({
      androidAuto: true,
      carPlay: 'driving-task',
      carPlayEntitlement: 'com.apple.developer.carplay-driving-task',
    });
    expect(carFrom('', 'quick-ordering').carPlayEntitlement).toBe('com.apple.developer.carplay-quick-ordering');
  });

  it('a value that means nothing turns nothing on, and is reported', () => {
    const car = carFrom('yes', 'navigation');
    expect(car).toMatchObject({ androidAuto: false, carPlay: null });
    expect(car.problems).toHaveLength(2);
  });

  it('each applies to its own kind of phone only', () => {
    const android = { androidAuto: true, carPlay: false };
    const apple = { androidAuto: false, carPlay: true };
    expect(carWanted('android', android)).toBe(true);
    expect(carWanted('ios', android)).toBe(false);
    expect(carWanted('ios', apple)).toBe(true);
    expect(carWanted('android', apple)).toBe(false);
    expect(carWanted('web', { androidAuto: true, carPlay: true })).toBe(false);
  });
});

describe('the native build', () => {
  type Linking = { dependencies: Record<string, { platforms: Record<string, null | undefined> }> };
  const linking = (settings: Record<string, string>) =>
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    withSettings(settings, () => require('../react-native.config.js') as Linking).dependencies;
  const LIBRARIES = ['@iternio/react-native-auto-play', 'react-native-nitro-modules'];

  it('leaves the car library out altogether while both switches are off', () => {
    const off = linking({});
    for (const name of LIBRARIES) expect(off[name].platforms).toEqual({ ios: null, android: null });
  });

  it('builds it in only on the platform that is switched on', () => {
    const android = linking({ EXPO_PUBLIC_ANDROID_AUTO: 'on' });
    for (const name of LIBRARIES) expect(android[name].platforms).toEqual({ ios: null });
    const apple = linking({ EXPO_PUBLIC_CARPLAY: 'driving-task' });
    for (const name of LIBRARIES) expect(apple[name].platforms).toEqual({ android: null });
  });

  type AppConfig = (input: { config: { plugins: unknown[] } }) => { plugins: unknown[]; android: { blockedPermissions: string[] } };
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const appConfig = (settings: Record<string, string>) => withSettings(settings, () => (require('../app.config.js') as AppConfig)({ config: { plugins: ['expo-router'] } }));

  const carPlugin = (settings: Record<string, string>) =>
    appConfig(settings).plugins.find((plugin) => Array.isArray(plugin) && plugin[0] === './plugins/with-car');

  it('adds the car plugin only when a switch is on', () => {
    expect(appConfig({}).plugins[0]).toBe('expo-router');
    expect(carPlugin({})).toBeUndefined();
    expect(carPlugin({ EXPO_PUBLIC_ANDROID_AUTO: 'on' })).toEqual(['./plugins/with-car', { androidAuto: true, carPlay: null }]);
    expect(carPlugin({ EXPO_PUBLIC_CARPLAY: 'quick-ordering' })).toEqual(['./plugins/with-car', { androidAuto: false, carPlay: 'quick-ordering' }]);
  });

  it('refuses to build with a setting it does not understand', () => {
    expect(() => appConfig({ EXPO_PUBLIC_CARPLAY: 'maps' })).toThrow(/EXPO_PUBLIC_CARPLAY is "maps"/);
  });
});

describe('CarPlay in the iPhone project', () => {
  // The app delegate exactly as this version of Expo writes it.
  const template = execFileSync('tar', ['-xzOf', `${expoFolder}template.tgz`, 'package/ios/HelloWorld/AppDelegate.swift'], { encoding: 'utf8' });

  it("takes the app delegate's own React Native factory out, and nothing else", () => {
    const next = plugin.carPlayAppDelegate(template);
    expect(next).toContain('class AppDelegate: ExpoAppDelegate {');
    expect(next).toContain('var window: UIWindow?');
    expect(next).not.toMatch(/ExpoReactNativeFactoryProvider|ExpoReactNativeFactory\(|reactNativeFactory|reactNativeDelegate/);
    // The delegate the car library is told to use stays as it was.
    expect(next).toContain('class ReactNativeDelegate: ExpoReactNativeFactoryDelegate {');
    expect(next).toContain('return super.application(application, didFinishLaunchingWithOptions: launchOptions)');
    // Doing it twice changes nothing more.
    expect(plugin.carPlayAppDelegate(next)).toBe(next);
  });

  it('stops the build, rather than guess, if Expo ever writes the app delegate differently', () => {
    expect(() => plugin.carPlayAppDelegate(template.replace('ExpoReactNativeFactory(delegate: delegate)', 'SomethingNew(delegate: delegate)'))).toThrow(
      /app delegate has changed/,
    );
  });

  it("declares the car's screen next to the phone's, both run by the car library", () => {
    const scenes = plugin.sceneManifest().UISceneConfigurations;
    expect(scenes.CPTemplateApplicationSceneSessionRoleApplication[0].UISceneDelegateClassName).toBe('HeadUnitSceneDelegate');
    expect(scenes.UIWindowSceneSessionRoleApplication[0].UISceneDelegateClassName).toBe('WindowApplicationSceneDelegate');
  });
});

describe('Android Auto in the Android project', () => {
  it("takes out the permissions the car library asks for that the shop's car screen never uses", () => {
    expect(plugin.UNUSED_PERMISSIONS).toEqual(
      expect.arrayContaining(['android.permission.FOREGROUND_SERVICE_LOCATION', 'android.permission.RECORD_AUDIO', 'com.google.android.gms.permission.CAR_SPEED']),
    );
  });

  it('leaves location itself alone: the arrival alert for pickup orders needs it', () => {
    expect(plugin.UNUSED_PERMISSIONS).not.toContain('android.permission.ACCESS_FINE_LOCATION');
    expect(plugin.UNUSED_PERMISSIONS).not.toContain('android.permission.ACCESS_COARSE_LOCATION');
  });
});
