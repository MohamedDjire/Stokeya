import type { WholesaleTierApi } from '../api/auth';
import { MAX_WHOLESALE_TIERS, previewWholesalePrice, type WholesaleDiscountType } from './pricing';

/** Logique des paliers de gros, identique au formulaire web. */

export type TierDraft = { key: string; min_qty: string; value: string };
export type TierCheck = { price: number | null; error: string | null };

/** Quantités proposées par défaut quand on ajoute un palier. */
const TIER_QTY_STEPS = [2, 3, 5, 10, 20, 50, 100];

let seq = 0;
export const newTierKey = () => `tier-${(seq += 1)}`;

export function suggestNextQty(tiers: TierDraft[]) {
  const last = Math.max(0, ...tiers.map((t) => Number(t.min_qty) || 0));
  const step = TIER_QTY_STEPS.find((q) => q > last);
  return String(step ?? last * 2);
}

export function addTier(tiers: TierDraft[]): TierDraft[] {
  if (tiers.length >= MAX_WHOLESALE_TIERS) return tiers;
  return [...tiers, { key: newTierKey(), min_qty: suggestNextQty(tiers), value: '' }];
}

export function tiersFromApi(raw: WholesaleTierApi[] | undefined | null): { type: WholesaleDiscountType; tiers: TierDraft[] } {
  const list = raw || [];
  if (!list.length) return { type: 'percent', tiers: [] };
  const sameType = list.every((t) => t.type === list[0].type);
  const type: WholesaleDiscountType = sameType ? list[0].type : 'price';
  return {
    type,
    tiers: list.map((t) => ({
      key: newTierKey(),
      min_qty: String(Number(t.min_qty)),
      value: String(Number(sameType ? t.value : (t.unit_price ?? t.value))),
    })),
  };
}

export function tiersToApi(tiers: TierDraft[], type: WholesaleDiscountType) {
  return tiers
    .filter((t) => t.min_qty && t.value)
    .map((t) => ({ min_qty: t.min_qty, type, value: t.value }));
}

/** Prix obtenu et erreur éventuelle pour chaque palier (dans l'ordre affiché). */
export function checkTiers(tiers: TierDraft[], type: WholesaleDiscountType, salePrice: string): TierCheck[] {
  const retail = Number(salePrice || 0);
  const rows = tiers.map((t) => ({
    qty: Number(t.min_qty || 0),
    price: t.value ? previewWholesalePrice(salePrice, type, t.value, t.value) : null,
    empty: !t.min_qty && !t.value,
  }));
  return rows.map((row, index) => {
    if (row.empty) return { price: null, error: null };
    if (!row.qty || row.qty < 2) return { price: row.price, error: 'Minimum 2 pièces' };
    if (rows.some((r, i) => i !== index && r.qty === row.qty)) return { price: row.price, error: 'Quantité déjà utilisée' };
    if (!row.price) return { price: null, error: 'Indiquez la réduction' };
    if (retail > 0 && row.price >= retail) return { price: row.price, error: 'Doit être sous le prix de vente' };
    const lower = rows
      .filter((r) => r.qty > 0 && r.qty < row.qty && r.price)
      .sort((a, b) => b.qty - a.qty)[0];
    if (lower?.price && row.price >= lower.price) {
      return { price: row.price, error: `Doit être moins cher que dès ${lower.qty}` };
    }
    return { price: row.price, error: null };
  });
}

/** Convertit les valeurs saisies quand on change de mode (le prix final ne bouge pas). */
export function convertTiers(
  tiers: TierDraft[], checks: TierCheck[], next: WholesaleDiscountType, salePrice: string,
): TierDraft[] {
  const retail = Number(salePrice || 0);
  const round = (n: number) => String(Math.round(n * 100) / 100);
  return tiers.map((t, i) => {
    const price = checks[i]?.price;
    if (!price || !retail) return { ...t, value: '' };
    if (next === 'price') return { ...t, value: round(price) };
    if (next === 'amount') return { ...t, value: round(retail - price) };
    return { ...t, value: round((1 - price / retail) * 100) };
  });
}
