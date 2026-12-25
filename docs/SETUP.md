# Setting up the Blis Farms app

From nothing to the app in the App Store and Google Play. Do the parts in
order; each says what it needs and how to tell it worked.

| Part | What you get | Needs | Time |
|---|---|---|---|
| [1. Try it](#1-try-it) | The app on your own phone, against the live shop | A computer | 10 min |
| [2. Connect it to Shopify](#2-connect-it-to-shopify) | Sign-in inside the app with orders, "Local delivery only", nutrition labels | Shopify admin | 20 min |
| [3. Build it](#3-build-it) | An app you can install and send to testers | Free Expo account | 30 min, mostly waiting |
| [4. Release it](#4-release-it) | The app in both stores | Apple ($99 a year) and Google ($25 once) accounts | A few days, mostly review |

Two commands do most of the work:

```bash
npm run setup
```

asks for the two values that come from the Shopify admin, checks each one
against the shop as you paste it, and saves them.

```bash
npm run doctor
```

says where things stand at any time: what is on, what is missing, what to do
next. It only reads.

## 1. Try it

You need [Node.js](https://nodejs.org) (the LTS version) on a computer, and
the free **Expo Go** app on your phone (App Store or Google Play).

In a terminal, in the folder where you want the project:

```bash
git clone https://github.com/Praximations/Blis-App.git
```

```bash
cd Blis-App
```

```bash
npm install
```

```bash
npx expo start
```

A QR code appears. Scan it with the iPhone camera, or from inside Expo Go on
Android (phone and computer on the same Wi-Fi). The app opens on its sign-in
page. Until part 2 is done its button signs you in on blisfarms.com, in the
phone's browser, and lets you into the shop when you come back; or tap
**Continue without signing in (development only)** at the bottom (a button
customers never see). Behind it is the live shop: you can browse, search,
fill a basket and reach Shopify's checkout. Nothing needs setting up for
this.

Two things are missing in Expo Go, because they need a real build of the
app (part 3): the map on Delivery & pickup, and arrival alerts for pickup
orders. Everything else works, including Directions.

To see it in a browser instead, press `w` in that terminal.

**A link anyone can open, without a computer:** import the repository at
[vercel.com/new](https://vercel.com/new). It reads `vercel.json`, builds the
web version and gives you a link that works on any phone.

## 2. Connect it to Shopify

Two things live in the Shopify admin and can't be set up from here. Have the
admin open in a browser, then run:

```bash
npm run setup
```

It walks you through both, in this order.

### The Storefront token (needed before release)

Without it only the Blis Delivery app can say which products can't be
shipped. Whenever that doesn't answer, customers outside the delivery areas
can't check out; nutrition labels are missing too.

1. Add the **Headless** sales channel (free, made by Shopify):
   [apps.shopify.com/headless](https://apps.shopify.com/headless).
2. Open Headless → **Create storefront** → name it "Blis Farms app".
3. Under **Manage API access**, beside **Storefront API**, click **Manage**
   and copy the **public access token**. (Never the private one: that must
   not go in an app.)
4. Make the products visible to it: **Products** → tick the box that selects
   all → **Include in sales channels** → tick the Headless storefront.
   Two products that customers never see in the shop must be among them,
   **Outside delivery zone** and **Driver tip**: the basket adds them by
   itself, and without the first one nobody in North Broward is charged
   the $15. `npm run doctor` checks both.
5. Paste the token when `npm run setup` asks.

It answers at once, e.g. *"Sees 97 products: 40 'Local delivery only', 33
with a nutrition label."* If it says the token sees no products, step 4
isn't done yet; if it says it may not read metafields, allow product
listings and metafields in the storefront's Storefront API permissions.
Press Enter there and it checks again.

### Signing in

The shop uses Shopify's new customer accounts (a one-time code by email).

1. In the same Headless storefront, under **Manage API access**, beside
   **Customer Account API**, click **Manage**.
2. Client type: **Public**, then **Mobile**.
3. **Callback URI**: the address `npm run setup` prints,
   `shop.95581405551.app://callback`. A logout address isn't needed for a
   mobile client.
4. Under Credentials copy the **Client ID** and paste it when asked.

**What changes with it.** The app opens on the sign-in page either way.
Without a client id the page's button opens the website's sign-in, the app
isn't told who signed in, and the page keeps a "Look around first" link.
With one, customers sign in inside the app, see their orders under Account
and are welcomed back by name, and nobody gets into the shop without
signing in or creating an account.

Trying it: in a build (the next part). Expo Go on an iPhone should manage it
too; on Android Expo Go can't come back from Shopify's page, so there the
app keeps using the website's sign-in. Neither has been tried on a real
phone yet.

To make the page looser or firmer, add one line to `.env`:

| Line | What happens |
|---|---|
| `EXPO_PUBLIC_SIGN_IN_FIRST=required` | Sign-in or a new account before anything else, on the web link too. |
| `EXPO_PUBLIC_SIGN_IN_FIRST=optional` | The page comes first, with a "Look around first" button. |
| `EXPO_PUBLIC_SIGN_IN_FIRST=off` | The app opens on Home; sign-in waits under Account. |
| *(no line)* | Required on phones; the web link keeps "Look around first". |

**The web link (Vercel) and sign-in.** A browser comes back to a web
address, not to `shop.…app`, so signing in on the web link only works once
that address is entered in Shopify too. In the same Customer Account API
screen add, for a link `https://your-link.vercel.app`:

- Callback URI: `https://your-link.vercel.app/account`
- JavaScript origin: `https://your-link.vercel.app`
- Logout URI: `https://your-link.vercel.app/account`

That is why the web link keeps its "Look around first" button unless you
write `required` yourself: a link nobody can get past is no use. (Sign-in
opens in a small window there; a browser that blocks it gets a line saying
to allow pop-ups.) If Shopify
doesn't offer those three fields for the client you made (they belong to
its web kind of Public client), leave the web link as it is.

### What it saved

Both values go into a file called `.env`. Everything in it is public by
design (the token is made to ship inside an app, and Shopify limits it per
shopper), so commit it with the project: the builds in part 3 read it.

```bash
git add .env && git commit -m "App settings" && git push
```

Write the admin changes down in `Blis/shopify-setup/STORE-CHANGES.md`, like
every other change to the store.

### The pickup pin (one look)

Directions with Waze, the map on iPhone and the arrival alert all go by the
pickup place's coordinates. For Swank Farmers Market they are in
`src/delivery/bundled-rules.ts`, taken from a public listing of the address
and **not yet checked on the spot**. `npm run doctor` prints a link that
shows the pin on a map: look once that it sits where customers should
arrive (the entrance or the car park). To move it: in Google Maps press and
hold the right spot, copy the two numbers, and put them in that file as
`latitude` and `longitude`.

A second pickup place gets its own two numbers in the same file. If the
Blis Delivery app ever publishes `latitude` and `longitude` with its pickup
places, the app uses those instead.

### The Blis Delivery app (one box to untick, one thing optional)

It is installed and the app uses it: delivery days, what can't be shipped
and holds come from it.

**One box to untick.** Customers choose a day, not a time, on the website
and in the app. As long as **Apps → Blis Delivery → Settings → "Let
customers pick a time window too"** is ticked, the Blis Delivery app refuses
to hold a day without a time, so a nearly full day isn't kept for a customer
while they pay. Orders still go through with the right day.

Optional, to make it complete: the Blis Delivery app writes its rules to
the shop for the website; to let the app read them too (for the ZIP check
and the Delivery & pickup page), give them a definition with Storefront
access: **Settings** → **Custom data** → **Shop** → **Add definition** →
namespace and key `blis_delivery.rules`, type **JSON**, Storefront access
**Read**. Until then the app uses the copy in
`src/delivery/bundled-rules.ts` (the rules as published on 23 December 2026,
with the closed days of Christmas and New Year); if the delivery days,
order-by times, ZIP codes or closed days change before that, change that
file too. This copy only counts for the ZIP check, the Delivery & pickup
page and when the Blis Delivery app doesn't answer.

## 3. Build it

Builds run on Expo's servers, so no Mac is needed for the iPhone app.
Create a free account at [expo.dev](https://expo.dev), then:

```bash
npx eas-cli@latest login
```

```bash
npx eas-cli@latest init
```

A build to install on your own phones and send to testers:

```bash
npx eas-cli@latest build --profile preview --platform all
```

It asks a few questions the first time (let it create the signing keys) and
ends with a link and QR code to install from. For iPhones the first run asks
you to sign in with your Apple Developer account and register the test
phones.

**Android without Expo's servers.** On a computer with the Android SDK and
Java 17, `scripts/build-android.sh 2` makes both files at once (2 being the
version code; Google Play wants a higher one for every upload):

- `dist/android/….apk` to install straight on a phone,
- `dist/android/….aab` to upload to Google Play.

It signs them with the upload key, `blis-upload-key.jks`, made on 25
December 2026 and handed to the owner with its password. The key is not in
this repository, which is public, and must never be. Once a version signed
with it has gone to Google Play, every later one needs the same key: when
Expo's servers build it, give them this key
(`npx eas-cli@latest credentials --platform android`) rather than letting
them make a new one. A lost key can be replaced in Play Console (App
integrity → App signing → Request upload key reset).

An app installed from the `.apk` and the one from Google Play are signed
differently (Google signs its own), so remove the first before installing
the second.

If the built app behaves as if it has no token (no "Local delivery only"
on fresh products), the build didn't read `.env`. Set the values on Expo's
side instead and build again:

```bash
npx eas-cli@latest env:create --environment preview --name EXPO_PUBLIC_SHOPIFY_STOREFRONT_TOKEN --value <token> --visibility plaintext
```

(the same for `EXPO_PUBLIC_SHOPIFY_CUSTOMER_CLIENT_ID`, and for the
`production` environment).

**Try these once on a real phone before releasing.** They can only be tried
in a build, with a real account:

1. Open the app for the first time: the sign-in page. Create an account
   with an email address of your own (the code arrives by email; Shopify
   should ask for the code straight away, not for the address again), then
   under Account see your orders, open one, "Order again". Sign out: the
   page is back, with "Welcome back" and your email address filled in.
2. A basket with a fresh product: ZIP check, day, checkout. Place a test
   order and check that the order in the Shopify admin shows the delivery
   details, and `_source: Blis Farms app` under Additional details. Once
   with ZIP code 33062 as well: the $15 "Outside delivery zone" is in the
   order; and once with a tip.
3. After paying, come back to the app: the basket is empty and says thank
   you.
4. Apple Pay or Shop Pay in the checkout sheet.
5. Delivery & pickup → **Directions**: Apple Maps (iPhone), Google Maps and
   Waze each open on the pickup place; one you don't have installed opens
   in the browser. On iPhone the map shows the pin.
6. **Arrival alerts**, start to finish. Place an order with a pickup day in
   the app, then Account → that order: it shows the pickup card. Tap
   Directions: the question comes first. Say yes, and answer the phone's
   own questions (iPhone: "Allow While Using App", then "Change to Always
   Allow", then notifications; Android: allow location, "Allow all the
   time" on the settings page that opens, then notifications). On the
   pickup day, arrive at the place (or, to try it sooner, move the pin to
   where you are and make the pickup day today): "You've arrived at …"
   appears, also with the app closed, and a tap opens the order.
7. The same order with "Not now" instead: Directions still works, nothing
   was asked, and "Tell me when I arrive" on the order turns it on later.
8. Say no to the phone's question instead: the app carries on, and the
   order says the alerts are blocked, with a link to Settings.
9. An order for delivery: no pickup card, and no question about location
   anywhere.

The Android release build has run on a virtual phone (Android 11, 25 December
2026): sign-in page, shop, product, basket, ZIP check, delivery day, and the
hand-over to Shopify's checkout, without placing an order.

What nobody has tried yet (see also the end of this page): none of 5 to 9
has run on a real phone. On Android, one known limit: if the customer
swipes the app away, some phones stop it entirely and no alert comes until
the app is opened again.

## 4. Release it

```bash
npx eas-cli@latest build --profile production --platform all
```

**Apple.** Join the [Apple Developer Program](https://developer.apple.com/programs/)
($99 a year), then:

```bash
npx eas-cli@latest submit --platform ios
```

In App Store Connect you fill in the listing (name, description,
screenshots from the preview build, the privacy policy link
`https://blisfarms.com/policies/privacy-policy`) and send it for review.
Three things reviewers ask of a shop app:

- **A way in.** The app opens on the sign-in page and sign-in is a code by
  email, so the reviewer can't get past it alone: in App Store Connect's
  review notes give a test account's email address and say that the code
  arrives there (use a mailbox you can forward from, or that they can
  read). Apple also sometimes turns down shop apps that demand an account
  before browsing ("let people use it without a login" unless the account
  is essential). If that is the answer you get, put
  `EXPO_PUBLIC_SIGN_IN_FIRST=optional` in `.env`, build and submit again:
  the page still comes first, with a "Look around first" button under it.
- **Account deletion.** It is in the app (Account → Delete my account) and on
  the website (`https://blisfarms.com/pages/delete-account`, the link Google
  asks for). Both send the request to `marketing@blisfoods.com`, the address
  in the privacy policy. When one arrives: check it comes from the address on
  the account, then in the Shopify admin Customers → the customer → More
  actions → Erase personal data. Shopify carries it out about 10 days later
  and tells the Blis Delivery app, which clears its copy. Look at their
  orders afterwards: if a mobile number is still under Additional details,
  delete it there. If a reviewer wants deletion without an email, the screen
  (`src/app/delete-account.tsx`) can post to a form instead.
- **Privacy answers.** The app itself collects nothing; Shopify handles
  name, email, address and payment at sign-in and checkout, and gets the
  mobile number if a customer gives one (it goes on the order). Answer the
  privacy questions for those. Location is not on that list: Apple's own
  definition is that "data that is processed only on device is not
  'collected'", and the arrival alert's location never leaves the phone.
- **Location "Always".** See [Arrival alerts at review](#arrival-alerts-at-review)
  below: what to write in the review notes.

**Google.** All the texts, pictures and form answers are ready in
[store/google-play/LISTING.md](../store/google-play/LISTING.md).

1. **Open a [Play Console](https://play.google.com/console) account** ($25
   once). An *organization* account needs a D-U-N-S number (free, up to 30
   days). A *personal* account is quicker to open, but has to run a closed
   test with at least 12 testers for 14 days in a row before it may publish.
2. **Two lines in `.env`** (already set) go with the first version:
   `EXPO_PUBLIC_SIGN_IN_FIRST=optional` (the reviewer can look around
   without an emailed code) and `EXPO_PUBLIC_ARRIVAL_ALERTS=ios` (no location
   on Android, so none of Google's location forms; next section).
3. **Build it**, and download the `.aab` file from the link at the end:

   ```bash
   npx eas-cli@latest build --profile production --platform android
   ```

   (or `scripts/build-android.sh`, part 3)

4. **Create the app** in Play Console, upload the `.aab` under Testing →
   Internal testing, and install it from there once on a real phone.
5. **Fill in** the store listing and App content from LISTING.md.
6. **Production → Create new release**, add the same build, send it for
   review.

Later versions can be uploaded with `npx eas-cli@latest submit --platform
android`, once a Google service account key is stored with Expo
([how](https://expo.fyi/creating-google-service-account)). That key is a
password: it never goes into this repository, which is public.

### Arrival alerts at review

The arrival alert uses the phone's location while the app is closed. Both
stores look at that closely. What the app does, so you can say it in their
words:

- It asks **only** a customer with a pickup order to come, **only** when
  they tap Directions on that order, and only after this notice, shown in
  the app with a "Turn on arrival alerts" and a "Not now" button:

  > Blis Farms collects location data to enable arrival alerts for your
  > pickup, even when the app is closed or not in use. Your location is
  > only used on this phone: it is never sent to us or to anyone else.

- It gives the phone a circle around the pickup place to watch (a
  "geofence") and is woken when the phone crosses into it. It does not
  follow the customer, keeps no history, and sends nothing anywhere.
- It can be turned off on any pickup order, and everything else in the app
  works the same without it.

One practical point for both: the pickup card only shows for an order
placed in the app on that phone, so a reviewer signing in to your test
account won't see it. **Record the flow once on your own phones** (step 6
in part 3) and give the stores the video.

**Apple** (App Store Connect → the version → App Review Information →
Notes). The phone's own questions already say what the location is for
(`scripts/lib/arrival.cjs` has the wording). In the notes, write something
like:

> Location ("Always") is used for one feature: an arrival alert for
> customers collecting an order at our pickup place. It is offered only on
> the page of a pickup order, when the customer taps Directions, after an
> explanation in the app. The app monitors one region around the pickup
> place and shows a local notification on arrival; it does not track
> location and nothing leaves the device. The app works fully if the
> customer declines. Video of the flow: (your link).

If the reviewer asks about background modes: the app declares none for
location (watching a region doesn't need one). The one it does declare,
"fetch", comes with Expo's background-task module.

**Google** (Play Console → the app → Policy → **App content** → Sensitive
app permissions → **Location permissions**). The form asks for:

- the one feature that needs location in the background: "Arrival alerts
  for pickup orders", and why it can't work with location only while the
  app is open (the alert has to come while the phone is in a pocket and
  the app closed);
- a short video (Google suggests 30 seconds or less, recorded on an
  Android phone) showing the notice above, the phone's permission
  questions, and the alert arriving;
- a privacy policy that says so. Add a sentence to
  `https://blisfarms.com/policies/privacy-policy`, for example: "The Blis
  Farms app can, if you turn it on, use your phone's location to tell you
  when you arrive to collect an order. This happens on your phone; we
  don't receive or store your location."

In the **Data safety** form, location isn't data the app collects as far
as that form defines it (collected means sent off the phone); read the
form's own wording when you fill it in.

Google weighs how much the feature gives the customer against how much it
asks, and counts convenience for less than, say, safety. **It may say
no.** A release that carries the permission can't go out until the form is
approved.

**If a store says no**, one line in `.env` takes it out, and the next
build has nothing left for that store to review:

| Line | What happens |
|---|---|
| `EXPO_PUBLIC_ARRIVAL_ALERTS=ios` | Arrival alerts on iPhone only. The Android app is built without any location permission. |
| `EXPO_PUBLIC_ARRIVAL_ALERTS=android` | On Android only. The iPhone app never asks. |
| `EXPO_PUBLIC_ARRIVAL_ALERTS=off` | Neither. |

Directions and the map don't depend on it.

Sources: Google's [location in the background](https://support.google.com/googleplay/android-developer/answer/9799150)
and [prominent disclosure](https://support.google.com/googleplay/android-developer/answer/11150561)
pages; Apple's [App Review Guidelines](https://developer.apple.com/app-store/review/guidelines/)
(5.1.1, 5.1.5, 2.5.4) and [App privacy details](https://developer.apple.com/app-store/app-privacy-details/).

### A map on Android (not added)

The iPhone's map is Apple's own and costs nothing. On Android an in-app
map means Google's Maps SDK. Showing the map is free ([Google's price
list](https://developers.google.com/maps/billing-and-pricing/pricing) lists
it as unlimited at no charge), but Google only gives out a working key to
a Google Cloud project with a billing account, which means a payment card
on file ("To use Google Maps Platform products, you must have a billing
account", [Google's FAQ](https://developers.google.com/maps/faq); without
one a key is limited to one request a day). So Android has the Directions
button and no map. If you decide to set that account up, it is a small
change to add: the same module that draws Apple's map on iPhone draws
Google's on Android once it has a key.

**The app's identifier** is `com.blisfarms.app` for both stores (in
`app.json`). Change it before the first upload if you want another; it can't
change afterwards.

## Later

- **A new version**: change `version` in `app.json`, build with the
  production profile, submit.
- **Shopify's API moves on every quarter**: once or twice a year set
  `EXPO_PUBLIC_SHOPIFY_API_VERSION` in `.env` to the current one, then run
  `npm run doctor`.
- **Delivery days or ZIP codes change**: nothing to do once the Blis
  Delivery app's rules are readable (part 2); otherwise update
  `src/delivery/bundled-rules.ts` and release a new version.
- **Android Auto and CarPlay**: prepared and switched off. What each needs,
  and how to turn it on, is in [CAR.md](CAR.md).
- **Something looks wrong**: `npm run doctor` first.
