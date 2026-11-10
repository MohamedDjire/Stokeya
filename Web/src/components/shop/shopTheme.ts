import { alpha } from '@mui/material/styles';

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

export function shopPrimary(custom?: string | null) {
  return custom || SHOP.primary;
}

export function shopSecondary(custom?: string | null) {
  return custom || SHOP.navy;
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
