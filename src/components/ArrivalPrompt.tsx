// "Shall we tell you when you arrive?" Asked once, from the Directions
// button of a pickup order, before the phone asks its own questions.
//
// This is the plain-words notice both app stores expect ahead of a request
// for location in the background: what is used, what for, and that it goes
// on while the app is closed. Nothing is asked of the phone unless the
// customer taps the gold button; closing the sheet is not a yes.

import { Platform, StyleSheet, View } from 'react-native';

import { Button } from './Button';
import { Sheet } from './Sheet';
import { Text } from './Text';

export interface ArrivalPromptProps {
  visible: boolean;
  /** "Swank Farmers Market" */
  place: string;
  /** "#1042" */
  order: string;
  busy?: boolean;
  onYes: () => void;
  onNo: () => void;
  /** Closed without an answer. */
  onClose: () => void;
}

/** The notice, word for word: also quoted in docs/SETUP.md for the stores' review forms. */
export const ARRIVAL_DISCLOSURE =
  'Blis Farms collects location data to enable arrival alerts for your pickup, even when the app is closed or not in use. ' +
  'Your location is only used on this phone: it is never sent to us or to anyone else.';

/** The question itself, for inside a sheet. */
export function ArrivalQuestion({ place, order, busy = false, onYes, onNo }: Omit<ArrivalPromptProps, 'visible' | 'onClose'>) {
  return (
    <>
      <View style={styles.words}>
        <Text>
          When you reach {place}, your phone can show a note that order {order} is ready, and bring it up with one tap.
        </Text>
        <Text variant="bodySmall" testID="arrival-disclosure">
          {ARRIVAL_DISCLOSURE}
        </Text>
        <Text variant="hint">
          {Platform.OS === 'ios'
            ? 'Your iPhone asks next: choose "Allow While Using App", then "Change to Always Allow", and allow notifications.'
            : 'Your phone asks next: allow location, choose "Allow all the time" on the page that opens, and allow notifications.'}{' '}
          You can turn this off again on any pickup order.
        </Text>
      </View>
      <View style={styles.buttons}>
        <Button label="Turn on arrival alerts" wide loading={busy} onPress={onYes} testID="arrival-yes" />
        <Button label="Not now" variant="ghost" wide disabled={busy} onPress={onNo} testID="arrival-no" />
      </View>
    </>
  );
}

export const ARRIVAL_QUESTION_TITLE = 'Shall we tell you when you arrive?';

/** The question in a sheet of its own ("Tell me when I arrive" on a pickup order). */
export function ArrivalPrompt({ visible, onClose, ...question }: ArrivalPromptProps) {
  return (
    <Sheet visible={visible} title={ARRIVAL_QUESTION_TITLE} onClose={onClose} testID="arrival-prompt">
      <ArrivalQuestion {...question} />
    </Sheet>
  );
}

const styles = StyleSheet.create({
  words: { gap: 10 },
  buttons: { gap: 4 },
});
