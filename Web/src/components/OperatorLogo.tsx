import { Box, type BoxProps } from '@mui/material';
import CreditCardIcon from '@mui/icons-material/CreditCard';
import PhoneAndroidIcon from '@mui/icons-material/PhoneAndroid';
import { operatorFor, type OperatorCode } from '../payments/operators';

/** Logos officiels fournis ; les autres opérateurs ont un emblème aux couleurs de la marque. */
const OFFICIAL: Partial<Record<OperatorCode, string>> = {
  wave: '/payments/wave.webp',
  orange_money: '/payments/orange-money.webp',
};

/** Logo d'un opérateur de paiement (Wave, Orange Money, MTN, Moov…). Accepte aussi un code SasPay. */
export default function OperatorLogo({ code, size = 36, sx }: { code: OperatorCode | string; size?: number; sx?: BoxProps['sx'] }) {
  const op = operatorFor(code);
  const frame = {
    width: size, height: size, borderRadius: `${size * 0.26}px`, flexShrink: 0, overflow: 'hidden',
    display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
    boxShadow: '0 1px 3px rgba(11,31,58,0.12)', border: '1px solid rgba(11,31,58,0.08)',
  } as const;

  if (!op) {
    return (
      <Box sx={{ ...frame, bgcolor: '#E6F6F4', color: '#0F766E', ...sx }}>
        <PhoneAndroidIcon sx={{ fontSize: size * 0.55 }} />
      </Box>
    );
  }
  const src = OFFICIAL[op.code];
  if (src) {
    return (
      <Box sx={{ ...frame, bgcolor: '#fff', ...sx }}>
        <Box component="img" src={src} alt={op.label} sx={{ width: op.code === 'wave' ? '100%' : '86%', height: op.code === 'wave' ? '100%' : '86%', objectFit: 'contain' }} />
      </Box>
    );
  }
  if (op.code === 'card') {
    return (
      <Box sx={{ ...frame, bgcolor: op.bg, color: '#fff', ...sx }} role="img" aria-label={op.label}>
        <CreditCardIcon sx={{ fontSize: size * 0.56 }} />
      </Box>
    );
  }
  const len = op.mark.length;
  const fontSize = len <= 1 ? 30 : len <= 2 ? 24 : len <= 3 ? 19 : len <= 4 ? 16 : len <= 6 ? 12.5 : 10.5;
  return (
    <Box component="svg" viewBox="0 0 48 48" role="img" aria-label={op.label} sx={{ ...frame, ...sx }}>
      <rect width="48" height="48" rx="12.5" fill={op.bg} />
      <path d="M0 12.5A12.5 12.5 0 0 1 12.5 0h23A12.5 12.5 0 0 1 48 12.5V20C34 26 14 26 0 20Z" fill="#fff" opacity={0.12} />
      {op.code === 'mtn_money' ? <rect x="5" y="13" width="38" height="22" rx="11" fill="none" stroke={op.fg} strokeWidth={2.2} /> : null}
      <text
        x="24"
        y={24 + fontSize * 0.36}
        fill={op.fg}
        fontSize={fontSize}
        fontWeight={800}
        textAnchor="middle"
        fontFamily="Arial, Helvetica, sans-serif"
        letterSpacing={len > 3 ? -0.4 : 0}
      >
        {op.mark}
      </text>
    </Box>
  );
}
