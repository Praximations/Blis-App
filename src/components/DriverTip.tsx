// "Tip your driver", at the foot of the basket's delivery card, as on the
// website (snippets/basket-tip.liquid): the amounts are there to tap, and
// the one tapped is marked at once while the basket saves it.

import Feather from '@expo/vector-icons/Feather';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { MAX_TIP, TIP_CHOICES } from '@/delivery/extras';
import { useDelivery } from '@/state/delivery';
import { colors, fonts, radius } from '@/theme/tokens';

import { Button, tap } from './Button';
import { Field } from './Field';
import { Tappable } from './Tappable';
import { Text } from './Text';

export function DriverTip() {
  const delivery = useDelivery();
  /** An amount on its way to the basket. */
  const [giving, setGiving] = useState<number | null>(null);
  const [other, setOther] = useState<string | null>(null);
  const tip = giving ?? delivery.tip;
  const custom = tip > 0 && !TIP_CHOICES.includes(tip);

  const give = async (dollars: number) => {
    if (giving !== null) return;
    tap();
    setOther(null);
    if (dollars === tip) return;
    setGiving(Math.min(MAX_TIP, dollars));
    await delivery.store.setTip(dollars);
    setGiving(null);
  };

  const choices = [
    ...[0, ...TIP_CHOICES].map((dollars) => ({
      key: String(dollars),
      label: dollars ? `$${dollars}` : 'No tip',
      on: other === null && tip === dollars,
      press: () => void give(dollars),
    })),
    {
      key: 'other',
      label: custom ? `$${tip}` : 'Other',
      on: other !== null || custom,
      press: () => {
        tap();
        setOther(custom ? String(tip) : '');
      },
    },
  ];

  return (
    <View style={styles.box}>
      <View style={styles.head}>
        <View style={styles.tile}>
          <Feather name="heart" size={18} color={tip ? colors.red : colors.gold500} />
        </View>
        <View style={styles.words} accessibilityLiveRegion="polite">
          <Text style={styles.title}>{tip ? 'Thank you!' : 'Tip your driver'}</Text>
          <Text style={styles.sub}>{tip ? `$${tip} tip added for your driver.` : 'A thank-you for bringing it to your door.'}</Text>
        </View>
      </View>
      <View style={styles.pills} accessibilityRole="radiogroup" accessibilityLabel="Tip for your driver">
        {choices.map((choice) => (
          <Tappable
            key={choice.key}
            testID={`tip-${choice.key}`}
            onPress={choice.press}
            accessibilityRole="radio"
            accessibilityLabel={choice.label}
            accessibilityState={{ selected: choice.on }}
            style={[styles.pill, choice.on ? styles.pillOn : null]}>
            <Text style={[styles.pillText, choice.on ? styles.pillTextOn : null]}>{choice.label}</Text>
          </Tappable>
        ))}
      </View>
      {other !== null ? (
        <View style={styles.form}>
          <Field
            pill
            icon="dollar-sign"
            label="Tip in whole dollars"
            placeholder="10"
            value={other}
            onChangeText={(value) => setOther(value.replace(/\D/g, '').slice(0, 3))}
            onSubmitEditing={() => void give(Number(other) || 0)}
            keyboardType="number-pad"
            autoFocus
            style={styles.field}
            testID="tip-amount"
          />
          <Button label="Add" size="sm" onPress={() => void give(Number(other) || 0)} disabled={!Number(other)} style={styles.add} />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { gap: 12, paddingTop: 14, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.linen400 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  tile: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: 'rgba(186,149,97,0.1)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  words: { flex: 1, gap: 1 },
  title: { fontFamily: fonts.textMedium, fontSize: 16, lineHeight: 21, color: colors.ink900 },
  sub: { fontFamily: fonts.text, fontSize: 12.5, lineHeight: 17, color: colors.ink600 },
  pills: { flexDirection: 'row', gap: 6 },
  pill: {
    flexGrow: 1,
    minHeight: 42,
    paddingHorizontal: 8,
    borderRadius: radius.pill,
    borderWidth: 1.5,
    borderColor: 'transparent',
    backgroundColor: colors.linen200,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pillOn: { borderColor: colors.gold500, backgroundColor: colors.white },
  pillText: { fontFamily: fonts.textMedium, fontSize: 14, lineHeight: 18, color: colors.ink900 },
  pillTextOn: { fontFamily: fonts.label, color: colors.gold700 },
  form: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  field: { flex: 1, minHeight: 46 },
  add: { minHeight: 46, alignSelf: 'auto' },
});
