import { Box, type BoxProps } from '@mui/material';

/**
 * Emblème de l'assistant Stokeya : bulle de dialogue contenant le colis Stokeya + étincelle.
 * Remplace l'icône « robot » générique (même dessin que l'app mobile).
 */
const BUBBLE = 'M7 4h8a4 4 0 0 1 4 4v4a4 4 0 0 1-4 4h-4.6l-4.1 3.4c-.4.3-.9 0-.9-.4V15.7A4 4 0 0 1 3 12V8a4 4 0 0 1 4-4Z';
const CUBE_TOP = 'M11 6.6 14 8.3 11 10 8 8.3Z';
const CUBE_LEFT = 'M8 8.3 11 10v3.4L8 11.7Z';
const CUBE_RIGHT = 'M11 10 14 8.3v3.4L11 13.4Z';
const SPARK = 'M20 .8c.3 1.7 1.1 2.5 2.8 2.8-1.7.3-2.5 1.1-2.8 2.8-.3-1.7-1.1-2.5-2.8-2.8 1.7-.3 2.5-1.1 2.8-2.8Z';

/** Version trait : prend la couleur courante (currentColor) — pour boutons et en-têtes. */
export function AssistantGlyph({ size = 24, spark = '#F59E0B', sx }: { size?: number; spark?: string; sx?: BoxProps['sx'] }) {
  return (
    <Box component="svg" viewBox="0 0 24 24" width={size} height={size} aria-hidden sx={{ display: 'block', flexShrink: 0, ...sx }}>
      <path d={BUBBLE} fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinejoin="round" />
      <path d={CUBE_TOP} fill="currentColor" opacity={0.35} />
      <path d={CUBE_LEFT} fill="currentColor" opacity={0.75} />
      <path d={CUBE_RIGHT} fill="currentColor" />
      <path d={SPARK} fill={spark} />
    </Box>
  );
}

/** Version pastille dégradée : bouton flottant, avatar des messages, en-tête du panneau. */
export function AssistantBadge({ size = 40, round = false, sx }: { size?: number; round?: boolean; sx?: BoxProps['sx'] }) {
  return (
    <Box component="svg" viewBox="0 0 48 48" width={size} height={size} aria-hidden sx={{ display: 'block', flexShrink: 0, ...sx }}>
      <defs>
        <linearGradient id="stk-asst-bg" x1="0" y1="0" x2="48" y2="48" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#14B8A6" />
          <stop offset="0.55" stopColor="#0D9488" />
          <stop offset="1" stopColor="#1D4ED8" />
        </linearGradient>
      </defs>
      <rect width="48" height="48" rx={round ? 24 : 14} fill="url(#stk-asst-bg)" />
      <path d="M0 14A14 14 0 0 1 14 0h20a14 14 0 0 1 14 14v6C34 27 14 27 0 20Z" fill="#fff" opacity={0.1} />
      <g transform="translate(9.5 10) scale(1.2)">
        <path d={BUBBLE} fill="#fff" />
        <path d={CUBE_TOP} fill="#99F6E4" />
        <path d={CUBE_LEFT} fill="#0F766E" />
        <path d={CUBE_RIGHT} fill="#1D4ED8" />
        <path d={SPARK} fill="#FBBF24" />
      </g>
    </Box>
  );
}
