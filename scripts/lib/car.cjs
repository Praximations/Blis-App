// Is the app built for the car screen? Two switches, both off unless set:
//
//   EXPO_PUBLIC_ANDROID_AUTO=on              Android Auto
//   EXPO_PUBLIC_CARPLAY=driving-task         CarPlay, under the entitlement Apple granted
//                      (or quick-ordering)
//
// Read here for everything that runs at build time (app.config.js, the
// native linking in react-native.config.js, npm run doctor), the same way
// the app reads them: the environment first, then .env.local, then .env.
// docs/CAR.md says what each needs before it may be turned on.

const { settingsReader } = require('./env.cjs');

/** The entitlement each CarPlay setting stands for (Apple's CarPlay Developer Guide). */
const CARPLAY_ENTITLEMENTS = {
  'driving-task': 'com.apple.developer.carplay-driving-task',
  'quick-ordering': 'com.apple.developer.carplay-quick-ordering',
};

/** What the two settings say, from plain values (no files): the part with the rules in it. */
function carFrom(androidAuto, carPlay) {
  const auto = String(androidAuto ?? '').trim().toLowerCase();
  const play = String(carPlay ?? '').trim().toLowerCase();
  const problems = [];
  if (auto && !['on', 'off'].includes(auto)) problems.push(`EXPO_PUBLIC_ANDROID_AUTO is "${auto}": write on, or leave it empty.`);
  if (play && play !== 'off' && !CARPLAY_ENTITLEMENTS[play]) {
    problems.push(`EXPO_PUBLIC_CARPLAY is "${play}": write ${Object.keys(CARPLAY_ENTITLEMENTS).join(' or ')} (the entitlement Apple granted), or leave it empty.`);
  }
  const category = CARPLAY_ENTITLEMENTS[play] ? play : null;
  return {
    androidAuto: auto === 'on',
    /** 'driving-task' | 'quick-ordering' | null */
    carPlay: category,
    carPlayEntitlement: category ? CARPLAY_ENTITLEMENTS[category] : null,
    problems,
  };
}

function carSettings(root) {
  const env = settingsReader(root);
  return carFrom(env('EXPO_PUBLIC_ANDROID_AUTO'), env('EXPO_PUBLIC_CARPLAY'));
}

module.exports = { CARPLAY_ENTITLEMENTS, carFrom, carSettings };
