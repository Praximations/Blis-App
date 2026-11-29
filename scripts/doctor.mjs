#!/usr/bin/env node
// "Is the app set up?" Asks the shop the same things the app asks it and
// says, in plain words, what is on, what is missing and what to do next.
//
//   npm run doctor
//
// It only reads. Values come from the environment, then .env.local, then .env.

import fs from 'node:fs';
import path from 'node:path';

import arrival from './lib/arrival.cjs';
import car from './lib/car.cjs';
import { checkShop, checkToken, discoverSignIn, looksLikeClientId, readSettings, request, root, storefront } from './lib/shop.mjs';

const settings = readSettings();
const { domain, store, token, clientId, shopId, proxyPath, signInFirst } = settings;

const results = [];
const say = (mark, title, detail = '', todo = '') => results.push({ mark, title, detail, todo });
const ok = (title, detail) => say('ok', title, detail);
const warn = (title, detail, todo) => say('warn', title, detail, todo);
const fail = (title, detail, todo) => say('fail', title, detail, todo);

// ─── 1. The shop ────────────────────────────────────────────────────────────

const shop = await checkShop(settings);
if (shop.problem) {
  fail('The shop', shop.problem, 'Check EXPO_PUBLIC_SHOPIFY_STORE_DOMAIN and EXPO_PUBLIC_SHOPIFY_API_VERSION, and your connection.');
} else {
  ok('The shop', `${shop.name} at ${domain}: ${shop.products} products, ${shop.forSale} for sale.`);
}
const reachable = !shop.problem;

// ─── 2. The Storefront token ────────────────────────────────────────────────

let tokenWorks = false;
if (!reachable) {
  // Nothing more can be said about the token.
} else if (!token) {
  warn(
    'Storefront token',
    "Not set. The app can't tell which products are \"Local delivery only\", so a basket of fresh food would reach checkout without a delivery day.",
    'Needed before release. The quickest way: npm run setup',
  );
} else {
  const check = await checkToken(settings, token);
  if (check.state === 'ok') {
    tokenWorks = true;
    ok('Storefront token', check.detail);
  } else if (check.state === 'refused') {
    fail('Storefront token', check.detail, 'Copy the public access token again from Sales channels > Headless > your storefront > Storefront API (npm run setup checks it as you paste).');
  } else if (check.state === 'no-metafields') {
    fail('Storefront token', check.detail, "In the Headless storefront's Storefront API permissions, allow product listings and metafields.");
  } else if (check.state === 'no-products') {
    tokenWorks = true;
    warn('Storefront token', check.detail, 'Publish the products to the Headless storefront: Products > select all > Include in sales channels.');
  } else {
    tokenWorks = true;
    warn('Storefront token', check.detail, 'If fresh products should be: check they are published to the Headless storefront and that custom.local_delivery_only has Storefront access.');
  }
}

// ─── 3. Delivery: the rules and the Blis Delivery app ───────────────────────

/** The pickup days in the rules the Blis Delivery app publishes, when they could be read. */
let publishedPickups = [];

if (reachable) {
  let published = null;
  if (tokenWorks) {
    const rules = await storefront(settings, '{ shop { metafield(namespace: "blis_delivery", key: "rules") { value } } }');
    try {
      published = rules.data?.shop?.metafield?.value ? JSON.parse(rules.data.shop.metafield.value) : null;
    } catch {
      published = null;
    }
  }
  if (published?.slots?.length) {
    publishedPickups = published.slots.filter((s) => s?.type === 'pickup' && s.location);
    const days = [...new Set(published.slots.map((s) => `${s.day} (${s.type})`))].join(', ');
    ok('Delivery rules', `Published by the Blis Delivery app${published.updatedAt ? ` on ${String(published.updatedAt).slice(0, 10)}` : ''}: ${days}.`);
  } else {
    warn(
      'Delivery rules',
      'Using the copy shipped in the app (src/delivery/bundled-rules.ts): Wednesday, Friday and Sunday delivery, Saturday pickup.',
      tokenWorks
        ? 'Fine until the days or ZIP codes change. To follow the Blis Delivery app automatically: docs/SETUP.md, step 3.'
        : 'Fine until the days or ZIP codes change; then change that file too.',
    );
  }

  const proxy = await request(`${store}${proxyPath}/config`, { headers: { Accept: 'application/json' } });
  const isJson = (proxy.headers.get('content-type') ?? '').includes('json');
  const config = proxy.ok && isJson ? await proxy.json().catch(() => null) : null;
  if (config?.methods) {
    ok('Blis Delivery app', `Answering: ${config.methods.join(', ')}; ${config.pickupLocations?.length ?? 0} pickup place(s). Days, time windows and holds come from it.`);
  } else {
    warn(
      'Blis Delivery app',
      `Not answering at ${proxyPath} (${proxy.status || 'no answer'}). The app works out delivery days from the rules instead; no time windows, no capacity holds.`,
      'Nothing to do in this app: it starts using the Blis Delivery app by itself once that is installed on the shop.',
    );
  }
}

// ─── 4. Signing in ──────────────────────────────────────────────────────────

if (reachable) {
  const signIn = await discoverSignIn(settings);
  if (!signIn) {
    warn('Sign-in', "The shop's sign-in address can't be read.", 'Check that the shop uses new customer accounts (Settings > Customer accounts).');
  } else if (signIn.shopId && signIn.shopId !== shopId) {
    fail('Sign-in', `EXPO_PUBLIC_SHOPIFY_SHOP_ID is ${shopId} but this shop's id is ${signIn.shopId}.`, `Set EXPO_PUBLIC_SHOPIFY_SHOP_ID=${signIn.shopId} (npm run setup does it).`);
  } else if (!clientId) {
    warn(
      'Sign-in',
      'No client id. The Account tab opens the website instead of signing in inside the app, and the app opens on Home: the sign-in page only comes first once people can sign in.',
      `npm run setup. The callback address to enter in Shopify is shop.${shopId}.app://callback`,
    );
  } else if (!looksLikeClientId(clientId)) {
    warn('Sign-in', "The client id doesn't look like one (Shopify's are long codes of letters, digits and dashes).", 'Copy it again from the Headless storefront > Customer Account API.');
  } else {
    ok('Sign-in', `Client id set. In Shopify the callback address must be shop.${shopId}.app://callback (sign-in itself can only be tried in a build on a phone).`);
    // What the app opens on (src/config.ts: signInFirstFrom).
    const setting = 'EXPO_PUBLIC_SIGN_IN_FIRST';
    if (signInFirst && !['required', 'optional', 'off'].includes(signInFirst)) {
      warn('Sign-in first', `${setting} is "${signInFirst}", which isn't one of required, optional, off. The app treats it as left empty.`, `Set ${setting} in .env to one of the three, or leave it empty.`);
    } else if (signInFirst === 'off') {
      ok('Sign-in first', `Off (${setting}=off). The app opens on Home; sign-in is under Account.`);
    } else if (signInFirst === 'optional') {
      ok('Sign-in first', `Optional (${setting}=optional). The app opens on the sign-in page, with "Look around first".`);
    } else {
      ok(
        'Sign-in first',
        `Required${signInFirst ? ` (${setting}=required), on the web link too` : ' on phones; the web link keeps a "Look around first" button'}. Nobody gets into the app without signing in or creating an account. Apple sometimes asks shop apps to allow browsing without an account: ${setting}=optional does that (docs/SETUP.md, part 4).`,
      );
    }
  }
}

// ─── 5. The car screen ──────────────────────────────────────────────────────

{
  const settings = car.carSettings();
  for (const problem of settings.problems) fail('Car screen', problem, 'docs/CAR.md');
  if (!settings.problems.length && !settings.androidAuto && !settings.carPlay) {
    ok('Car screen', 'Off (Android Auto and CarPlay): the app is built without it. docs/CAR.md says what each needs before it can be turned on.');
  }
  if (settings.androidAuto) {
    warn(
      'Android Auto',
      'On: Android builds carry a car screen (a "point of interest" app). Google reviews it once Android Auto is added as a form factor in Play Console.',
      'A build with this on has not been compiled or tried in a car from this project: do that first (docs/CAR.md, "What has not been tried").',
    );
  }
  if (settings.carPlay) {
    warn(
      'CarPlay',
      `On (${settings.carPlay}): iPhone builds need Apple's ${settings.carPlayEntitlement} entitlement in the signing profile, and Xcode 27. Without the entitlement the build can't be signed.`,
      'A build with this on has not been compiled or tried from this project, and it changes how the phone app starts: test the phone app again too (docs/CAR.md).',
    );
  }
}

// ─── 6. Maps and arrival alerts ─────────────────────────────────────────────

{
  // The pickup places and their pins, as the copy of the rules shipped in the app has them.
  const source = fs.readFileSync(path.join(root, 'src/delivery/bundled-rules.ts'), 'utf8');
  const bundled = [...source.matchAll(/\{\s*day: '\w+',\s*type: 'pickup',([\s\S]*?)\n {4}\}/g)].map(([, body]) => ({
    location: /location: '([^']*)'/.exec(body)?.[1] ?? '',
    latitude: Number(/latitude: (-?[\d.]+)/.exec(body)?.[1] ?? NaN),
    longitude: Number(/longitude: (-?[\d.]+)/.exec(body)?.[1] ?? NaN),
  }));
  const pinned = (place) => Number.isFinite(Number(place.latitude)) && Number.isFinite(Number(place.longitude)) && !(Number(place.latitude) === 0 && Number(place.longitude) === 0);
  const sameName = (a, b) => String(a).trim().toLowerCase() === String(b).trim().toLowerCase();
  const places = new Map();
  for (const place of [...bundled, ...publishedPickups]) {
    const known = pinned(place) ? place : bundled.find((b) => sameName(b.location, place.location) && pinned(b));
    places.set(String(place.location).trim().toLowerCase(), { name: place.location, pin: known ? [Number(known.latitude), Number(known.longitude)] : null });
  }
  for (const { name, pin } of places.values()) {
    if (pin) {
      ok(
        `Pickup pin: ${name}`,
        `${pin[0]}, ${pin[1]}. Waze, the map on iPhone and the arrival alert go by it. Look at it once: https://www.google.com/maps?q=${pin[0]},${pin[1]}`,
      );
    } else {
      warn(
        `Pickup pin: ${name}`,
        'No coordinates. Directions still work by the address, but there is no map and no arrival alert for this place.',
        'Add latitude and longitude to its pickup day in src/delivery/bundled-rules.ts (in Google Maps: press and hold the spot, copy the two numbers).',
      );
    }
  }

  const alerts = arrival.arrivalSettings();
  for (const problem of alerts.problems) fail('Arrival alerts', problem, 'docs/SETUP.md, part 4');
  if (!alerts.problems.length) {
    const where = alerts.ios && alerts.android ? 'iPhone and Android' : alerts.ios ? 'iPhone only' : alerts.android ? 'Android only' : '';
    if (where) {
      ok(
        'Arrival alerts',
        `On (${where}). Those builds ask for location while the app is closed, which ${alerts.ios && alerts.android ? 'both stores review' : alerts.ios ? 'Apple reviews' : 'Google reviews'} before release (docs/SETUP.md, part 4). They need a real build (not Expo Go), and have not been tried on a real phone from this project.`,
      );
    } else {
      ok('Arrival alerts', 'Off (EXPO_PUBLIC_ARRIVAL_ALERTS=off): the app is built without any location permission.');
    }
  }
  ok('Map', "iPhone: Apple's own map on Delivery & pickup (free, no key; needs a real build and iOS 17). Android: none, by choice: Google's needs a Cloud account with a payment card (docs/SETUP.md).");
}

// ─── The answer ─────────────────────────────────────────────────────────────

const marks = { ok: '✓', warn: '!', fail: '✗' };
console.log(`\nBlis Farms app: setup check for ${domain}\n`);
for (const r of results) {
  console.log(` ${marks[r.mark]} ${r.title}`);
  if (r.detail) console.log(`     ${r.detail}`);
  if (r.todo) console.log(`     → ${r.todo}`);
}
const failed = results.some((r) => r.mark === 'fail');
const release = !failed && tokenWorks;
console.log('');
console.log(failed ? 'Something above needs fixing before the app will work properly.' : 'The app will run as it is: npx expo start');
console.log(release ? 'Ready to build for the stores (docs/SETUP.md, part 3).' : 'Not ready for the stores yet: the Storefront token comes first (npm run setup).');
console.log('');
process.exit(failed ? 1 : 0);
