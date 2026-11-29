// Something to tap that answers the finger: it gives a little when pressed
// and springs back. Otherwise a Pressable, and used like one.

import { useState } from 'react';
import { Animated, Pressable, type GestureResponderEvent, type PressableProps, type StyleProp, type ViewStyle } from 'react-native';

import { usePressScale } from '@/lib/motion';

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

export interface TappableProps extends Omit<PressableProps, 'style' | 'children'> {
  style?: StyleProp<ViewStyle>;
  /** Added while a finger is on it (a darker fill, say). */
  pressedStyle?: StyleProp<ViewStyle>;
  /** How far it gives: 1 not at all, 0.97 a little (the default), 0.9 a lot (small round buttons). */
  give?: number;
  children?: React.ReactNode;
}

export function Tappable({ style, pressedStyle, give = 0.97, onPressIn, onPressOut, disabled, children, ...rest }: TappableProps) {
  const { scale, handlers } = usePressScale(give);
  const [pressed, setPressed] = useState(false);
  return (
    <AnimatedPressable
      {...rest}
      disabled={disabled}
      onPressIn={(event: GestureResponderEvent) => {
        setPressed(true);
        handlers.onPressIn();
        onPressIn?.(event);
      }}
      onPressOut={(event: GestureResponderEvent) => {
        setPressed(false);
        handlers.onPressOut();
        onPressOut?.(event);
      }}
      style={[style, pressed && !disabled ? pressedStyle : null, { transform: [{ scale }] }]}>
      {children}
    </AnimatedPressable>
  );
}
