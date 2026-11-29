// Small movements that make the app answer the finger: a button gives a
// little when pressed, a heart pops when a product is saved, a sheet comes
// up from the foot of the screen. Kept small on purpose, and all of it
// stands still for someone who has asked their phone to reduce motion.

import { useState, useSyncExternalStore } from 'react';
import { AccessibilityInfo, Animated, Platform } from 'react-native';

/** A browser has no native animation driver; phones do. */
export const NATIVE_DRIVER = Platform.OS !== 'web';

// ─── "Reduce Motion" (the phone's accessibility setting) ────────────────────

let reduced = false;
let watching = false;
const listeners = new Set<() => void>();

function watch() {
  if (watching) return;
  watching = true;
  const set = (value: boolean) => {
    if (value === reduced) return;
    reduced = value;
    listeners.forEach((listener) => listener());
  };
  void AccessibilityInfo.isReduceMotionEnabled()
    .then(set)
    .catch(() => undefined);
  AccessibilityInfo.addEventListener('reduceMotionChanged', set);
}

function subscribe(listener: () => void) {
  watch();
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Has the customer asked their phone for less motion? */
export function useReduceMotion(): boolean {
  return useSyncExternalStore(subscribe, () => reduced, () => false);
}

// ─── The movements ──────────────────────────────────────────────────────────

/**
 * A number that can be animated, kept for as long as the component lives.
 * (React Native has a hook of its own for this; its web version doesn't.
 * This one works on both.)
 */
export function useAnimated(initial: number): Animated.Value {
  const [value] = useState(() => new Animated.Value(initial));
  return value;
}

/** Settles on a value with a soft spring. */
export const settle = (value: Animated.Value, toValue: number, lively = false) =>
  Animated.spring(value, { toValue, useNativeDriver: NATIVE_DRIVER, speed: lively ? 22 : 40, bounciness: lively ? 12 : 4 });

/** Up and back: a heart being saved, the basket taking something in. */
export function pop(value: Animated.Value, to = 1.3) {
  value.stopAnimation();
  Animated.sequence([
    Animated.timing(value, { toValue: to, duration: 110, useNativeDriver: NATIVE_DRIVER }),
    settle(value, 1, true),
  ]).start();
}

/**
 * A scale for something pressable: it gives a little under the finger and
 * springs back. Spread `handlers` on the Pressable, put `scale` in a
 * transform.
 */
export function usePressScale(to = 0.97) {
  const scale = useAnimated(1);
  const still = useReduceMotion();
  return {
    scale,
    handlers: {
      onPressIn: () => {
        if (!still) settle(scale, to).start();
      },
      onPressOut: () => {
        settle(scale, 1).start();
      },
    },
  };
}
