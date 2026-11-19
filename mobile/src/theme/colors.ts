import { Platform } from 'react-native';

/** Palette Stokeya — contrastes vérifiés (texte ≥ 4.5:1 sur fond clair). */
export const colors = {
  primary: '#0D9488',
  primaryDark: '#0F766E',
  primarySoft: '#E6F6F4',
  secondary: '#0B1F3A',
  secondarySoft: '#E8EDF4',
  accent: '#F59E0B',
  accentSoft: '#FEF3C7',
  coral: '#F97316',
  background: '#F4F7F8',
  surface: '#FFFFFF',
  surfaceAlt: '#F8FAFC',
  text: '#0B1F3A',
  textMuted: '#556274',
  textSubtle: '#8391A3',
  success: '#0F766E',
  successSoft: '#E6F6F4',
  warning: '#B45309',
  warningSoft: '#FFF7E6',
  error: '#C62828',
  errorSoft: '#FDECEC',
  info: '#1D4ED8',
  infoSoft: '#EAF1FF',
  border: '#E2E8F0',
  borderStrong: '#CBD5E1',
  overlay: 'rgba(11,31,58,0.55)',
};

export const spacing = {
  xxs: 2,
  xs: 4,
  sm: 8,
  md: 16,
  lg: 24,
  xl: 32,
  xxl: 48,
};

export const radius = {
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  pill: 999,
};

/** Taille minimale d'une zone tactile (recommandations Apple 44 pt / Android 48 dp). */
export const TOUCH = 48;

/** Largeur maximale du contenu sur tablette, ordinateur et Windows. */
export const CONTENT_MAX_WIDTH = 920;

export const type = {
  display: { fontSize: 28, lineHeight: 34, fontWeight: '800' as const, letterSpacing: -0.5 },
  title: { fontSize: 20, lineHeight: 26, fontWeight: '800' as const, letterSpacing: -0.2 },
  heading: { fontSize: 17, lineHeight: 22, fontWeight: '700' as const },
  body: { fontSize: 15, lineHeight: 21, fontWeight: '400' as const },
  bodyStrong: { fontSize: 15, lineHeight: 21, fontWeight: '600' as const },
  small: { fontSize: 13, lineHeight: 18, fontWeight: '400' as const },
  caption: { fontSize: 12, lineHeight: 16, fontWeight: '600' as const },
  overline: { fontSize: 11, lineHeight: 14, fontWeight: '800' as const, letterSpacing: 0.8 },
};

/** Ombres homogènes iOS / Android / web. */
export function shadow(level: 1 | 2 | 3 = 1) {
  const presets = {
    1: { opacity: 0.06, radius: 6, y: 2, elevation: 1 },
    2: { opacity: 0.1, radius: 14, y: 6, elevation: 4 },
    3: { opacity: 0.16, radius: 24, y: 12, elevation: 10 },
  }[level];
  return Platform.select({
    web: { boxShadow: `0 ${presets.y}px ${presets.radius}px rgba(11,31,58,${presets.opacity})` },
    default: {
      shadowColor: '#0B1F3A',
      shadowOpacity: presets.opacity,
      shadowRadius: presets.radius,
      shadowOffset: { width: 0, height: presets.y },
      elevation: presets.elevation,
    },
  }) as object;
}
