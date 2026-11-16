export type WholesaleDiscountType = 'price' | 'percent' | 'amount';

export const MAX_WHOLESALE_TIERS = 5;

/** Palier de gros prêt à l'emploi : prix unitaire dès `min_qty` pièces. */
export type WholesaleTier = { min_qty: number; unit_price: number };

type RawTier = { min_qty?: string | number | null; unit_price?: string | number | null };

export type PricedProduct = {
  sale_price?: string | number | null;
  wholesale_price?: string | number | null;
  wholesale_min_qty?: string | number | null;
  wholesale_tiers?: RawTier[] | null;
};

/** Paliers triés par quantité ; retombe sur l'ancien prix de gros unique. */
export function wholesaleTiers(product: Omit<PricedProduct, 'sale_price'>): WholesaleTier[] {
  const raw = Array.isArray(product.wholesale_tiers) ? product.wholesale_tiers : [];
  const tiers = raw
    .map((t) => ({ min_qty: Number(t?.min_qty || 0), unit_price: Number(t?.unit_price || 0) }))
    .filter((t) => t.min_qty > 0 && t.unit_price > 0);
  if (!tiers.length) {
    const legacy = Number(product.wholesale_price || 0);
    if (legacy > 0) tiers.push({ min_qty: Number(product.wholesale_min_qty || 10), unit_price: legacy });
  }
  return tiers.sort((a, b) => a.min_qty - b.min_qty);
}

/** Prix unitaire pour une quantité : le meilleur palier atteint, sinon le prix de détail. */
export function priceForQty(retail: number, tiers: WholesaleTier[], qty: number): number {
  let price = retail;
  for (const tier of tiers) {
    if (qty >= tier.min_qty && (price <= 0 || tier.unit_price < price)) price = tier.unit_price;
  }
  return price;
}

/** Palier actif et prochain palier à débloquer pour une quantité donnée. */
export function tierProgress(tiers: WholesaleTier[], qty: number) {
  let activeIndex = -1;
  tiers.forEach((t, i) => { if (qty >= t.min_qty) activeIndex = i; });
  const next = tiers[activeIndex + 1] || null;
  return { activeIndex, active: activeIndex >= 0 ? tiers[activeIndex] : null, next };
}

export function unitPriceForQty(product: PricedProduct, qty: number): number {
  return priceForQty(Number(product.sale_price || 0), wholesaleTiers(product), qty);
}

export function previewWholesalePrice(
  salePrice: string,
  type: WholesaleDiscountType,
  value: string,
  directPrice: string,
): number | null {
  const retail = Number(salePrice || 0);
  if (type === 'percent') {
    const pct = Number(value || 0);
    if (pct <= 0 || pct >= 100 || retail <= 0) return null;
    return Math.round((retail * (100 - pct) / 100) * 100) / 100;
  }
  if (type === 'amount') {
    const amount = Number(value || 0);
    if (amount <= 0 || amount >= retail) return null;
    return Math.round((retail - amount) * 100) / 100;
  }
  const price = Number(directPrice || 0);
  return price > 0 ? price : null;
}
