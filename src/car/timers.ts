// Loaded first by the app's entry (index.js), before React Native itself.
//
// With a phone locked in a pocket, React Native pauses its timers; the car
// library swaps in ones that keep going while a car's screen is showing the
// app. It has to be in place before anything else keeps a hold of the
// originals, which is why this file imports nothing.
//
// Only when a car switch is on (docs/CAR.md). Otherwise, and wherever the
// library isn't built in, nothing changes.

const on = (value: string | undefined) => !!value && value.trim().toLowerCase() !== 'off';

// This is the first thing the app runs, so nothing here may stop it starting.
try {
  if (on(process.env.EXPO_PUBLIC_ANDROID_AUTO) || on(process.env.EXPO_PUBLIC_CARPLAY)) {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    require('@iternio/react-native-auto-play/installTimers');
  }
} catch {
  // Not built into this app (Expo Go, or the other platform's switch): the usual timers stay.
}

export {};
