import { alpha, darken, getContrastRatio } from '@mui/material/styles';

/** Palette boutique — base neutre, la couleur du vendeur sert d'accent. */
export const SHOP = {
  primary: '#0E8A9A',
  primaryDark: '#0C6B7A',
  primaryDeep: '#0A5563',
  cyan: '#0891B2',
  sky: '#0284C7',
  mint: '#5EEAD4',
  ice: '#EEF4F6',
  mist: '#F7FAFB',
  /** Fond page — gris très clair, laisse respirer les photos produits */
  page: '#F5F7F9',
  pageDeep: '#EBEFF2',
  navy: '#0B2A3A',
  ink: '#0F1B24',
  muted: '#5B6B76',
  line: '#E3E8EC',
};

export const SHOP_EASE = 'cubic-bezier(0.22, 1, 0.36, 1)';

/**
 * Assombrit progressivement une couleur jusqu'à ce qu'un texte blanc y soit lisible.
 * Le vendeur peut choisir n'importe quelle couleur (même jaune clair) sans casser la boutique.
 */
function readableUnderWhiteText(color: string, minRatio: number, fallback: string) {
  try {
    let c = color;
    for (let i = 0; i < 12 && getContrastRatio(c, '#fff') < minRatio; i++) c = darken(c, 0.12);
    return c;
  } catch {
    return fallback;
  }
}

/** Couleur principale du vendeur : boutons, prix, badges, onglets (texte blanc lisible). */
export function shopPrimary(custom?: string | null) {
  return readableUnderWhiteText(custom || SHOP.primary, 3, SHOP.primary);
}

/** Couleur secondaire du vendeur : surfaces sombres (bandeau, panier, voile photo…). */
export function shopSecondary(custom?: string | null) {
  return readableUnderWhiteText(custom || SHOP.navy, 4.5, SHOP.navy);
}

/**
 * Couleur secondaire exposée en variable CSS sur <html> par ShopShell,
 * pour l'atteindre aussi dans les fenêtres (panier, fiche produit) rendues hors de la page.
 */
export const BRAND = 'var(--shop-brand, #0F1B24)';

/** BRAND avec transparence (équivalent d'alpha() pour une variable CSS). */
export function brandAlpha(opacity: number) {
  return `color-mix(in srgb, ${BRAND} ${Math.round(opacity * 100)}%, transparent)`;
}

export function shopHeroGradient(primary: string, secondary: string) {
  return `linear-gradient(120deg, ${primary} 0%, ${secondary} 100%)`;
}

/** Fond global de la boutique */
export function shopPageBackground() {
  return { backgroundColor: SHOP.page };
}

/** Zone image produit sans photo */
export function shopPlaceholderBg(primary: string) {
  return `linear-gradient(145deg, ${safeAlpha(primary, 0.08)} 0%, ${safeAlpha(primary, 0.16)} 100%)`;
}

/** alpha() tolérant : une couleur vendeur invalide ne doit jamais casser la page. */
export function safeAlpha(color: string, value: number) {
  try {
    return alpha(color, value);
  } catch {
    return alpha(SHOP.primary, value);
  }
}

/** Teintes douces pour les produits sans photo (stables par nom). */
const TINTS: Array<[string, string, string]> = [
  ['#FDF2E9', '#F8D9BF', '#9A4A12'],
  ['#EAF6F1', '#C7E9DA', '#1F6B4F'],
  ['#EEF2FD', '#D2DCFA', '#2C46A0'],
  ['#FBEFF3', '#F4CFDC', '#9B2C55'],
  ['#F3F0FB', '#DCD3F5', '#5537A8'],
  ['#EDF7FA', '#C9E7F0', '#13667F'],
  ['#FBF6E6', '#F1E2AE', '#7A5D0B'],
  ['#F1F5F0', '#D5E3D0', '#3D6131'],
];

export function productTint(seed: string) {
  let h = 0;
  for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) >>> 0;
  const [bg, accent, ink] = TINTS[h % TINTS.length];
  return { bg, accent, ink };
}

export function initials(name: string) {
  const words = name.trim().split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w));
  if (!words.length) return '•';
  return (words.length === 1 ? words[0].slice(0, 2) : words[0][0] + words[1][0]).toUpperCase();
}
