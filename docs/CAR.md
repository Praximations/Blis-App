# The car screen: Android Auto and Apple CarPlay

The app is prepared for both, and both are **switched off**. This page says
what the car screen would show, what Apple and Google require before it may
be turned on, how to turn it on, and what has not been tried yet.

In short:

- A car screen is not a second phone screen. Apple and Google only let
  certain kinds of app onto it, each draws the screen itself from a few
  fixed layouts, and **neither has a kind for shops**.
- So the Blis Farms car screen is small: your order, where to pick up (with
  directions), and "Order again". Browsing, the basket and checkout stay on
  the phone.
- **Android Auto** is the realistic one: the app fits Google's "point of
  interest" kind, and you can try it yourself before Google reviews it.
- **CarPlay** needs Apple's permission first (an "entitlement"), and Apple's
  rules as written leave a shop like this one out. You can ask; expect a no.
- With the switches off the app is built exactly as before. That has been
  checked (see [Where it stands](#where-it-stands)).

## What the stores allow

**Apple** ([CarPlay Developer Guide](https://developer.apple.com/download/files/CarPlay-Developer-Guide.pdf),
October 2026) lists the kinds of app CarPlay takes: audio, communication,
driving task, EV charging, fueling, navigation, parking, public safety,
quick food ordering, video and voice-based conversational apps. The two a
shop could ask for:

- *Quick food ordering.* "Quick food ordering apps must be Quick Service
  Restaurant (QSR) apps designed primarily for driving-oriented food orders
  (for example, drive thru, pick up) when in CarPlay and are not intended to
  be general retail apps (for example, supermarkets, curbside pickup)."
  Ordering must be simplified: "a list of recent orders, or favorites
  limited to 12 items each".
- *Driving task.* "Driving task apps must enable tasks people need to do
  while driving. Tasks must actually help with the drive, not just be tasks
  that are done while driving", and they "are not intended to be location
  finders (for example, store finders)".

Both may use a list, an information page and an alert, two screens deep
(three from iOS 26.4), which is all the Blis Farms car screen uses.

**Google** ([supported app categories](https://developer.android.com/training/cars))
takes navigation, point of interest, internet of things, weather, media,
messaging and calling apps on Android Auto. There is no shopping kind. A
[point of interest app](https://developer.android.com/training/cars/apps/poi)
lets "the user discover and navigate to points of interest and take
relevant actions", and the [quality guidelines](https://developer.android.com/docs/quality-guidelines/car-app-quality)
ask that it "provide meaningful functionality relevant to driving", that
tasks take "five screens or fewer", and that purchases, if any, are "simple
flows ... using shortcuts such as recent or favorite purchases".

## What the Blis Farms car screen shows

One list, and one page behind each row:

| On the list | What it opens |
|---|---|
| **Your order**: "Order #1042 · Being prepared · 3 items · $40" | Its status, when it was placed, where it is going; "Call us". |
| **Pickup**: "Swank Farmers Market · Saturday · 10 am – 1 pm" | When, where, the order-by time; **Directions** (the same choice as on the phone: Apple Maps, Google Maps or Waze) and "Call us". |
| **Order again**: the last three orders | Puts that order back in the basket and says "Check out on your phone once you have parked." |

Signed out, it shows the pickup place and "Sign in on your phone". Payment
never happens in the car: Shopify's checkout is a web page, and neither
store would allow it there anyway.

The places, days and hours come from the same delivery rules as the basket,
so they follow the Blis Delivery app without a new version of this one.

## Where it stands

| | |
|---|---|
| What the car screen shows, and "Order again" | Written and tested (`npm run check`: 31 tests, the screen itself against a stand-in car). |
| Both switches off | Checked: the iPhone and Android projects Expo generates are identical, file for file, to the ones from before the car screen existed; the car library is left out of the native build and out of the app's JavaScript. |
| Switches on | Checked as far as this project can without a Mac or the Android SDK: Expo generates the projects with the right settings (below), the library is built in on the right platform only, and the app's JavaScript bundles. |
| A real build with a switch on | **Not done.** Nobody has compiled it, on either platform. |
| The screen in a car, or a car simulator | **Not done.** |

See [What has not been tried](#what-has-not-been-tried) before promising
anyone a date.

## Turning on Android Auto

1. In `.env` add:

   ```
   EXPO_PUBLIC_ANDROID_AUTO=on
   ```

2. Make a build for your own phone (docs/SETUP.md, part 3):

   ```bash
   npx eas-cli@latest build --profile preview --platform android
   ```

3. Try it before anyone else sees it. On the phone: Android Auto settings →
   tap the version number ten times → developer settings → **Unknown
   sources** on. Then either plug into a car, or use Google's
   [Desktop Head Unit](https://developer.android.com/training/cars/testing/dhu)
   on a computer. Check the list in
   [What has not been tried](#what-has-not-been-tried).
4. When it works: Play Console → the app → **Advanced settings** → **Form
   factors** → **Add form factor** → **Android Auto**, and release to a
   testing track. Google reviews every release that carries an Android Auto
   app against its car guidelines; for open testing and production the
   review has to pass before the release goes out. Give the reviewer a test
   account, as for the phone app.

What the switch does to the Android app: it builds in the car library,
declares the app a point of interest app for Android Auto, and removes the
permissions the library asks for on behalf of navigation apps (a location
service, the microphone, the car's speed, fuel and mileage), none of which
the shop's car screen uses. (Whether the app may use location at all is the
arrival alert's business, not the car's: docs/SETUP.md, part 4.)

## Turning on CarPlay

1. **Ask Apple first.** [developer.apple.com/carplay](https://developer.apple.com/carplay/)
   → "Request CarPlay app entitlement" (it needs the Apple Developer
   account). Say plainly what the car screen does, and ask for the *driving
   task* entitlement, or *quick food ordering* if Apple prefers. Read
   [What the stores allow](#what-the-stores-allow) first: a farm shop with
   delivery and a weekly pickup is close to what Apple names as *not*
   meant. Nothing below can be built before Apple says yes.
2. If Apple grants it: in the Apple Developer account, enable the CarPlay
   capability on the app's identifier (`com.blisfarms.app`), so the signing
   profile carries it. `npx eas-cli@latest credentials` then makes a new
   profile.
3. In `.env` add the entitlement Apple granted:

   ```
   EXPO_PUBLIC_CARPLAY=driving-task
   ```

   (or `quick-ordering`).
4. Build. The car library needs **Xcode 27** to compile; choose an EAS
   build image that has it.
5. Try it with Apple's CarPlay Simulator (in Xcode 27's Device Hub, with an
   iPhone attached) before sending it to review. "Once a CarPlay app
   entitlement is added to your app, your app icon will appear on the
   CarPlay home screen. You cannot selectively show or hide CarPlay for
   certain people."

What the switch does to the iPhone app is larger than on Android: the car
library takes over starting the app (so that the car can open it while the
phone stays locked), for the phone's screen as well as the car's. That is
why the phone app itself has to be tested again with it on.

## What has not been tried

Everything here needs a build and a car (or a simulator), which this
project has not had. Whoever turns a switch on should check each:

- **It compiles.** The car library
  ([@iternio/react-native-auto-play](https://github.com/Iternio-Planning-AB/react-native-auto-play),
  made by a navigation app's developers) is the only maintained one for
  this version of React Native, and the release used is a **pre-release**
  (0.13.0), pinned exactly. Its notes say React Native 0.88, Xcode 27.
- **The phone app still behaves, on iPhone, with CarPlay on**: the launch
  screen goes away (the library notes that `expo-splash-screen` can stick
  when the library runs the scenes), signing in comes back to the app, and
  coming back from checkout empties the basket.
- **The car opens the app on its own**, with the phone locked and the app
  not running: the list appears, signed in.
- **Directions and "Call us"** start in the car. They are sent the way the
  phone app sends them (the same links to Apple Maps, Google Maps or Waze,
  and a phone number); the library has no call of its own for this, and a
  car may want it asked differently.
- **The lists fit.** Cars cut long lists and long lines short, each to its
  own limit.
- **Signing in and out on the phone** while connected: the list follows.

If the first of these fails on Android, turning the switch off again
restores the app exactly.

## For developers

```
src/car/menu.ts      what the car shows, from orders and the delivery rules (pure, tested)
src/car/screen.ts    the same, as the car's templates; "Order again"; follows sign-in
src/car/index.ts     startCar(): only when switched on and built in
src/car/timers.ts    the library's timers, first thing in index.js
index.js             the app's entry: car timers, the app, the car screen
scripts/lib/car.cjs  the two switches, read at build time
react-native.config.js   builds the library in only where its switch is on
metro.config.js      leaves its JavaScript out of the bundle where it is off
plugins/with-car.js  the native settings: Android Auto category and permissions,
                     CarPlay entitlement, scenes and app delegate
tests/car-*.test.ts
```

- The car library is used in `src/car/screen.ts` and nowhere else. A screen
  of the phone app never imports it.
- The CarPlay part of the plugin edits the app delegate Expo SDK 58 writes.
  It stops the build with a message, rather than guess, if a later Expo
  writes it differently; `tests/car-setup.test.ts` runs it against the
  delegate of the installed Expo, so `npm run check` says so first.
- Changing what the car shows is a change to `menu.ts` and `screen.ts`
  only. If a reviewer objects to "Order again", it is one section there.
