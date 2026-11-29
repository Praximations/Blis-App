// The pickup place on Apple's own map (iPhone only; see PickupMap.tsx).
//
// Apple's maps come with the iPhone: no key, no account, no charge. They
// need iOS 17 and a real build of the app. Expo Go doesn't carry the map,
// and there (and on older iPhones) the page goes without it.

import { Pressable, StyleSheet, View } from 'react-native';

import type { PickupPlace } from '@/delivery/places';
import { hasNativeModule, iosVersion } from '@/lib/native';
import { colors, radius } from '@/theme/tokens';

import type { PickupMapProps } from './PickupMap';

export const mapAvailable = () => hasNativeModule('ExpoAppleMaps') && iosVersion() >= 17;

export function PickupMap({ place, onPress }: PickupMapProps) {
  if (!place.coordinates || !mapAvailable()) return null;
  return <AppleMap place={place} coordinates={place.coordinates} onPress={onPress} />;
}

function AppleMap({ place, coordinates, onPress }: PickupMapProps & { coordinates: NonNullable<PickupPlace['coordinates']> }) {
  // Loaded here rather than at the top of the file: the module asks for its
  // native view the moment it loads, which only a build that has it can give.
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { AppleMaps } = require('expo-maps') as typeof import('expo-maps');
  return (
    <Pressable
      testID="pickup-map"
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`Map of ${place.name}`}
      accessibilityHint="Opens directions"
      style={styles.frame}>
      {/* A picture of the spot, not a map to pan: touches go to the frame, so the page still scrolls. */}
      <View style={styles.still}>
        <AppleMaps.View
          style={styles.map}
          cameraPosition={{ coordinates, zoom: 13 }}
          markers={[{ id: place.key, coordinates, title: place.name, tintColor: colors.gold500 }]}
          uiSettings={{ compassEnabled: false, myLocationButtonEnabled: false, scaleBarEnabled: false, togglePitchEnabled: false }}
          properties={{ isMyLocationEnabled: false, selectionEnabled: false }}
        />
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  frame: { height: 176, marginTop: 6, borderRadius: radius.lg, overflow: 'hidden', borderWidth: 1, borderColor: colors.linen400, backgroundColor: colors.linen100 },
  still: { flex: 1, pointerEvents: 'none' },
  map: { flex: 1 },
});
