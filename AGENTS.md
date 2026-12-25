# Blis Farms app

The Blis Farms shopping app for iPhone, Android and the web: an Expo (React
Native) app on Shopify's Storefront API. Start with [README.md](README.md);
store and release setup is in [docs/SETUP.md](docs/SETUP.md).

## Project rules

- **The website is the reference.** Looks (colours, type, radii) come from
  `src/theme/tokens.ts`, which copies the theme's tokens (Blis repo,
  `assets/blis-base.css`). Change a look there, not in a screen. Copy on
  screen follows the website's wording ("basket", "favourites").
- **Shopify code lives in `src/shopify/`**, delivery rules in
  `src/delivery/`, what the app remembers in `src/state/`. Screens
  (`src/app/`) and components don't call `fetch` themselves.
- **`src/delivery/days.ts` and `select.ts` are pure**: no clock, no network,
  callers pass `now`. They mirror the website's basket script
  (`assets/blis-theme.js`: shopClock, slotCutoff, upcoming, matchArea) so
  both offer the same days. A change in one belongs in the other.
- **Stores are read through their state.** Components and hooks use the
  snapshot from `useCart()` / `useDelivery()` and the pure functions in
  `src/delivery/select.ts`; they never call a method on a store object while
  rendering (the React Compiler would cache the answer). Store methods are
  for event handlers.
- **Cart attributes are a contract** with the Blis Delivery app (names and
  formats in `src/delivery/basket.ts`, read by blis-delivery-platform on
  `orders/create`). Don't rename them.
- **Nothing secret in the app.** Every `EXPO_PUBLIC_*` value ships to
  phones. The Storefront token is Shopify's public one.
- A child of `<Link asChild>` takes one style object, not an array.
- A serif text gets its line height from `serifLine()` (`src/theme/tokens.ts`):
  Android cuts the tails of g and y off in a tighter line.
- A control with an icon and words gets an `accessibilityLabel` (otherwise
  a screen reader reads the icon's glyph).
- Shopify's cart warnings are handled in one place, `CartStore.settle`
  (`src/state/cart.tsx`): empty lines out, only the remark about the lines
  the change touched, in the basket's words.
- **The tip and the $15 fee are cart lines, not items**
  (`src/delivery/extras.ts`). Screens use `items` and `count` from
  `useCart()`; anything reading `cart.lines` itself goes through
  `itemLines()`. Only `DeliveryStore` puts them in and takes them out, and
  checkout waits until the fee is settled.
- **Every basket is asked where it is going**: a delivery day, a pickup day,
  or shipping. The app books a day, never a time window. If nobody can say
  whether something may be shipped (`shippingUnknown`), it isn't.
- **Whether the sign-in page comes first is decided in one place**,
  `src/state/gate.ts` (`gateFor`, from `EXPO_PUBLIC_SIGN_IN_FIRST`, how
  people sign in (`signInWay`: in the app, or on the website when there is
  no client id), and the session). The root layout closes the shop's
  screens with it; a new top-level screen goes inside that `Stack.Protected`
  unless it must be reachable signed out. The page always has a
  way past it in a build that can't sign people in itself. The page looks
  like the website's pop-up (Blis repo, `snippets/sign-in-dialog.liquid`).
- **Movement is small, and in one place**: `src/lib/motion.ts` (springs,
  the "pop", "Reduce Motion"). Something to tap is a `Tappable` (it gives
  under the finger); a choice from the foot of the screen is a `Sheet`
  (grab-handle, pull down to close). Every movement checks
  `useReduceMotion()`. Use `useAnimated` from there, not React Native's
  `useAnimatedValue`: the web version doesn't have it.
- **Directions are plain links, in one place**: `src/lib/directions.ts`
  (which maps apps, which address) and `DirectionsSheet`. No URL schemes,
  no asking the phone which apps it has.
- **Location is asked for in one place, for one thing**: the arrival
  question on a pickup order (`ArrivalStore.turnOn`, `src/state/arrival.tsx`),
  after the notice in `ArrivalPrompt.tsx` (both app stores require its
  wording; don't shorten it). Nothing else may request location or
  notifications. The three Expo modules behind it are loaded only through
  `src/arrival/native.ts`, the map only in `PickupMap.ios.tsx`: anything
  that needs a real build must switch itself off in Expo Go and on the web
  (`src/lib/native.ts`), never break them.
- A pickup order is known by its **ticket** (`src/arrival/tickets.ts`),
  noted when a pickup basket goes to checkout: Shopify's customer API has
  no field for it. `src/arrival/plan.ts` and `tickets.ts` are pure.
- **The car screen is off unless switched on, and off must mean
  untouched** (docs/CAR.md): with `EXPO_PUBLIC_ANDROID_AUTO` and
  `EXPO_PUBLIC_CARPLAY` empty, the native projects Expo generates and the
  bundle carry nothing of the car library (`react-native.config.js`,
  `metro.config.js`, `app.config.js`). The library is imported in
  `src/car/screen.ts` only, never from a screen or component. What the car
  shows is decided in `src/car/menu.ts` (pure).
- Before committing: `npm run check` (typecheck, lint, tests). The tests in
  `tests/native/` render the real screens as an iPhone and as an Android
  phone against `fake-shop.ts`; a new screen or flow belongs there too.
- `npm run doctor` checks the setup against the shop (token, delivery
  rules, the Blis Delivery app, sign-in). Keep it in step with what the app
  reads: a new token-only field belongs in its token check.
- Route types (`.expo/types`) are written by `npx expo start`; after adding
  a screen, start it once before `npm run typecheck`.

---

This is an Expo/React Native mobile application. Prioritize mobile-first patterns, performance, and cross-platform compatibility.

## Expo has changed — do not trust your training data

Expo ships breaking changes every SDK release. APIs you remember are likely renamed, moved, or removed. Before writing any code that touches an Expo, EAS, or React Native API:

1. Read the major version of the `expo` package in `package.json`.
2. Fetch the matching versioned docs: `https://docs.expo.dev/versions/v<major>.0.0/`
3. For anything else, fetch https://docs.expo.dev/llms.txt — an index of all Expo docs with corrections to common LLM misconceptions. Follow its links to the specific page you need; never answer from memory.

## Commands

```bash
npx expo install <package>  # ALWAYS use instead of npm add — resolves SDK-compatible versions
npx expo start              # start the dev server
npm run check               # typecheck, lint and tests
npx expo-doctor             # diagnose dependency and config issues
npx expo install --fix      # fix incompatible package versions
```

## Navigation & Routing

- Use **Expo Router** for all navigation. Routes live in `src/app/` — every file there is a screen, `_layout.tsx` files define navigators. Keep non-route code (components, hooks, utils) outside `src/app/`.
- Import `Link`, `router`, and `useLocalSearchParams` from `expo-router`.
- Docs: https://docs.expo.dev/router/introduction.md

## Building with EAS

Use EAS to build, sign, and submit the app in the cloud (`eas build`, `eas submit`) and to ship over-the-air updates (`eas update`) — no local Xcode or Android Studio required. Run EAS CLI as `npx eas-cli@latest <command>`.
Docs: https://docs.expo.dev/eas/index.md

## Rules

- If `ios/` and `android/` directories do not exist, they are generated (Continuous Native Generation). Never create or edit them by hand — configure native behavior in `app.json` and config plugins.
- Expo Go only includes its bundled native modules. After adding a library with native code, the app needs a development build: `npx expo run:ios|android` locally, or `eas build --profile development`.
- Prefer recommended Expo modules over third-party libraries. Docs: https://docs.expo.dev/versions/latest/index.md
