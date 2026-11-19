/** Formats d'affichage partagés (montants en francs CFA, nombres, dates). */

const nf = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 2 });

export function formatNumber(value: number | string | null | undefined): string {
  const n = Number(value || 0);
  return Number.isFinite(n) ? nf.format(n).replace(/ | /g, ' ') : '0';
}

/** 12 500 F — format court pour les listes et boutons. */
export function formatMoney(value: number | string | null | undefined): string {
  return `${formatNumber(Math.round(Number(value || 0)))} F`;
}

/** 12 500 F CFA — format long pour les totaux. */
export function formatMoneyLong(value: number | string | null | undefined): string {
  return `${formatNumber(Math.round(Number(value || 0)))} F CFA`;
}

/** 12,5k F — format compact pour les cartes de statistiques. */
export function formatMoneyCompact(value: number | string | null | undefined): string {
  const n = Number(value || 0);
  const abs = Math.abs(n);
  if (abs >= 1_000_000) return `${(n / 1_000_000).toFixed(abs >= 10_000_000 ? 0 : 1).replace('.', ',')} M F`;
  if (abs >= 10_000) return `${Math.round(n / 1000)} k F`;
  return formatMoney(n);
}

export function formatDate(value: string | Date | null | undefined, withTime = false): string {
  if (!value) return '—';
  const d = typeof value === 'string' ? new Date(value) : value;
  if (Number.isNaN(d.getTime())) return '—';
  const date = d.toLocaleDateString('fr-FR', { day: '2-digit', month: 'short', year: 'numeric' });
  if (!withTime) return date;
  return `${date} · ${d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}`;
}

/** « il y a 5 min », « hier »… pour les listes d'activité. */
export function formatRelative(value: string | Date | null | undefined): string {
  if (!value) return '—';
  const d = typeof value === 'string' ? new Date(value) : value;
  const diff = (Date.now() - d.getTime()) / 1000;
  if (Number.isNaN(diff)) return '—';
  if (diff < 60) return 'à l’instant';
  if (diff < 3600) return `il y a ${Math.floor(diff / 60)} min`;
  if (diff < 86400) return `il y a ${Math.floor(diff / 3600)} h`;
  if (diff < 172800) return 'hier';
  return formatDate(d);
}

export function plural(count: number, singular: string, pluralForm?: string): string {
  return `${formatNumber(count)} ${Math.abs(count) > 1 ? (pluralForm || `${singular}s`) : singular}`;
}

export function initials(name: string | null | undefined): string {
  const parts = String(name || '').trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return '?';
  return (parts[0][0] + (parts[1]?.[0] || '')).toUpperCase();
}
