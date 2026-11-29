// Which native libraries are built into the app.
//
// The car screen (Android Auto, CarPlay) needs two: the car library and the
// one it is built on. They are only built in on the platform whose switch is
// on (scripts/lib/car.cjs, docs/CAR.md). With both switches off the app is
// built exactly as it was before the car screen existed: the car library
// declares an Android Auto app in the manifest and needs Xcode 27, neither
// of which belongs in a build that isn't for the car.

const { carSettings } = require('./scripts/lib/car.cjs');

const car = carSettings();
const builtIn = {
  platforms: {
    ...(car.carPlay ? {} : { ios: null }),
    ...(car.androidAuto ? {} : { android: null }),
  },
};

module.exports = {
  dependencies: {
    '@iternio/react-native-auto-play': builtIn,
    'react-native-nitro-modules': builtIn,
  },
};
