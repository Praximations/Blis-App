// On a pickup order: where and when to collect it, Directions, and the
// arrival alert's switch.

import Feather from '@expo/vector-icons/Feather';
import { Pressable, StyleSheet, View } from 'react-native';

import type { PickupPlace } from '@/delivery/places';
import { canDirect } from '@/lib/directions';
import type { ArrivalStatus } from '@/state/arrival';
import { colors, fonts, radius } from '@/theme/tokens';

import { Button } from './Button';
import { Text } from './Text';

export interface PickupCardProps {
  place: PickupPlace;
  /** "Saturday, December 5" */
  day: string;
  /** The pickup is still to come: only then is the arrival alert on offer. */
  upcoming: boolean;
  arrival: ArrivalStatus;
  onDirections: () => void;
  onArrivalOn: () => void;
  onArrivalOff: () => void;
  onSettings: () => void;
}

export function PickupCard({ place, day, upcoming, arrival, onDirections, onArrivalOn, onArrivalOff, onSettings }: PickupCardProps) {
  const street = place.address.startsWith(`${place.name}, `) ? place.address.slice(place.name.length + 2) : place.address;
  return (
    <View style={styles.card} testID="pickup-card">
      <View style={styles.head}>
        <View style={styles.tile}>
          <Feather name="map-pin" size={18} color={colors.gold500} />
        </View>
        <View style={styles.words}>
          <Text variant="eyebrow">Pickup</Text>
          <Text style={styles.title}>{place.name}</Text>
          <Text variant="bodySmall">{[day, place.hours].filter(Boolean).join(' · ')}</Text>
          {street ? <Text variant="bodySmall">{street}</Text> : null}
        </View>
      </View>

      {canDirect(place) ? <Button label="Directions" icon="navigation" wide onPress={onDirections} testID="order-directions" /> : null}

      {upcoming && arrival !== 'unavailable' ? (
        <View style={styles.alert} testID="arrival-line">
          {arrival === 'on' ? (
            <>
              <Text style={styles.alertText}>We&apos;ll tell you when you arrive.</Text>
              <Link label="Turn off" onPress={onArrivalOff} />
            </>
          ) : arrival === 'blocked' ? (
            <>
              <Text style={styles.alertText}>
                Arrival alerts need location set to &quot;Always&quot; and notifications allowed for Blis Farms.
              </Text>
              <View style={styles.links}>
                <Link label="Open Settings" onPress={onSettings} />
                <Link label="Don't alert me" onPress={onArrivalOff} />
              </View>
            </>
          ) : (
            <Link label="Tell me when I arrive" onPress={onArrivalOn} />
          )}
        </View>
      ) : null}
    </View>
  );
}

function Link({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} hitSlop={10} accessibilityRole="button" accessibilityLabel={label}>
      <Text style={styles.link}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: colors.fieldPaper, borderRadius: radius.xl, borderWidth: 1, borderColor: colors.linen400, padding: 16, gap: 14 },
  head: { flexDirection: 'row', gap: 12 },
  tile: { width: 40, height: 40, borderRadius: 12, backgroundColor: 'rgba(186,149,97,0.1)', alignItems: 'center', justifyContent: 'center' },
  words: { flex: 1, gap: 2 },
  title: { fontFamily: fonts.label, fontSize: 16, lineHeight: 22, color: colors.ink900 },
  alert: { gap: 6 },
  alertText: { fontFamily: fonts.text, fontSize: 13.5, lineHeight: 19, color: colors.textWarm },
  links: { flexDirection: 'row', flexWrap: 'wrap', gap: 18 },
  link: { fontFamily: fonts.label, fontSize: 13.5, lineHeight: 19, color: colors.gold700 },
});
