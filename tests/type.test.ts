// The titles' line heights: enough for the tails of g and y on Android.

import { Platform } from 'react-native';

import { serifLine } from '@/theme/tokens';

describe('serifLine', () => {
  const os = Platform.OS;
  afterEach(() => {
    Platform.OS = os;
  });

  it('keeps the website’s line on iPhone and in a browser', () => {
    for (const platform of ['ios', 'web'] as const) {
      Platform.OS = platform;
      expect(serifLine(34, 38)).toBe(38);
    }
  });

  it('gives Android the height EB Garamond needs, and never less than asked for', () => {
    Platform.OS = 'android';
    expect(serifLine(34, 38)).toBe(44);
    expect(serifLine(44, 46)).toBe(57);
    expect(serifLine(17, 40)).toBe(40);
  });
});
