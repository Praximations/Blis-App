# Blis Farms app

The Blis Farms shop as an app for iPhone and Android (and the web), built
with Expo (React Native). It is the website in your pocket: the same
products, the same basket rules for delivery and pickup, the same checkout.

- **Shopify** holds everything: products, sections, the basket, checkout,
  customers and orders. The app reads and writes through Shopify's
  Storefront API and Customer Account API. It has no server of its own.
- **The Blis Delivery app** (`blis-delivery-platform`) decides delivery days,
  capacity and what can't be shipped. The app asks it the same way the website does
  (Shopify's app proxy) and falls back to the rules on the phone when it
  can't be reached.
- **The website theme** (`Blis`) is the reference for looks and wording.

## What's in it

| Screen | What it does |
|---|---|
| Sign-in page (`/welcome`) | The first thing the app shows, drawn like the website's sign-in pop-up: "Create your free account" (email, a mobile number if they like, the newsletter if they tick it) or, for someone who has signed in on this phone before, "Welcome back". One button; Shopify emails a 6-digit code (see [Sign-in first](#sign-in-first)). |
| Home | The website's home page: the same photo of the day, sections, "Recommended for you", "Recently viewed", olive oil, our story. |
| Shop | Every part of the shop, from the store's own `shop-sections` menu, with "Coming soon" for the empty ones. |
| Section (`/collections/…`) | Products two across, categories as chips, sort, "In stock"; what is sold out comes last. |
| Product (`/products/…`) | Photos (tap for full screen), sizes, price, add to basket, description, "Nutrition and ingredients" (the label's Nutrition Facts panel, ingredients, allergens), "You may also like". Fresh food shows where and when we deliver, how far ahead it has to be ordered, and when the price is by exact weight. |
| Search | Suggestions while typing, results, recent searches. |
| Basket | Lines, quantities, discount code, the delivery card (Delivery / Pickup, ZIP check, day; or "we'll ship it"), the $15 for an address outside the usual zone, a driver's tip, checkout. Says so when something sold out or the shop has fewer than asked for. |
| Account | Who is signed in, orders, "Order again", "Buy again", "Follow your driver", favourites, help and policies, "Delete my account". |
| Order (`/orders/…`) | What was in it and where it stands. A pickup order placed in the app also shows where and when to collect it, **Directions**, and the arrival alert's switch. |
| Delivery & pickup | The week's days, order-by times, areas and ZIP codes, from the same rules the basket uses; the pickup place on a map (iPhone) and **Directions** with Apple Maps, Google Maps or Waze. |

Checkout is Shopify's own, opened in the phone's browser sheet, so Apple
Pay, Shop Pay and saved cards work as on the website. When the customer
comes back, the app sees that the order went through and empties the basket.

## Run it

```bash
npm install
```

```bash
npx expo start
```

Then press `w` for the web, `i` for the iOS simulator or `a` for Android, or
scan the code with Expo Go on a phone. It opens on the sign-in page; while
developing, "Continue without signing in (development only)" at its foot
lets you in. The app works against the live shop as it is, without any
setup: browsing, search and the basket need no key, and signing in opens
the website's own page until there is one. (Expo Go
has no map and no arrival alerts: those need a real build, and switch
themselves off there.)

**Setting it up for real** (Shopify admin, building, the app stores) is in
[docs/SETUP.md](docs/SETUP.md), step by step. Two commands do most of it:

```bash
npm run setup
```

asks for the two values from the Shopify admin, checks each against the shop
as you paste it and saves them to `.env`;

```bash
npm run doctor
```

says what is on and what is still missing, at any time. The two values:

| Variable | What it turns on |
|---|---|
| `EXPO_PUBLIC_SHOPIFY_STOREFRONT_TOKEN` | "Local delivery only" (what can't be shipped), nutrition labels, the product photo tints and mood photos, and the delivery rules the Blis Delivery app publishes. |
| `EXPO_PUBLIC_SHOPIFY_CUSTOMER_CLIENT_ID` | Signing in inside the app: orders, "Order again" and "Welcome back" under Account. Without it the sign-in page signs people in on blisfarms.com and lets them into the shop, but the app doesn't know who they are. |

**The Storefront token is needed before release.** Without it only the Blis
Delivery app can tell which products can't be shipped. When that doesn't
answer, the app sells to delivery and pickup addresses only and asks anyone
further away to try again, rather than guess.

## Sign-in first

The app opens on the sign-in page, and the shop stays closed until the
customer has signed in or created an account (the same step: an email
address, then a 6-digit code from Shopify). After that the app opens
straight on Home; signing out leads back to the page, which then says
"Welcome back" with the email address filled in.

**Before there is a client id** the page works too, only differently: its
button opens the website's own sign-in with the email filled in, and the
shop opens behind it. The app isn't told who signed in there, so the page
keeps "Look around first" and Account links to the orders on the website.

One setting, `EXPO_PUBLIC_SIGN_IN_FIRST` in `.env`, decides how firm that is:

| Value | What happens |
|---|---|
| `required` | Nobody gets in without signing in or creating an account. |
| `optional` | The page still comes first, with a "Look around first" button. Account leads back to it; signing out leaves you in the shop. |
| `off` | The app opens on Home; "Sign in or create account" waits under Account. |
| *(empty)* | `required` on phones, `optional` on the web link (sign-in in a browser needs its own addresses in Shopify; see [docs/SETUP.md](docs/SETUP.md)). |

Two things it never does: lock customers out of a build that can't sign them
in itself, and lock you out while developing (there the page has a
"Continue without signing in (development only)" button that customers
never see).

The mobile number is optional. It stays on the phone and goes on the basket
(`Mobile`, as on the website), so the driver has it on the day; signing out
removes it.

Apple sometimes turns down shop apps that demand an account before
browsing; if that happens, `optional` is the answer and needs no other
change. More in [docs/SETUP.md](docs/SETUP.md), part 4.

## Maps and arrival alerts

- **Directions** to a pickup place (Delivery & pickup, the basket's pickup
  card, a pickup order, the car screen) offer Apple Maps, Google Maps or
  Waze. Each is a plain link: the app if the phone has it, the browser if
  not. Waze is given the place's pin (coordinates in the delivery rules,
  `src/delivery/bundled-rules.ts`), so it lands on the spot.
- **The map** on Delivery & pickup is Apple's own, on iPhone (iOS 17 and
  later): free, no key. Android has no in-app map: Google's is free to show
  but needs a Google Cloud account with a payment card, so Android keeps the
  Directions button.
- **Arrival alerts**: a customer with a pickup order to come can be told
  "You've arrived at Swank Farmers Market. Order #1042 is ready. Tap to show
  it." on reaching the place on the pickup day. The app asks about it once,
  when they tap Directions on a pickup order, in plain words, and only then
  does the phone ask for location and notifications. Nobody else is ever
  asked, and saying no changes nothing else. The phone does the watching (a
  circle around the pickup place); the location never leaves it.

Three things to know:

- The app knows an order is a pickup order only when it was **placed in the
  app on that phone** (Shopify doesn't tell a customer's app how an order
  is to be collected). Orders placed on the website show without the pickup
  card.
- Both stores review the use of location while the app is closed. What
  they ask, and the one setting that takes it out again
  (`EXPO_PUBLIC_ARRIVAL_ALERTS`), is in [docs/SETUP.md](docs/SETUP.md), part 4.
- The map and the alerts need a real build. In Expo Go and in a browser
  they switch themselves off and the rest of the app carries on.

## The car screen (Android Auto, CarPlay)

The app is prepared for both and both are switched off. Neither Apple nor
Google lets shops onto a car's screen as such, so it is a small companion:
your order, the pickup place with directions, and "Order again" (checkout
stays on the phone). Android Auto can be turned on and tried with one line
in `.env`; CarPlay needs Apple's permission first, which Apple's own rules
make unlikely for a shop. Neither has been built or run in a car yet.
[docs/CAR.md](docs/CAR.md) has the rules, the steps and the open points.
With the switches off the app is built exactly as it was without it.

## Check it

```bash
npm run check
```

That runs the typecheck, the linter and the tests (`tests/`):

- **unit**: delivery days and cut-offs, ZIP and town matching, the cart
  attributes, the delivery choice with and without the Blis Delivery app,
  the basket (sold out, short stock, order of changes), the sign-in session
  (renewal, expiry, who was here before), when the sign-in page comes first,
  nutrition labels, the car screen (what it shows, "Order again", the
  switches and what they change in the native build), directions links and
  pickup pins, arrival alerts (which orders are pickup orders, which places
  are watched, what is asked and in which order, the notification) and the
  small helpers;
- **iphone** and **android** (`tests/native/`): the real screens, rendered
  as a phone renders them, against a stand-in for Shopify (`fake-shop.ts`):
  the sign-in page first, signing in and out (in the app and on the
  website), "Look around first", from Home to a product, the basket and a
  delivery day, the $15 zone, the tip and shipping, then the directions
  chooser, the map (iPhone only) and a pickup order's arrival question,
  with the phone's permissions stood in for. They catch what a browser
  forgives.

The web version builds with `npm run build:web` into `dist/`; `vercel.json`
lets Vercel do that from the repository for a link to share.

## How it's put together

```
src/
  app/           screens (Expo Router: a file is a screen)
    (tabs)/        Home, Shop, Search, Basket, Account
    products/      /products/<handle>     same paths as the website
    collections/   /collections/<handle>
    orders/        /orders/<id>
    welcome.tsx    the sign-in page
    delivery.tsx, favourites.tsx
  components/    product card, delivery card, buttons, fields…
  shopify/       Storefront API (catalog, cart), Customer Account API (sign-in, orders)
  delivery/      rules, days and cut-offs, the Blis Delivery app, cart attributes
  state/         the basket, the delivery choice, the session, favourites;
                 gate.ts decides whether the sign-in page comes first
  arrival/       arrival alerts for pickup orders: tickets, the plan, the phone's side
  car/           the car screen (Android Auto, CarPlay), off unless switched on
  theme/         colours, type and radii from the website's theme
  lib/           money, HTML, links, storage
  config.ts      which store (EXPO_PUBLIC_* variables)
tests/
scripts/setup.mjs    guided setup (npm run setup)
scripts/doctor.mjs   "is it set up?" (npm run doctor)
index.js         where the app starts (the car's hooks, then the app)
app.json, app.config.js   name, icon, identifiers; the sign-in address from the shop id
plugins/with-car.js, react-native.config.js, metro.config.js   the car screen's build settings
docs/SETUP.md    Shopify admin, building and releasing
store/google-play/   the Play Store listing: texts, pictures, form answers
docs/CAR.md      Android Auto and CarPlay
```

### Delivery, in short

1. Every basket is asked where it is going: a ZIP code or town, or Pickup.
   Inside the delivery areas the customer then picks a day (the day only, no
   time window, as on the website). The days come from the Blis Delivery app
   when it answers (`/apps/blis-delivery/availability`), with a 15-minute
   hold where it gives one; otherwise from the rules: the shop metafield
   `blis_delivery.rules`, the last copy the phone saw, or the copy shipped
   in the app (`src/delivery/bundled-rules.ts`, closed days included).
2. Outside the areas the basket is shipped, unless something in it is "local
   delivery only": its `custom.local_delivery_only` metafield is true, it is
   tagged `local-delivery-only`, or the Blis Delivery app says so.
3. Products tagged `order-by:tuesday` or `order-days-before:3` close their
   days earlier; the basket and the product page say so.
4. North Broward pays $15 ("Outside delivery zone") and any delivery may
   carry a driver's tip. Both are real products in the cart
   (`src/delivery/extras.ts`): the app puts them in and takes them out by
   itself and doesn't count them as items. Checkout waits for the $15.
5. The choice is written to the cart as attributes, exactly as the website
   writes them (`Delivery date`, `Delivery method`, `_blis_date`, `_blis_hold`
   …, see `src/delivery/basket.ts`). They travel with the order, where the
   Blis Delivery app reads them.

### Not in this version

- "My week" (the weekly plan), the inbox, restaurant accounts and quick
  order, and subscriptions: on the website only.
- Lab results (the store has none yet).
- Push notifications from the shop (delivery texts still come by SMS). The
  one notification the app shows is its own arrival alert.
- A map on Android, and the delivery areas on any map: the rules know the
  areas as town names and ZIP codes, not as shapes to draw.
- Pickup details on orders placed on the website (see Maps and arrival
  alerts).
- Favourites are kept on the phone; they don't sync with the website's.
- Our Roots, Find Us, Help, the FAQ and the policies open the website.
- Stories: the shop's blogs are empty, so there is nothing to show yet.

### Good to know

- The app answers the finger in small ways: buttons, product cards and
  tiles give a little when pressed, a heart pops when a product is saved,
  the basket's bag bounces when something goes in, and sheets come up from
  the foot of the screen with a grab-handle (pull it down, tap outside or
  use the cross to close). All of it stands still for someone who has
  turned on "Reduce Motion" on their phone.
- Orders placed in the app carry `_source: Blis Farms app (ios|android|web)`
  in the order's Additional details in the Shopify admin.
- If Shopify ever refuses the Storefront token (deleted in the admin, say),
  the app carries on without it rather than going dark; `npm run doctor`
  says so.
- A screen that fails shows "Something went wrong" with a way to try again,
  not a blank page.
- When a product sells out between the page and the basket, Shopify leaves
  a line of quantity 0 and keeps remarking on it. The app takes that line
  out and says, once, what happened ("Raw Milk is sold out.", "Only 3 of
  Raw Milk are available.").

## Fonts and pictures

EB Garamond (titles) and Google Sans (text), both openly licensed, come from
`@expo-google-fonts`. The website's Greycliff (menus and buttons) is a
commercial font and is not in the app; Google Sans stands in for it. The
logo, app icon and section photos are the theme's own (`Blis/assets`).
