// What the native app needs for the car screen (docs/CAR.md). Applied by
// app.config.js only when Android Auto or CarPlay is switched on.
//
// The car library (@iternio/react-native-auto-play) brings the native code;
// this sets it up for a shop app rather than the navigation app it was
// written for:
//
// Android Auto
//   - the app is declared a "point of interest" app, not a navigation app;
//   - the permissions the library asks for on behalf of navigation apps
//     (location, microphone, the car's speed and fuel) are taken out again:
//     the shop's car screen uses none of them;
//   - the library's classes are kept when the release build shrinks the app.
//
// CarPlay
//   - the entitlement Apple granted;
//   - the car's screen is declared next to the phone's, both run by the
//     library, which starts React Native for whichever comes first (the car
//     can open the app while the phone stays locked);
//   - so the app delegate no longer starts React Native itself.
//
// None of this has been built on a Mac or run in a car from this
// repository: see "What has not been tried" in docs/CAR.md.

const fs = require('fs');
const path = require('path');
const {
  AndroidConfig,
  createRunOncePlugin,
  withAppDelegate,
  withDangerousMod,
  withEntitlementsPlist,
  withGradleProperties,
  withInfoPlist,
} = require('expo/config-plugins');

const { CARPLAY_ENTITLEMENTS } = require('../scripts/lib/car.cjs');

// ─── Android Auto ───────────────────────────────────────────────────────────

/** Google's category for the app (androidx.car.app.category.POI): places, and getting to them. */
const ANDROID_AUTO_CATEGORY = 'poi';

/** Asked for by the library for navigation apps; nothing on the shop's car screen uses them. */
const UNUSED_PERMISSIONS = [
  'android.permission.ACCESS_FINE_LOCATION',
  'android.permission.ACCESS_COARSE_LOCATION',
  'android.permission.FOREGROUND_SERVICE_LOCATION',
  'android.permission.RECORD_AUDIO',
  'com.google.android.gms.permission.CAR_FUEL',
  'com.google.android.gms.permission.CAR_MILEAGE',
  'com.google.android.gms.permission.CAR_SPEED',
];

const KEEP_RULE = '-keep class com.margelo.nitro.swe.iternio.reactnativeautoplay.** { *; }';

function setGradleProperty(properties, key, value) {
  const found = properties.find((item) => item.type === 'property' && item.key === key);
  if (found) found.value = value;
  else properties.push({ type: 'property', key, value });
  return properties;
}

function withAndroidAuto(config) {
  config = withGradleProperties(config, (cfg) => {
    setGradleProperty(cfg.modResults, 'ReactNativeAutoPlay_androidAutoAppCategory', ANDROID_AUTO_CATEGORY);
    setGradleProperty(cfg.modResults, 'ReactNativeAutoPlay_isAutomotiveApp', 'false');
    return cfg;
  });
  config = AndroidConfig.Permissions.withBlockedPermissions(config, UNUSED_PERMISSIONS);
  return withDangerousMod(config, [
    'android',
    async (cfg) => {
      const file = path.join(cfg.modRequest.platformProjectRoot, 'app', 'proguard-rules.pro');
      const rules = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : '';
      if (!rules.includes(KEEP_RULE)) {
        fs.writeFileSync(file, `${rules.replace(/\s*$/, '')}\n\n# The car screen (plugins/with-car.js)\n${KEEP_RULE}\n`);
      }
      return cfg;
    },
  ]);
}

// ─── CarPlay ────────────────────────────────────────────────────────────────

/** The phone's screen and the car's, both run by the car library's scene delegates. */
function sceneManifest() {
  return {
    UIApplicationSupportsMultipleScenes: true,
    UISceneConfigurations: {
      CPTemplateApplicationSceneSessionRoleApplication: [
        {
          UISceneClassName: 'CPTemplateApplicationScene',
          UISceneConfigurationName: 'CarPlayHeadUnit',
          UISceneDelegateClassName: 'HeadUnitSceneDelegate',
        },
      ],
      UIWindowSceneSessionRoleApplication: [
        {
          UISceneClassName: 'UIWindowScene',
          UISceneConfigurationName: 'WindowApplication',
          UISceneDelegateClassName: 'WindowApplicationSceneDelegate',
        },
      ],
    },
  };
}

// The app delegate as Expo SDK 58 writes it creates the React Native factory
// for Expo's own scene delegate to start. With the car library running the
// scenes, the library creates and starts it instead (so the car can start
// the app too), and the delegate must not make a second one. These are the
// pieces that go; everything else in the file stays, including the
// ReactNativeDelegate class, which the library is told to use.
const FACTORY_PIECES = [
  {
    what: 'the factory provider on the class',
    from: 'class AppDelegate: ExpoAppDelegate, ExpoReactNativeFactoryProvider {',
    to: 'class AppDelegate: ExpoAppDelegate {',
  },
  {
    what: 'the two factory properties',
    from: '  var reactNativeDelegate: ExpoReactNativeFactoryDelegate?\n  var reactNativeFactory: RCTReactNativeFactory?\n\n',
    to: '  // React Native is created and started by the car library\'s scene delegates\n  // (plugins/with-car.js), for the phone\'s screen or the car\'s, whichever opens first.\n\n',
  },
  {
    what: 'the lines that create the factory',
    from:
      '    let delegate = ReactNativeDelegate()\n' +
      '    let factory = ExpoReactNativeFactory(delegate: delegate)\n' +
      '    delegate.dependencyProvider = RCTAppDependencyProvider()\n\n' +
      '    reactNativeDelegate = delegate\n' +
      '    reactNativeFactory = factory\n\n',
    to: '',
  },
];

/** The app delegate without its own React Native factory. Throws if it isn't the one this was written for. */
function carPlayAppDelegate(source) {
  let next = source.replace(/\r\n/g, '\n');
  if (next.includes('created and started by the car library')) return next;
  for (const piece of FACTORY_PIECES) {
    if (!next.includes(piece.from)) {
      throw new Error(
        `CarPlay (plugins/with-car.js): the iPhone app delegate has changed since this was written for Expo SDK 58; ` +
          `can't find ${piece.what}. Compare ios/<app>/AppDelegate.swift with FACTORY_PIECES in plugins/with-car.js ` +
          `and the car library's iOS setup notes, or turn CarPlay off (EXPO_PUBLIC_CARPLAY in .env).`,
      );
    }
    next = next.replace(piece.from, piece.to);
  }
  return next;
}

function withCarPlay(config, category) {
  const entitlement = CARPLAY_ENTITLEMENTS[category];
  if (!entitlement) throw new Error(`CarPlay (plugins/with-car.js): unknown entitlement "${category}".`);

  config = withEntitlementsPlist(config, (cfg) => {
    cfg.modResults[entitlement] = true;
    return cfg;
  });
  config = withInfoPlist(config, (cfg) => {
    cfg.modResults.UIApplicationSceneManifest = sceneManifest();
    // Expo's own factory delegate (the bundle's address, expo-updates), used by the library's factory.
    cfg.modResults.AutoPlayReactNativeDelegateClass = '$(PRODUCT_MODULE_NAME).ReactNativeDelegate';
    return cfg;
  });
  return withAppDelegate(config, (cfg) => {
    if (cfg.modResults.language !== 'swift') {
      throw new Error('CarPlay (plugins/with-car.js): expected a Swift app delegate (Expo SDK 58).');
    }
    cfg.modResults.contents = carPlayAppDelegate(cfg.modResults.contents);
    return cfg;
  });
}

// ─── Both ───────────────────────────────────────────────────────────────────

function withCar(config, options = {}) {
  if (options.androidAuto) config = withAndroidAuto(config);
  if (options.carPlay) config = withCarPlay(config, options.carPlay);
  return config;
}

module.exports = createRunOncePlugin(withCar, 'blis-with-car', '1.0.0');
module.exports.carPlayAppDelegate = carPlayAppDelegate;
module.exports.sceneManifest = sceneManifest;
module.exports.UNUSED_PERMISSIONS = UNUSED_PERMISSIONS;
module.exports.ANDROID_AUTO_CATEGORY = ANDROID_AUTO_CATEGORY;
