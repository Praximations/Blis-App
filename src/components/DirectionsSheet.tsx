// "Directions with…": Apple Maps, Google Maps or Waze. Each is a plain link:
// the app if the phone has it, the browser if not (src/lib/directions.ts).

import Feather from '@expo/vector-icons/Feather';
import { Platform, StyleSheet, View } from 'react-native';

import { directionsOptions, openDirections, type Destination, type MapsApp } from '@/lib/directions';
import { colors, fonts, radius } from '@/theme/tokens';

import { ARRIVAL_QUESTION_TITLE, ArrivalQuestion, type ArrivalPromptProps } from './ArrivalPrompt';
import { tap } from './Button';
import { Sheet } from './Sheet';
import { Tappable } from './Tappable';
import { Text } from './Text';

const ICONS: Record<MapsApp, keyof typeof Feather.glyphMap> = { apple: 'map', google: 'map-pin', waze: 'navigation' };

export interface DirectionsSheetProps {
  /** Where to; null keeps the sheet closed. */
  to: Destination | null;
  onClose: () => void;
  /**
   * A pickup order's first Directions: the arrival question comes first, in
   * the same sheet, and the maps apps follow whatever the answer.
   */
  question?: Omit<ArrivalPromptProps, 'visible' | 'onClose'> | null;
}

export function DirectionsSheet({ to, onClose, question = null }: DirectionsSheetProps) {
  const options = to ? directionsOptions(to, Platform.OS) : [];
  if (to && question) {
    return (
      <Sheet visible title={ARRIVAL_QUESTION_TITLE} onClose={onClose} testID="arrival-prompt">
        <ArrivalQuestion {...question} />
      </Sheet>
    );
  }
  return (
    <Sheet visible={!!to} title={to ? `Directions to ${to.name}` : 'Directions'} onClose={onClose} testID="directions-sheet">
      {to?.address ? <Text variant="bodySmall">{to.address}</Text> : null}
      <View style={styles.list}>
        {options.map((option) => (
          <Tappable
            key={option.app}
            testID={`directions-${option.app}`}
            accessibilityRole="link"
            accessibilityLabel={`Directions with ${option.label}`}
            onPress={() => {
              tap();
              void openDirections(option);
              onClose();
            }}
            give={0.98}
            pressedStyle={styles.pressed}
            style={styles.row}>
            <View style={styles.icon}>
              <Feather name={ICONS[option.app]} size={17} color={colors.gold500} />
            </View>
            <Text style={styles.label}>{option.label}</Text>
            <Feather name="arrow-up-right" size={17} color={colors.ink600} />
          </Tappable>
        ))}
      </View>
      <Text variant="hint">Opens in the app if you have it, otherwise in your browser.</Text>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  list: { gap: 8 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 54,
    paddingHorizontal: 12,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.linen400,
    backgroundColor: colors.fieldPaper,
  },
  pressed: { backgroundColor: colors.pickPaper },
  icon: { width: 34, height: 34, borderRadius: 10, backgroundColor: 'rgba(186,149,97,0.12)', alignItems: 'center', justifyContent: 'center' },
  label: { flex: 1, fontFamily: fonts.label, fontSize: 15.5, lineHeight: 21, color: colors.ink900 },
});
