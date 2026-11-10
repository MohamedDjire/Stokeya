export {
  formatCurrency,
  formatDate,
  formatDateTime,
  convertAmount,
  formatNumber,
  localizeDigits,
} from '../locale/runtime';

import { formatNumber } from '../locale/runtime';

/** Quantité lisible : 2 au lieu de 2.000, 1,5 si besoin. */
export function formatQty(value: string | number | null | undefined): string {
  const n = Number(value);
  if (!Number.isFinite(n)) return '0';
  return formatNumber(n, { maximumFractionDigits: 3, minimumFractionDigits: 0 });
}

export function compact(n: number): string {
  if (Math.abs(n) >= 1_000_000) {
    return `${formatNumber(n / 1_000_000, { maximumFractionDigits: 1 })}M`;
  }
  if (Math.abs(n) >= 1_000) {
    return `${formatNumber(Math.round(n / 1000), { maximumFractionDigits: 0 })}k`;
  }
  return formatNumber(Math.round(n), { maximumFractionDigits: 0 });
}
