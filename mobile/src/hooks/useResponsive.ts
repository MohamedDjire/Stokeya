import { useWindowDimensions } from 'react-native';
import { CONTENT_MAX_WIDTH } from '../theme/colors';

/** Points de rupture : téléphone < 600 ≤ tablette < 1024 ≤ ordinateur (web / Windows). */
export function useResponsive() {
  const { width, height, fontScale } = useWindowDimensions();
  const isTablet = width >= 600;
  const isDesktop = width >= 1024;
  const contentWidth = Math.min(width, CONTENT_MAX_WIDTH);
  /** Nombre de colonnes conseillé pour une grille de cartes. */
  const columns = isDesktop ? 4 : isTablet ? 3 : 2;
  return { width, height, fontScale, isTablet, isDesktop, contentWidth, columns };
}
