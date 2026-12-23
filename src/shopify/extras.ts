// The two unlisted products behind the driver tip and the outside delivery
// zone fee (see src/delivery/extras.ts), looked up by their handles so the
// app always has today's price.

import { FEE_HANDLE, TIP_HANDLE } from '@/delivery/extras';

import { EXTRAS } from './queries';
import { storefront } from './storefront';
import type { Money } from './types';

export interface Extra {
  variantId: string;
  price: Money;
}
/** null: the shop has no such product (any more), so there is no fee, or no tip to give. */
export interface Extras {
  fee: Extra | null;
  tip: Extra | null;
}

type Found = { variants: { nodes: { id: string; availableForSale: boolean; price: Money }[] } } | null;

const extra = (product: Found): Extra | null => {
  const variant = product?.variants.nodes[0];
  return variant?.availableForSale ? { variantId: variant.id, price: variant.price } : null;
};

export async function getExtras(): Promise<Extras> {
  const data = await storefront<{ fee: Found; tip: Found }>(EXTRAS, { fee: FEE_HANDLE, tip: TIP_HANDLE });
  return { fee: extra(data.fee), tip: extra(data.tip) };
}
