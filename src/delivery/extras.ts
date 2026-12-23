// Two lines in a basket that aren't things from the shop: the driver tip
// and the fee for an address outside the usual delivery zone. On the
// website they are two unlisted products (Blis repo, assets/blis-theme.js:
// createBasketTip, createBasketFee), so they are priced, charged and shown
// on the order like any line, and the app does the same. They don't count
// as items, aren't listed with them, and the delivery rules don't see them.

import { numericId } from '@/shopify/storefront';
import type { Cart, CartLine } from '@/shopify/types';

/** $1 a unit: the quantity is the tip in dollars. */
export const TIP_HANDLE = 'driver-tip';
/** One unit; its price is the fee. */
export const FEE_HANDLE = 'outside-delivery-zone';
export type ExtraHandle = typeof TIP_HANDLE | typeof FEE_HANDLE;

/** The same two as past orders name them, which give a product's number and not its handle. */
const EXTRA_PRODUCTS = ['15558630998383', '15660399952239'];
export const isExtraProduct = (productId: string | null | undefined) => !!productId && EXTRA_PRODUCTS.includes(numericId(productId));

/** What "Order again" puts in the basket: what the shop still knows, less the tip and the fee of that time. */
export const orderAgainLines = (order: { lineItems: { nodes: { productId: string | null; variantId: string | null; quantity: number }[] } }) =>
  order.lineItems.nodes
    .filter((line) => line.variantId && line.quantity > 0 && !isExtraProduct(line.productId))
    .map((line) => ({ merchandiseId: line.variantId as string, quantity: line.quantity }));

export const TIP_CHOICES = [3, 5, 8];
export const MAX_TIP = 200;

// Theme settings > Local delivery: the areas that pay the fee, and the
// towns only part of which we deliver to, where a name isn't enough and the
// ZIP code decides. Not part of the rules the delivery app publishes, so a
// change there is a change here.
const FEE_AREAS = ['North Broward'];
const PART_TOWNS = [
  'Broward',
  'Deerfield Beach',
  'Pompano Beach',
  'Lighthouse Point',
  'Hillsboro Beach',
  'Lauderdale-by-the-Sea',
  'Sea Ranch Lakes',
  'Oakland Park',
  'Fort Lauderdale',
];

const plain = (s: string | null | undefined) =>
  (s ?? '')
    .toLowerCase()
    .replace(/[^a-z\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

export const paysFee = (area: string | null | undefined) => FEE_AREAS.some((a) => plain(a) === plain(area));

/** "Pompano Beach", or the start of it ("pompano"). */
export function isPartTown(query: string): boolean {
  const name = plain(query);
  return !!name && PART_TOWNS.some((t) => name.includes(plain(t)) || (name.length >= 4 && plain(t).startsWith(name)));
}

const isExtra = (line: CartLine) => {
  const handle = line.merchandise.product.handle;
  return handle === TIP_HANDLE || handle === FEE_HANDLE;
};

/** What the customer is buying. (A line of quantity 0 is what a sold-out product leaves behind.) */
export const itemLines = (cart: Cart | null): CartLine[] =>
  (cart?.lines.nodes ?? []).filter((line) => line.quantity > 0 && !isExtra(line));

export const itemCount = (cart: Cart | null) => itemLines(cart).reduce((sum, line) => sum + line.quantity, 0);

export const extraLine = (cart: Cart | null, handle: ExtraHandle): CartLine | null =>
  cart?.lines.nodes.find((line) => line.quantity > 0 && line.merchandise.product.handle === handle) ?? null;
