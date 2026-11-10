import { Box } from '@mui/material';

const IMAGES: Record<string, string> = {
  wave: '/payments/wave.webp',
  orange: '/payments/orange-money.webp',
};

const MARKS: Record<string, { bg: string; fg: string; text: string }> = {
  mtn: { bg: '#FFCC00', fg: '#1A1A1A', text: 'MTN' },
  moov: { bg: '#0055A5', fg: '#FFFFFF', text: 'moov' },
  freemoney: { bg: '#E4002B', fg: '#FFFFFF', text: 'Free' },
  free: { bg: '#E4002B', fg: '#FFFFFF', text: 'Free' },
  wizall: { bg: '#7AC143', fg: '#FFFFFF', text: 'Wiz' },
  celtiis: { bg: '#6C2BD9', fg: '#FFFFFF', text: 'Cel' },
  togocel: { bg: '#0B6E4F', fg: '#FFFFFF', text: 'Tog' },
  airtel: { bg: '#ED1C24', fg: '#FFFFFF', text: 'airtel' },
  mpesa: { bg: '#4CAF00', fg: '#FFFFFF', text: 'M-P' },
  vodafone: { bg: '#E60000', fg: '#FFFFFF', text: 'Voda' },
  tigo: { bg: '#0033A0', fg: '#FFFFFF', text: 'Tigo' },
  halopesa: { bg: '#F15A22', fg: '#FFFFFF', text: 'Halo' },
  mobi: { bg: '#00A3E0', fg: '#FFFFFF', text: 'Mobi' },
  zamtel: { bg: '#007A33', fg: '#FFFFFF', text: 'Zam' },
  tnm: { bg: '#F47920', fg: '#FFFFFF', text: 'TNM' },
  vodacom: { bg: '#E60000', fg: '#FFFFFF', text: 'Voda' },
  card: { bg: '#1A1F71', fg: '#FFFFFF', text: 'VISA' },
  crypto: { bg: '#F7931A', fg: '#FFFFFF', text: '₿' },
};

function family(code: string): string {
  if (code === 'card' || code === 'crypto') return code;
  return code.split('_')[0] || code;
}

type Props = {
  code: string;
  label: string;
  size?: number;
};

export default function PaymentMethodIcon({ code, label, size = 40 }: Props) {
  const key = family(code);
  const src = IMAGES[key];
  if (src) {
    return (
      <Box
        component="img"
        src={src}
        alt={label}
        sx={{
          width: size,
          height: size,
          objectFit: 'contain',
          borderRadius: key === 'wave' ? '50%' : 1.25,
          bgcolor: '#fff',
          flexShrink: 0,
          boxShadow: '0 1px 3px rgba(11,31,58,0.12)',
        }}
      />
    );
  }

  const mark = MARKS[key] || { bg: '#0F766E', fg: '#FFFFFF', text: label.slice(0, 3) };
  return (
    <Box
      aria-label={label}
      sx={{
        width: size,
        height: size,
        borderRadius: key === 'card' ? 1.25 : '50%',
        bgcolor: mark.bg,
        color: mark.fg,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        fontWeight: 800,
        fontSize: mark.text.length > 4 ? 9 : 11,
        letterSpacing: '-0.03em',
        flexShrink: 0,
        boxShadow: '0 1px 3px rgba(11,31,58,0.12)',
      }}
    >
      {mark.text}
    </Box>
  );
}
