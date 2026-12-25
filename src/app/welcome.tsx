// The sign-in page: the first thing a new customer sees. It is the
// website's sign-in pop-up as a screen: cream paper with the logo, a few
// words, the fields and one gold button, and along the foot a toned band
// under a wavy gold line, with a small drawing.
//
// Signing in and creating an account are the same step (Shopify emails a
// 6-digit code; a new email address gets an account), so only the words
// change between the two. How it goes on from the button: signInWay in
// src/shopify/customer.ts.

import Feather from '@expo/vector-icons/Feather';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  useWindowDimensions,
  View,
  type TextInputInstance,
  type TextInputProps,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { tap } from '@/components/Button';
import { Tappable } from '@/components/Tappable';
import { Text } from '@/components/Text';
import { openWeb } from '@/lib/links';
import { formatPhone, phoneComplete } from '@/lib/phone';
import { prepareSignIn } from '@/shopify/customer';
import { useAuth } from '@/state/auth';
import { useCartStore } from '@/state/cart';
import { skipFor, useGate } from '@/state/gate';
import { logoHorizontal, signInSun, signInWave, signInWindow } from '@/theme/photos';
import { colors, fonts, radius, serifLine, shadow } from '@/theme/tokens';

/** From this height the foot has room for the window on the sea; below it, the small sun. */
const WINDOW_ROOM = 270;

export default function WelcomeScreen() {
  const insets = useSafeAreaInsets();
  // On a phone the page is the whole screen; on a tablet or in a browser it
  // is a card in the middle, as the website's pop-up is.
  const card = useWindowDimensions().width >= 640;
  const auth = useAuth();
  const cart = useCartStore();
  const skip = skipFor();
  // Someone who has signed in on this phone before is welcomed back.
  const [mode, setMode] = useState<'join' | 'signin'>(auth.known ? 'signin' : 'join');
  const [email, setEmail] = useState(auth.known?.email ?? '');
  const [phone, setPhone] = useState('');
  const [news, setNews] = useState(false);
  const [problem, setProblem] = useState('');
  const phoneField = useRef<TextInputInstance>(null);
  /** Already in the shop when the page opened: it was opened from Account, and can be closed. */
  const gate = useGate();
  const [fromShop] = useState(gate === 'open');

  // The sign-in window is got ready now, so it opens the moment the button is pressed.
  useEffect(() => {
    void prepareSignIn();
  }, []);

  // In (signed in, or "Look around first"): back to where the page was
  // opened from, or on to the shop.
  const [leaving, setLeaving] = useState(false);
  const entered = leaving || auth.signedIn || (gate === 'open' && !fromShop);
  useEffect(() => {
    if (!entered) return;
    if (fromShop && router.canGoBack()) router.back();
    else router.replace('/');
  }, [entered, fromShop]);

  const join = mode === 'join';
  const error = problem || auth.error || '';

  const clear = () => {
    setProblem('');
    auth.store.dismissError();
  };

  const submit = () => {
    const typed = email.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(typed)) {
      setProblem('Please enter a valid email address.');
      return;
    }
    const mobile = join ? phone.trim() : '';
    if (mobile && !phoneComplete(mobile)) {
      setProblem('Please check your mobile number: 10 digits, like (561) 555-0123.');
      phoneField.current?.focus();
      return;
    }
    tap();
    setProblem('');
    if (auth.way === 'app') void auth.store.signIn(typed, { news: join && news });
    else void auth.store.signInOnWebsite(typed).then(() => setLeaving(true));
    // After the window is on its way: nothing may hold that up.
    if (mobile) void cart.setMobile(mobile);
  };

  return (
    <KeyboardAvoidingView style={[styles.screen, card ? styles.screenCard : null]} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView
        contentContainerStyle={[styles.content, card ? styles.contentCard : null]}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        // The paper and the band end at the screen's edges: nothing to pull past them.
        bounces={false}
        overScrollMode="never">
        <View style={[styles.sheet, card ? styles.sheetCard : null]}>
          <View style={[styles.body, card ? styles.bodyCard : { paddingTop: insets.top + 24 }]}>
            <View style={styles.top}>
              <Image source={logoHorizontal} alt="Blis Farms" contentFit="contain" contentPosition="left" style={styles.logo} />
              {fromShop ? (
                <Pressable
                  onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))}
                  hitSlop={10}
                  accessibilityRole="button"
                  accessibilityLabel="Close"
                  style={({ pressed }) => [styles.close, pressed ? styles.pressed : null]}>
                  <Feather name="x" size={18} color={colors.gold700} />
                </Pressable>
              ) : null}
            </View>

            <Text style={styles.eyebrow}>
              {join ? 'Welcome to Blis Farms' : auth.known?.name ? `Welcome back, ${auth.known.name}` : 'Welcome back'}
            </Text>
            <Text style={styles.title} accessibilityRole="header">
              {join ? 'Create your free account' : 'Sign in to your account'}
            </Text>
            <Text style={styles.lead}>{join ? 'All you need is your email. No password to remember.' : 'Just your email. No password to remember.'}</Text>

            <View style={styles.form}>
              <Labelled label="Email address">
                <Line
                  testID="welcome-email"
                  accessibilityLabel="Email address"
                  value={email}
                  onChangeText={(value) => {
                    setEmail(value);
                    clear();
                  }}
                  onSubmitEditing={() => (join ? phoneField.current?.focus() : submit())}
                  submitBehavior={join ? 'submit' : 'blurAndSubmit'}
                  returnKeyType={join ? 'next' : 'go'}
                  placeholder="you@example.com"
                  keyboardType="email-address"
                  textContentType="emailAddress"
                  autoComplete="email"
                  autoCapitalize="none"
                  autoCorrect={false}
                  editable={!auth.busy}
                />
              </Labelled>

              {join ? (
                <Labelled label="Mobile number" optional hint="For delivery texts on the day. We never share it.">
                  <Line
                    ref={phoneField}
                    testID="welcome-phone"
                    accessibilityLabel="Mobile number, optional"
                    value={phone}
                    onChangeText={(value) => {
                      setPhone(formatPhone(value));
                      clear();
                    }}
                    onSubmitEditing={submit}
                    returnKeyType="done"
                    placeholder="(561) 555-0123"
                    keyboardType="phone-pad"
                    textContentType="telephoneNumber"
                    autoComplete="tel"
                    maxLength={24}
                    editable={!auth.busy}
                  />
                </Labelled>
              ) : null}

              {join && auth.way === 'app' ? (
                <Pressable
                  testID="welcome-news"
                  onPress={() => {
                    tap();
                    setNews(!news);
                  }}
                  hitSlop={6}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: news }}
                  accessibilityLabel="Email me recipes, new arrivals and offers"
                  style={styles.news}>
                  <View style={[styles.box, news ? styles.boxOn : null]}>
                    {news ? <Feather name="check" size={14} color={colors.white} /> : null}
                  </View>
                  <Text style={styles.newsText}>Email me recipes, new arrivals and offers</Text>
                </Pressable>
              ) : null}

              {error ? (
                <Text style={styles.error} accessibilityRole="alert" accessibilityLiveRegion="polite">
                  {error}
                </Text>
              ) : null}

              <Tappable
                testID="welcome-continue"
                onPress={submit}
                disabled={auth.busy}
                accessibilityRole="button"
                accessibilityLabel={join ? 'Create account' : 'Continue'}
                accessibilityState={{ disabled: auth.busy, busy: auth.busy }}
                pressedStyle={styles.submitPressed}
                style={[styles.submit, auth.busy ? styles.submitBusy : null]}>
                {auth.busy ? (
                  <ActivityIndicator color={colors.white} />
                ) : (
                  <>
                    <Text style={styles.submitText}>{join ? 'Create account' : 'Continue'}</Text>
                    <Feather name="arrow-right" size={15} color={colors.white} />
                  </>
                )}
              </Tappable>
              <Text style={styles.note}>
                {auth.way === 'app'
                  ? "We'll email you a 6-digit code to confirm it's you."
                  : "blisfarms.com opens and emails you a 6-digit code. Then come back here to shop."}
              </Text>
            </View>

            <View style={styles.switch}>
              <Text style={styles.switchText}>{join ? 'Already have an account?' : 'New to Blis Farms?'}</Text>
              <Pressable
                onPress={() => {
                  setMode(join ? 'signin' : 'join');
                  clear();
                }}
                hitSlop={10}
                accessibilityRole="button"
                accessibilityLabel={join ? 'Sign in' : 'Create an account'}>
                <Text style={styles.link}>{join ? 'Sign in' : 'Create an account'}</Text>
              </Pressable>
            </View>

            {skip && !fromShop ? (
              <Pressable testID="welcome-skip" onPress={() => auth.store.enterAsGuest()} hitSlop={8} accessibilityRole="button" style={styles.skip}>
                {({ pressed }) => (
                  <Text style={[styles.link, pressed ? styles.pressed : null]}>
                    {skip === 'choice' ? 'Look around first' : 'Continue without signing in (development only)'}
                  </Text>
                )}
              </Pressable>
            ) : null}

            <Text style={styles.small}>
              By continuing you agree to our{' '}
              <Text style={styles.smallLink} accessibilityRole="link" onPress={() => void openWeb('/pages/terms-of-service')}>
                {'Terms of\u00a0Service'}
              </Text>{' '}
              and{' '}
              <Text style={styles.smallLink} accessibilityRole="link" onPress={() => void openWeb('/policies/privacy-policy')}>
                {'Privacy\u00a0Policy'}
              </Text>
              .
            </Text>
          </View>

          <Foot card={card} home={card ? 0 : insets.bottom} />
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

function Labelled({ label, optional, hint, children }: { label: string; optional?: boolean; hint?: string; children: React.ReactNode }) {
  return (
    <View style={styles.field}>
      <Text style={styles.label}>
        {label}
        {optional ? <Text style={styles.optional}> (optional)</Text> : null}
      </Text>
      {children}
      {hint ? <Text style={styles.hint}>{hint}</Text> : null}
    </View>
  );
}

/** One line to type in: the fields' tan hairline, gold while it is being typed in. */
function Line({ ref, ...props }: TextInputProps & { ref?: React.Ref<TextInputInstance> }) {
  const [focused, setFocused] = useState(false);
  return (
    <TextInput
      ref={ref}
      placeholderTextColor="#707276"
      selectionColor={colors.gold500}
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
      style={[styles.input, focused ? styles.inputFocused : null, webOnly]}
      {...props}
    />
  );
}

/**
 * The toned band along the foot, to the very edge of the screen (`home`:
 * the room a phone's home bar takes). It grows into whatever the words
 * leave, and shows the bigger drawing when there is room for it.
 */
function Foot({ card, home }: { card: boolean; home: number }) {
  const [height, setHeight] = useState(0);
  const roomy = height - home >= WINDOW_ROOM;
  return (
    <View
      testID="welcome-foot"
      onLayout={(event) => setHeight(Math.round(event.nativeEvent.layout.height))}
      style={[styles.foot, card ? styles.footCard : null, { paddingBottom: home }]}
      importantForAccessibility="no-hide-descendants"
      accessibilityElementsHidden>
      <Image source={signInWave} alt="" contentFit="fill" style={styles.wave} />
      {/* (Nothing until its height is known, so one drawing doesn't flash before the other.) */}
      {height ? (
        <View style={styles.drawing}>
          <Image source={roomy ? signInWindow : signInSun} alt="" contentFit="contain" style={roomy ? styles.window : styles.sun} />
        </View>
      ) : null}
    </View>
  );
}

// A browser draws its own ring around a focused field; the box shows focus instead.
const webOnly = Platform.OS === 'web' ? ({ outlineStyle: 'none' } as never) : null;

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.signInPaper },
  content: { flexGrow: 1 },
  screenCard: { backgroundColor: '#ece4d6' },
  contentCard: { justifyContent: 'center', paddingVertical: 28, paddingHorizontal: 24 },
  sheet: { flexGrow: 1, width: '100%' },
  // The width, corners and shadow the pop-up has on the website.
  sheetCard: {
    flexGrow: 0,
    maxWidth: 472,
    alignSelf: 'center',
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: 'rgba(214,201,179,0.5)',
    backgroundColor: colors.signInPaper,
    ...shadow.float,
  },
  body: { paddingHorizontal: 26, paddingBottom: 18 },
  bodyCard: { paddingHorizontal: 40, paddingTop: 34, paddingBottom: 26 },
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 22 },
  logo: { width: 112, height: 35 },
  close: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center' },
  pressed: { opacity: 0.6 },
  eyebrow: {
    fontFamily: fonts.label,
    fontSize: 11,
    lineHeight: 15,
    letterSpacing: 1.9,
    textTransform: 'uppercase',
    color: colors.gold700,
    marginBottom: 8,
  },
  title: { fontFamily: fonts.serif, fontSize: 34, lineHeight: serifLine(34, 38), letterSpacing: -0.34, color: colors.ink900 },
  lead: { fontFamily: fonts.text, fontSize: 15.5, lineHeight: 23, color: colors.textSoft, marginTop: 10 },
  form: { marginTop: 20, gap: 14 },
  field: { gap: 7 },
  label: { fontFamily: fonts.label, fontSize: 12.5, lineHeight: 17, letterSpacing: 0.25, color: colors.ink900 },
  optional: { fontFamily: fonts.text, fontSize: 12.5, lineHeight: 17, color: colors.ink600 },
  hint: { fontFamily: fonts.text, fontSize: 12, lineHeight: 17, color: colors.ink600 },
  // 16px keeps phones from zooming into the field.
  input: {
    height: 50,
    paddingHorizontal: 16,
    // Android puts the words at the top of the box otherwise.
    paddingVertical: 0,
    textAlignVertical: 'center',
    borderWidth: 1,
    borderColor: colors.fieldLine,
    borderRadius: radius.md,
    backgroundColor: colors.white,
    fontFamily: fonts.text,
    fontSize: 16,
    color: colors.ink900,
  },
  inputFocused: { borderColor: colors.gold500, boxShadow: '0 0 0 3px rgba(186,149,97,0.16)' } as never,
  news: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  box: {
    width: 20,
    height: 20,
    borderRadius: 5,
    borderWidth: 1,
    borderColor: colors.fieldLine,
    backgroundColor: colors.white,
    alignItems: 'center',
    justifyContent: 'center',
  },
  boxOn: { borderColor: colors.gold600, backgroundColor: colors.gold600 },
  newsText: { flex: 1, fontFamily: fonts.text, fontSize: 14, lineHeight: 20, color: colors.ink900 },
  error: { fontFamily: fonts.text, fontSize: 13, lineHeight: 18, color: '#8a3426' },
  submit: {
    height: 54,
    borderRadius: radius.md,
    backgroundColor: '#ba915c',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  submitPressed: { backgroundColor: '#a67e48' },
  submitBusy: { opacity: 0.7 },
  submitText: { fontFamily: fonts.labelBold, fontSize: 13, lineHeight: 18, letterSpacing: 2.6, textTransform: 'uppercase', color: colors.white },
  note: { fontFamily: fonts.text, fontSize: 13, lineHeight: 19, color: colors.textSoft, marginTop: -4 },
  switch: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6, marginTop: 18 },
  switchText: { fontFamily: fonts.text, fontSize: 14.5, lineHeight: 20, color: colors.textSoft },
  link: { fontFamily: fonts.label, fontSize: 14.5, lineHeight: 20, color: colors.gold700 },
  skip: { alignSelf: 'flex-start', marginTop: 12 },
  small: { fontFamily: fonts.text, fontSize: 12, lineHeight: 17, color: colors.ink600, marginTop: 14 },
  smallLink: { fontFamily: fonts.text, fontSize: 12, lineHeight: 17, color: colors.gold700, textDecorationLine: 'underline' },
  foot: { flexGrow: 1, minHeight: 92, backgroundColor: colors.signInShade },
  footCard: { flexGrow: 0, borderBottomLeftRadius: radius.xl - 1, borderBottomRightRadius: radius.xl - 1 },
  // Over the hairline where the paper ends.
  wave: { width: '100%', height: 30, marginTop: -1 },
  drawing: { flexGrow: 1, alignItems: 'center', justifyContent: 'center', paddingBottom: 14 },
  sun: { width: 72, height: 30 },
  window: { width: 174, height: 205 },
});
