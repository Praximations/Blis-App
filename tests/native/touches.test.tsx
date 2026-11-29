// The small touches: the sheet's grab-handle and what closes it, things that
// give under the finger, the heart that pops. And that all of it stands
// still for someone who has asked their phone to reduce motion.

import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { AccessibilityInfo, Animated, Platform, StyleSheet, Text } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { Heart } from '@/components/Heart';
import { Sheet, pulledToClose } from '@/components/Sheet';
import { Tappable } from '@/components/Tappable';

const frame = { x: 0, y: 0, width: 390, height: 844 };
const insets = { top: 47, left: 0, right: 0, bottom: 34 };
const onPhone = (ui: React.ReactElement) => <SafeAreaProvider initialMetrics={{ frame, insets }}>{ui}</SafeAreaProvider>;
const press = (label: string, how: 'press' | 'pressIn' | 'pressOut' = 'press') =>
  act(async () => (how === 'press' ? fireEvent.press(screen.getByLabelText(label)) : fireEvent(screen.getByLabelText(label), how)));

// The movements themselves are the phone's to draw; here it is enough to know which were asked for.
const spring = jest.spyOn(Animated, 'spring');
const timing = jest.spyOn(Animated, 'timing');
const sprungTo = () => spring.mock.calls.map(([, config]) => config.toValue);
const movedTo = () => timing.mock.calls.map(([, config]) => config.toValue);

// The phone's "Reduce Motion" setting, to flip from a test.
let tellPhoneSetting: (reduced: boolean) => void = () => undefined;
beforeAll(() => {
  jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(false);
  jest.spyOn(AccessibilityInfo, 'addEventListener').mockImplementation(((event: string, listener: (reduced: boolean) => void) => {
    if (event === 'reduceMotionChanged') tellPhoneSetting = listener;
    return { remove: () => undefined };
  }) as never);
});
beforeEach(() => {
  spring.mockClear();
  timing.mockClear();
});

describe(`the sheet (${Platform.OS})`, () => {
  it('has a grab-handle at the top, and closes by the cross or a tap outside', async () => {
    const onClose = jest.fn();
    await render(
      onPhone(
        <Sheet visible title="Directions" onClose={onClose}>
          <Text>Choices</Text>
        </Sheet>,
      ),
    );
    // The handle is for the eye and the finger; a screen reader is given the cross instead.
    expect(screen.queryByTestId('sheet-handle')).toBeNull();
    expect(screen.getByTestId('sheet-handle', { includeHiddenElements: true })).toBeTruthy();
    expect(screen.getByText('Directions')).toBeTruthy();
    expect(screen.getAllByLabelText('Close')).toHaveLength(1);
    await press('Close');
    expect(onClose).toHaveBeenCalledTimes(1);
    // The dimmed page behind it closes it too.
    const [outside] = screen.getAllByLabelText('Close', { includeHiddenElements: true });
    await act(async () => fireEvent.press(outside));
    expect(onClose).toHaveBeenCalledTimes(2);
  });

  it('pulled a long way down, or flicked, it closes; a small pull springs back', () => {
    expect(pulledToClose(180, 0.1)).toBe(true);
    expect(pulledToClose(30, 1.4)).toBe(true);
    expect(pulledToClose(40, 0.2)).toBe(false);
    expect(pulledToClose(0, 0)).toBe(false);
  });

  it('shows nothing while closed', async () => {
    await render(
      onPhone(
        <Sheet visible={false} title="Directions" onClose={() => undefined}>
          <Text>Choices</Text>
        </Sheet>,
      ),
    );
    expect(screen.queryByText('Choices')).toBeNull();
  });
});

describe(`things that give under the finger (${Platform.OS})`, () => {
  const fill = { backgroundColor: 'gold' };
  const styleOf = (label: string) => StyleSheet.flatten(screen.getByLabelText(label).props.style) as Record<string, unknown>;

  it('give a little when pressed, take their pressed look, spring back, and still do what they are for', async () => {
    const onPress = jest.fn();
    await render(
      onPhone(
        <Tappable accessibilityLabel="Add" onPress={onPress} pressedStyle={fill}>
          <Text>Add</Text>
        </Tappable>,
      ),
    );
    await press('Add', 'pressIn');
    expect(styleOf('Add')).toMatchObject(fill);
    expect(sprungTo()).toEqual([0.97]);
    await press('Add', 'pressOut');
    expect(styleOf('Add').backgroundColor).toBeUndefined();
    expect(sprungTo()).toEqual([0.97, 1]);
    await press('Add');
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it('leave a disabled one alone', async () => {
    const onPress = jest.fn();
    await render(
      onPhone(
        <Tappable accessibilityLabel="Add" disabled onPress={onPress} pressedStyle={fill}>
          <Text>Add</Text>
        </Tappable>,
      ),
    );
    await press('Add');
    expect(onPress).not.toHaveBeenCalled();
    expect(styleOf('Add').backgroundColor).toBeUndefined();
  });
});

describe(`the heart (${Platform.OS})`, () => {
  it('pops on being saved: not on showing up saved, and not on being taken off', async () => {
    const view = await render(onPhone(<Heart saved={false} />));
    expect(movedTo()).toEqual([]);
    await view.rerender(onPhone(<Heart saved />));
    expect(movedTo()).toEqual([1.4]);
    await view.rerender(onPhone(<Heart saved={false} />));
    expect(movedTo()).toEqual([1.4]);
    await view.unmount();

    timing.mockClear();
    await render(onPhone(<Heart saved />));
    expect(movedTo()).toEqual([]);
  });
});

describe(`for someone who has asked their phone for less motion (${Platform.OS})`, () => {
  afterAll(() => act(async () => tellPhoneSetting(false)));

  it('nothing pops and nothing gives', async () => {
    const both = (saved: boolean) =>
      onPhone(
        <>
          <Heart saved={saved} />
          <Tappable accessibilityLabel="Add">
            <Text>Add</Text>
          </Tappable>
        </>,
      );
    const view = await render(both(false));
    await act(async () => tellPhoneSetting(true));
    await view.rerender(both(true));
    await press('Add', 'pressIn');
    expect(movedTo()).toEqual([]);
    expect(sprungTo()).not.toContain(0.97);
  });
});
