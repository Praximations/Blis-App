// A short note over the screen: "Added to basket", or what went wrong with
// the basket.

import Feather from '@expo/vector-icons/Feather';
import * as Haptics from 'expo-haptics';
import { useEffect, useState, type ReactNode } from 'react';
import { Animated, Platform, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { settle, useAnimated, useReduceMotion } from '@/lib/motion';
import { useCart } from '@/state/cart';
import { colors, fonts, radius, shadow } from '@/theme/tokens';

import { Text } from './Text';

export function Toast() {
  const { added, error, store } = useCart();
  const insets = useSafeAreaInsets();
  /** The note that has had its time on screen. */
  const [done, setDone] = useState<string | null>(null);

  const note = error
    ? { key: `error:${error}`, text: error, bad: true }
    : added
      ? { key: `added:${added.at}`, text: 'Added to basket', bad: false }
      : null;
  const key = note?.key ?? null;
  const bad = !!note?.bad;

  useEffect(() => {
    if (!key) return;
    const timer = setTimeout(
      () => {
        setDone(key);
        if (bad) store.dismissError();
      },
      bad ? 4000 : 1800,
    );
    return () => clearTimeout(timer);
  }, [key, bad, store]);

  if (!note || note.key === done) return null;
  return (
    <View style={[styles.host, { bottom: insets.bottom + 74 }]}>
      {/* A new note is a new arrival: it comes up afresh. */}
      <Arriving key={note.key} bad={note.bad}>
        <View style={[styles.pill, note.bad ? styles.bad : null]} accessibilityLiveRegion="polite" accessibilityRole="alert">
          <Feather name={note.bad ? 'alert-circle' : 'check'} size={14} color={colors.white} />
          <Text style={styles.text} numberOfLines={2}>
            {note.text}
          </Text>
        </View>
      </Arriving>
    </View>
  );
}

/** Comes up into place, with a tap in the hand: a light one for good news, a firmer one for bad. */
function Arriving({ bad, children }: { bad: boolean; children: ReactNode }) {
  const still = useReduceMotion();
  const shown = useAnimated(0);
  useEffect(() => {
    if (still) shown.setValue(1);
    else settle(shown, 1, true).start();
    if (Platform.OS !== 'web') {
      void Haptics.notificationAsync(bad ? Haptics.NotificationFeedbackType.Warning : Haptics.NotificationFeedbackType.Success).catch(() => undefined);
    }
  }, [still, shown, bad]);
  return (
    <Animated.View style={{ opacity: shown, transform: [{ translateY: shown.interpolate({ inputRange: [0, 1], outputRange: [14, 0] }) }] }}>
      {children}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  host: { position: 'absolute', left: 16, right: 16, alignItems: 'center', pointerEvents: 'none' },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    maxWidth: 420,
    minHeight: 34,
    paddingVertical: 8,
    paddingHorizontal: 14,
    borderRadius: radius.pill,
    backgroundColor: colors.ink900,
    ...shadow.float,
  },
  bad: { backgroundColor: colors.red, borderRadius: radius.md },
  text: { flexShrink: 1, fontFamily: fonts.label, fontSize: 11.5, letterSpacing: 0.9, textTransform: 'uppercase', color: colors.white },
});
