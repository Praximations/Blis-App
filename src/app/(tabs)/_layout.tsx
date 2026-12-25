import Feather from '@expo/vector-icons/Feather';
import type { ErrorBoundaryProps } from 'expo-router';
import { Tabs } from 'expo-router/js-tabs';
import { useEffect, useRef } from 'react';
import { Animated, StyleSheet, View, type ColorValue } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ScreenError } from '@/components/ScreenError';
import { pop, useAnimated, useReduceMotion } from '@/lib/motion';
import { useCart } from '@/state/cart';
import { colors, fonts } from '@/theme/tokens';

type IconName = keyof typeof Feather.glyphMap;

const icon = (name: IconName) =>
  function TabIcon({ color }: { color: ColorValue }) {
    return <Feather name={name} size={21} color={color as string} />;
  };

/** The basket's bag: it bounces when something goes in. */
function BasketIcon({ color }: { color: ColorValue }) {
  const { count } = useCart();
  const scale = useAnimated(1);
  const still = useReduceMotion();
  const was = useRef(count);
  useEffect(() => {
    if (count > was.current && !still) pop(scale, 1.25);
    was.current = count;
  }, [count, still, scale]);
  return (
    <Animated.View style={{ transform: [{ scale }] }}>
      <Feather name="shopping-bag" size={21} color={color as string} />
    </Animated.View>
  );
}

/** Shown in place of a tab that failed. */
export function ErrorBoundary(props: ErrorBoundaryProps) {
  return <ScreenError {...props} />;
}

export default function TabsLayout() {
  const { count } = useCart();
  const insets = useSafeAreaInsets();
  return (
    <View style={styles.fill}>
      <Tabs
        screenOptions={{
          headerShown: false,
          tabBarActiveTintColor: colors.gold700,
          tabBarInactiveTintColor: colors.ink600,
          tabBarLabelStyle: { fontFamily: fonts.label, fontSize: 10.5, lineHeight: 14, letterSpacing: 0.4 },
          // A little taller than usual (49): there the tail of "Shop" is cut off.
          tabBarStyle: { height: 55 + insets.bottom, backgroundColor: colors.white, borderTopColor: colors.linen400 },
          tabBarBadgeStyle: { backgroundColor: colors.gold500, color: colors.white, fontFamily: fonts.labelBold, fontSize: 10.5 },
          tabBarHideOnKeyboard: true,
          sceneStyle: { backgroundColor: colors.white },
        }}>
        <Tabs.Screen name="index" options={{ title: 'Home', tabBarIcon: icon('home') }} />
        <Tabs.Screen name="shop" options={{ title: 'Shop', tabBarIcon: icon('grid') }} />
        <Tabs.Screen name="search" options={{ title: 'Search', tabBarIcon: icon('search') }} />
        <Tabs.Screen
          name="basket"
          options={{ title: 'Basket', tabBarIcon: BasketIcon, tabBarBadge: count ? (count > 99 ? '99+' : count) : undefined }}
        />
        <Tabs.Screen name="account" options={{ title: 'Account', tabBarIcon: icon('user') }} />
      </Tabs>
      {/* Behind the clock and the battery: what scrolls up doesn't run through them. */}
      <View style={[styles.top, { height: insets.top }]} />
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  top: { position: 'absolute', top: 0, left: 0, right: 0, backgroundColor: colors.white, pointerEvents: 'none' },
});
