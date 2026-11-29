// A sheet that comes up from the foot of the screen for a short choice or
// question (directions, the arrival alert), the way the phone's own sheets
// do: a grab-handle at the top, the page dimming behind it, and three ways
// to close it: pull it down, tap outside, or the cross.

import Feather from '@expo/vector-icons/Feather';
import { useEffect, useMemo, type ReactNode } from 'react';
import { Animated, Modal, PanResponder, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { NATIVE_DRIVER, settle, useAnimated, useReduceMotion } from '@/lib/motion';
import { colors, radius, shadow } from '@/theme/tokens';

import { Text } from './Text';

export interface SheetProps {
  visible: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
  testID?: string;
}

/** How far below its place the sheet starts from. */
const RISE = 320;

/** Does letting go here close the sheet? Pulled far enough down, or flicked. Otherwise it springs back. */
export const pulledToClose = (distance: number, speed: number) => distance > 90 || speed > 0.9;

export function Sheet({ visible, title, onClose, children, testID }: SheetProps) {
  const insets = useSafeAreaInsets();
  const still = useReduceMotion();
  /** 0 below the screen's foot, 1 in place. */
  const up = useAnimated(0);
  /** How far a finger has pulled it down. */
  const pulled = useAnimated(0);

  // The page behind dims (the modal's own fade) while the sheet comes up; on
  // closing it goes back down as the dimming lifts.
  useEffect(() => {
    if (visible) {
      pulled.setValue(0);
      if (still) up.setValue(1);
      else settle(up, 1).start();
    } else if (still) {
      up.setValue(0);
    } else {
      Animated.timing(up, { toValue: 0, duration: 220, useNativeDriver: NATIVE_DRIVER }).start();
    }
  }, [visible, still, up, pulled]);

  // The handle and the title are the part to pull by; the rest stays for tapping.
  const pull = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_event, gesture) => gesture.dy > 6 && Math.abs(gesture.dy) > Math.abs(gesture.dx),
        onPanResponderMove: (_event, gesture) => pulled.setValue(Math.max(0, gesture.dy)),
        onPanResponderRelease: (_event, gesture) => {
          if (pulledToClose(gesture.dy, gesture.vy)) onClose();
          else settle(pulled, 0).start();
        },
        onPanResponderTerminate: () => settle(pulled, 0).start(),
      }),
    [onClose, pulled],
  );

  const translateY = Animated.add(pulled, up.interpolate({ inputRange: [0, 1], outputRange: [RISE, 0] }));

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      <View style={styles.fill}>
        <Pressable style={styles.scrim} onPress={onClose} accessibilityRole="button" accessibilityLabel="Close" />
        <Animated.View
          style={[styles.card, { paddingBottom: Math.max(insets.bottom, 12) + 12, transform: [{ translateY }] }]}
          testID={testID}
          accessibilityViewIsModal>
          <View {...pull.panHandlers} style={styles.top}>
            {/* The grab-handle: says "this pulls down". For looks and for the finger; the cross is the button. */}
            <View style={styles.handle} testID="sheet-handle" importantForAccessibility="no" accessibilityElementsHidden />
            <View style={styles.header}>
              <Text variant="subheading" accessibilityRole="header" style={styles.title}>
                {title}
              </Text>
              <Pressable onPress={onClose} hitSlop={10} accessibilityRole="button" accessibilityLabel="Close" style={styles.close}>
                <Feather name="x" size={16} color={colors.gold700} />
              </Pressable>
            </View>
          </View>
          {children}
        </Animated.View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1, justifyContent: 'flex-end' },
  scrim: { ...StyleSheet.absoluteFill, backgroundColor: colors.scrim },
  card: {
    width: '100%',
    maxWidth: 520,
    alignSelf: 'center',
    backgroundColor: colors.white,
    borderTopLeftRadius: radius.xl + 4,
    borderTopRightRadius: radius.xl + 4,
    paddingHorizontal: 20,
    gap: 14,
    ...shadow.float,
  },
  // A generous strip to take hold of, with the handle in its middle.
  top: { paddingTop: 8, gap: 10 },
  handle: { alignSelf: 'center', width: 38, height: 5, borderRadius: radius.pill, backgroundColor: colors.grabber },
  header: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  title: { flex: 1 },
  close: { width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.linen100 },
});
