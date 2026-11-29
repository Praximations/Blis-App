// Expo's own bundler settings, with one addition for the car screen.
//
// The car library's JavaScript only belongs in a build whose car switch is
// on (scripts/lib/car.cjs, docs/CAR.md). Where it is off (and always on the
// web) the library is left out of the bundle: the code that would use it
// (src/car) never runs there, so the app is the size it was without it.

const { getDefaultConfig } = require('expo/metro-config');

const { carSettings } = require('./scripts/lib/car.cjs');

const CAR_LIBRARIES = ['@iternio/react-native-auto-play', 'react-native-nitro-modules'];

const config = getDefaultConfig(__dirname);
const car = carSettings();
const wanted = (platform) => (platform === 'android' && car.androidAuto) || (platform === 'ios' && !!car.carPlay);

const upstream = config.resolver.resolveRequest;
config.resolver.resolveRequest = (context, moduleName, platform) => {
  if (!wanted(platform) && CAR_LIBRARIES.some((name) => moduleName === name || moduleName.startsWith(`${name}/`))) {
    return { type: 'empty' };
  }
  return (upstream ?? context.resolveRequest)(context, moduleName, platform);
};

module.exports = config;
