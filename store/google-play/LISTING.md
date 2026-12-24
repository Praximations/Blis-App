# Google Play listing

Everything Play Console asks for, ready to copy. The steps around it are in
[docs/SETUP.md](../../docs/SETUP.md), part 4.

## Main store listing (Grow users → Store presence)

**App name** (30 characters at most)

```text
Blis Farms: Food with a story
```

**Short description** (80 at most)

```text
Fresh bread, meats, dairy and olive oil, delivered or shipped from Blis Farms.
```

**Full description** (4,000 at most)

```text
Blis Farms brings food from farms and artisans to your table: grass-fed beef from Florida, olive oil from Greece, dairy from Amish farms and more. The app is our whole shop in your pocket.

WHAT YOU'LL FIND
• Sourdough and bagels, baked to order
• TruOlive extra virgin olive oil from the Greek Peloponnese, and vinegars
• Beef, poultry, charcuterie and seafood
• Cheese, butter and eggs
• Honey, salts, spices and more for the pantry
• Treats for your pets

DELIVERY THAT FITS YOUR WEEK
Enter your ZIP code and pick a day. Our own drivers deliver fresh and refrigerated food across much of Palm Beach County and parts of North Broward, or you can collect your order at our pickup place. Pantry products such as olive oil, honey and spices ship across the US.

MADE TO BE EASY
• Browse by section, search, and see what is in stock
• Know how far ahead to order fresh bread and dairy
• See your orders and order your favourites again
• Save foods you like for next time
• Directions to the pickup place with Google Maps or Waze
• Pay in Shopify's secure checkout

Sign in with your email address and a one-time code. There is no password to remember.

Questions? Call us on (954) 399-1131 or write to hello@blismarket.com.
```

**Pictures** (all in this folder)

| Play Console asks for | File |
|---|---|
| App icon, 512 × 512 | `icon-512.png` |
| Feature graphic, 1024 × 500 | `feature-graphic-1024x500.png` |
| Phone screenshots, 1080 × 1920 | `screenshots/1-home.jpg` to `6-delivery.jpg`, in that order |

The screenshots are the app's real screens with real products, taken from its
web version at phone size on 24 December 2026. Retake them when prices or the
look change a lot. Tablet screenshots can be left out.

## Store settings (Grow users → Store presence)

| Field | Answer |
|---|---|
| App or game | App |
| Category | Food & Drink |
| Email | hello@blismarket.com |
| Phone | +1 954 399 1131 |
| Website | https://blisfarms.com |

## App content (Monitor and improve → Policy and programs)

| Form | Answer |
|---|---|
| Privacy policy | `https://blisfarms.com/policies/privacy-policy` |
| Ads | No, the app has no ads |
| Sign-in details | Some of the app is restricted; see below |
| Content rating | Category "All other app types". No to every question about violence, sex, language, drugs, gambling, user content and sharing location. If it asks about buying: physical goods only |
| Target audience | 18 and over |
| Data safety | See below |
| Advertising ID | No, the app doesn't use one |
| Government app, financial features, health | No, none, none |

If a form's wording differs from this, answer what it asks; menus move.

### Sign-in details

Shopify signs people in with a code sent by email, and that can't be turned
off for a reviewer. So make a mailbox for this alone (not your own), create
an account with it in the app, place one small order so Account isn't empty,
and give Google the mailbox's address and password. Under "Any other
instructions":

```text
The whole shop can be used without an account: tap "Look around first" on the first screen.

To see an account and its orders:
1. On the first screen tap "Sign in", type the email address given here and tap Continue.
2. Shopify emails a 6-digit code. Open the mailbox with the address and password given here and read the code. Two-step verification is off.
3. Type the code. The app opens on Home; orders are under Account.

Products are physical food, paid for in Shopify's checkout. Please don't complete a purchase: orders are real.
```

"Look around first" is there when the app was built with
`EXPO_PUBLIC_SIGN_IN_FIRST=optional`.

### Data safety

- Does the app collect or share user data? **Yes**
- Is all of it encrypted in transit? **Yes**
- How do people create an account? **Another way** (a one-time code by email)
- Delete account link: `https://blisfarms.com/pages/delete-account`
- Can people ask for some data to be deleted without deleting the account?
  **Optional question**; leave it out, or say No

| Data type | Collected | Shared | Required? | What for |
|---|---|---|---|---|
| Name | Yes | No | Optional | App functionality, Account management |
| Email address | Yes | No | Optional | App functionality, Account management, Developer communications, Advertising or marketing (only the newsletter box) |
| Phone number | Yes | No | Optional | App functionality (delivery texts) |
| Address | Yes | No | Optional | App functionality (delivery) |
| Purchase history | Yes | No | Optional | App functionality, Account management |
| In-app search history | Yes | No | Optional | App functionality |

Why:

- "Shared" is No because Shopify and the Blis Delivery app work for the shop,
  on its instructions; Google doesn't count that as sharing.
- "Optional" because the shop can be used without giving any of it. It holds
  as long as "Look around first" is on.
- Searches go to Shopify to find products. Whether Shopify keeps them isn't
  clear, so the table is on the careful side.
- Card details are typed in Shopify's checkout, not in the app.
- **Location: not collected.** With `EXPO_PUBLIC_ARRIVAL_ALERTS=ios` the
  Android app doesn't even have the permission. A ZIP code someone types is
  their address, not the phone's location.
- There is no analytics, advertising or crash-report service in the app. If
  one is ever added, this form changes with it.

## The first release

**Countries**: United States.

**Release notes**

```text
The first Blis Farms app: the whole shop, your delivery day and your orders in one place.
```
