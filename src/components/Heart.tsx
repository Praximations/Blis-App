// The heart on a product: red once saved, with a little pop as it is.

import Feather from '@expo/vector-icons/Feather';
import { useEffect, useRef } from 'react';
import { Animated } from 'react-native';

import { pop, useAnimated, useReduceMotion } from '@/lib/motion';
import { colors } from '@/theme/tokens';

export function Heart({ saved, size = 16 }: { saved: boolean; size?: number }) {
  const scale = useAnimated(1);
  const still = useReduceMotion();
  const was = useRef(saved);
  useEffect(() => {
    // Only on being saved just now: not on appearing already saved, nor on being taken off.
    if (saved && !was.current && !still) pop(scale, 1.4);
    was.current = saved;
  }, [saved, still, scale]);
  return (
    <Animated.View style={{ transform: [{ scale }] }}>
      <Feather name="heart" size={size} color={saved ? colors.red : colors.gold600} />
    </Animated.View>
  );
}
