import { Box, Container, Link, Stack, Typography, alpha } from '@mui/material';
import EmailOutlinedIcon from '@mui/icons-material/EmailOutlined';
import PhoneOutlinedIcon from '@mui/icons-material/PhoneOutlined';
import PlaceOutlinedIcon from '@mui/icons-material/PlaceOutlined';
import { StokeyaMark } from '../brand/StokeyaLogo';
import { useLocale } from '../locale/useLocale';

const CONTACT = {
  name: 'DAMA.Studio',
  shortName: 'DAMA.Studio',
  role: 'Conception & développement d’applications',
  email: 'damastudio25@gmail.com',
  supportEmail: 'stokeyatechnologies@gmail.com',
  phone: '07 14 15 73 23',
  phoneHref: 'tel:+2250714157323',
  location: 'Abidjan, Bingerville',
};

/** Palette proche de l’en-tête boutique / marque STOKEYA */
const FOOTER = {
  ink: '#0A1F2E',
  deep: '#0A5563',
  teal: '#0E8A9A',
  cyan: '#0891B2',
  mint: '#5EEAD4',
};

interface Props {
  /** Variante compacte pour l’app connectée */
  compact?: boolean;
  /** Alias conservé — le footer est toujours coloré */
  dark?: boolean;
}

export default function SiteFooter({ compact = false }: Props) {
  const { tr, version } = useLocale();
  void version;

  return (
    <Box
      component="footer"
      sx={{
        mt: compact ? 3 : 0,
        mx: compact ? { xs: -2, md: -3 } : 0,
        mb: compact ? { xs: -2, md: -3 } : 0,
        pt: compact ? 3 : 3.5,
        pb: compact ? 2.5 : 3,
        color: '#fff',
        background: `
          radial-gradient(ellipse 80% 60% at 0% 0%, ${alpha(FOOTER.cyan, 0.45)} 0%, transparent 55%),
          radial-gradient(ellipse 70% 50% at 100% 100%, ${alpha(FOOTER.teal, 0.35)} 0%, transparent 50%),
          linear-gradient(135deg, ${FOOTER.ink} 0%, ${FOOTER.deep} 48%, ${FOOTER.teal} 100%)
        `,
        borderTop: `3px solid ${FOOTER.cyan}`,
        boxShadow: `0 -8px 28px ${alpha(FOOTER.ink, 0.18)}`,
      }}
    >
      <Container maxWidth="lg" sx={{ px: compact ? { xs: 2, md: 3 } : undefined }}>
        <Stack spacing={compact ? 2 : 2.5}>
          <Stack
            direction={{ xs: 'column', md: 'row' }}
            spacing={2.5}
            justifyContent="space-between"
            alignItems={{ xs: 'center', md: 'flex-start' }}
            textAlign={{ xs: 'center', md: 'left' }}
          >
            <Stack spacing={1} alignItems={{ xs: 'center', md: 'flex-start' }} sx={{ maxWidth: 420 }}>
              <StokeyaMark size={compact ? 36 : 44} light />
              <Typography variant="body2" sx={{ color: alpha('#fff', 0.82), lineHeight: 1.55 }}>
                {tr('STOKEYA — gestion de stock, caisse et boutique en ligne pour les commerces en Afrique de l’Ouest.')}
              </Typography>
            </Stack>

            <Box
              sx={{
                px: 2,
                py: 1.75,
                borderRadius: 2,
                bgcolor: alpha('#fff', 0.1),
                border: `1px solid ${alpha('#fff', 0.22)}`,
                backdropFilter: 'blur(8px)',
                maxWidth: 420,
                width: { xs: '100%', md: 'auto' },
              }}
            >
              <Typography
                variant="caption"
                sx={{
                  display: 'block',
                  mb: 0.75,
                  letterSpacing: '0.06em',
                  textTransform: 'uppercase',
                  fontWeight: 700,
                  color: alpha('#fff', 0.7),
                  fontSize: '0.65rem',
                }}
              >
                {tr('Conçu & développé par')}
              </Typography>
              <Typography variant="subtitle2" fontWeight={800} sx={{ color: '#fff' }}>
                {CONTACT.shortName}
              </Typography>
              <Typography variant="caption" sx={{ color: alpha('#fff', 0.75), display: 'block', mb: 1.25 }}>
                {tr(CONTACT.role)}
              </Typography>
              <Stack spacing={0.65} alignItems={{ xs: 'center', md: 'flex-start' }}>
                <Stack direction="row" spacing={0.75} alignItems="center">
                  <EmailOutlinedIcon sx={{ fontSize: 15, color: FOOTER.mint }} />
                  <Link href={`mailto:${CONTACT.email}`} underline="hover" sx={{ color: '#fff', fontSize: '0.8rem' }}>
                    {CONTACT.email}
                  </Link>
                </Stack>
                <Stack direction="row" spacing={0.75} alignItems="center">
                  <PhoneOutlinedIcon sx={{ fontSize: 15, color: FOOTER.mint }} />
                  <Link href={CONTACT.phoneHref} underline="hover" sx={{ color: '#fff', fontSize: '0.8rem' }}>
                    {CONTACT.phone}
                  </Link>
                </Stack>
                <Stack direction="row" spacing={0.75} alignItems="center">
                  <PlaceOutlinedIcon sx={{ fontSize: 15, color: FOOTER.mint }} />
                  <Typography variant="body2" sx={{ color: alpha('#fff', 0.8), fontSize: '0.8rem' }}>
                    {CONTACT.location}
                  </Typography>
                </Stack>
              </Stack>
            </Box>
          </Stack>

          <Stack
            direction={{ xs: 'column', sm: 'row' }}
            spacing={1}
            justifyContent="space-between"
            alignItems="center"
            sx={{ borderTop: `1px solid ${alpha('#fff', 0.18)}`, pt: 1.75 }}
          >
            <Typography variant="caption" sx={{ color: alpha('#fff', 0.65) }}>
              © {new Date().getFullYear()} STOKEYA · {CONTACT.name}
            </Typography>
            <Link
              href={`mailto:${CONTACT.supportEmail}`}
              underline="hover"
              sx={{ color: FOOTER.mint, fontSize: '0.75rem', fontWeight: 700 }}
            >
              {CONTACT.supportEmail}
            </Link>
          </Stack>
        </Stack>
      </Container>
    </Box>
  );
}
