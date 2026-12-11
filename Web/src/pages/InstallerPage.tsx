import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Link as RouterLink } from 'react-router-dom';
import { Alert, Box, Button, Divider, Link, Stack, Typography } from '@mui/material';
import { QRCodeSVG } from 'qrcode.react';
import InstallMobileIcon from '@mui/icons-material/InstallMobile';
import AndroidIcon from '@mui/icons-material/Android';
import IosShareIcon from '@mui/icons-material/IosShare';
import AddBoxOutlinedIcon from '@mui/icons-material/AddBoxOutlined';
import MoreVertIcon from '@mui/icons-material/MoreVert';
import CheckCircleIcon from '@mui/icons-material/CheckCircle';
import ContentCopyIcon from '@mui/icons-material/ContentCopy';
import OpenInBrowserIcon from '@mui/icons-material/OpenInBrowser';
import { StokeyaMark } from '../brand/StokeyaLogo';
import {
  canPromptInstall,
  detectInAppBrowser,
  detectPlatform,
  isRunningStandalone,
  onInstallStateChange,
  promptInstall,
  wasJustInstalled,
} from '../pwa/installPrompt';

const INSTALL_URL = 'https://stokeya.com/installer';
/** Version de l'app Android en ligne : le paramètre ?v= évite qu'un téléphone reprenne un ancien APK en cache. */
const APK_VERSION = 6;
const APK_URL = `/stokeya.apk?v=${APK_VERSION}`;
const APK_SIZE = '111 Mo';
const BRAND = '#0D9488';
const NAVY = '#0B1F3A';

const primaryButtonSx = {
  py: 1.5,
  borderRadius: 999,
  fontFamily: '"Outfit", sans-serif',
  fontWeight: 700,
  fontSize: '1.05rem',
  textTransform: 'none',
  background: `linear-gradient(135deg, ${BRAND} 0%, #0F766E 55%, ${NAVY} 130%)`,
  '&:hover': { background: `linear-gradient(135deg, #0F766E 0%, ${BRAND} 60%, ${NAVY} 140%)` },
} as const;

const secondaryButtonSx = {
  py: 1.25,
  borderRadius: 999,
  fontWeight: 700,
  textTransform: 'none',
  borderColor: '#CBD5E1',
  color: NAVY,
} as const;

function Step({ n, children }: { n: number; children: ReactNode }) {
  return (
    <Stack direction="row" spacing={1.5} alignItems="flex-start">
      <Box
        sx={{
          flexShrink: 0,
          width: 30,
          height: 30,
          borderRadius: '50%',
          bgcolor: BRAND,
          color: '#fff',
          fontWeight: 800,
          display: 'grid',
          placeItems: 'center',
          fontSize: 15,
        }}
      >
        {n}
      </Box>
      <Typography sx={{ pt: 0.5, fontSize: 16, color: '#1E293B', lineHeight: 1.5 }}>{children}</Typography>
    </Stack>
  );
}

function Key({ icon, children }: { icon?: ReactNode; children: ReactNode }) {
  return (
    <Box
      component="span"
      sx={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: 0.4,
        px: 0.8,
        py: 0.1,
        mx: 0.25,
        borderRadius: 1,
        bgcolor: '#F1F5F9',
        border: '1px solid #E2E8F0',
        fontWeight: 700,
        whiteSpace: 'nowrap',
        verticalAlign: 'middle',
        '& svg': { fontSize: 18 },
      }}
    >
      {icon}
      {children}
    </Box>
  );
}

function ApkButton() {
  return (
    <Button
      component="a"
      href={APK_URL}
      download="Stokeya.apk"
      variant="outlined"
      size="large"
      startIcon={<AndroidIcon />}
      sx={secondaryButtonSx}
    >
      Télécharger l'APK Android · v{APK_VERSION} ({APK_SIZE})
    </Button>
  );
}

export default function InstallerPage() {
  const platform = useMemo(() => detectPlatform(), []);
  const inApp = useMemo(() => detectInAppBrowser(), []);
  const [standalone] = useState(isRunningStandalone);
  const [, force] = useState(0);
  const [installedNow, setInstalledNow] = useState(wasJustInstalled);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    document.title = 'Installer Stokeya';
    return onInstallStateChange(() => {
      setInstalledNow(wasJustInstalled());
      force((x) => x + 1);
    });
  }, []);

  const canInstall = canPromptInstall();

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(INSTALL_URL);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2500);
    } catch {
      /* presse-papiers indisponible : le lien reste affiché */
    }
  };

  const install = async () => {
    const accepted = await promptInstall();
    if (accepted) setInstalledNow(true);
  };

  let body: ReactNode;

  if (standalone || installedNow) {
    body = (
      <Stack spacing={2.5} alignItems="center" textAlign="center">
        <CheckCircleIcon sx={{ fontSize: 64, color: BRAND }} />
        <Typography variant="h5" sx={{ fontWeight: 800, color: NAVY }}>
          Stokeya est installée
        </Typography>
        <Typography sx={{ color: '#475569' }}>
          Retrouvez l'icône Stokeya sur votre écran d'accueil ou dans vos applications.
        </Typography>
        <Button component={RouterLink} to="/login" variant="contained" size="large" sx={primaryButtonSx} fullWidth>
          Ouvrir Stokeya
        </Button>
      </Stack>
    );
  } else if (inApp) {
    body = (
      <Stack spacing={2.5}>
        <Alert severity="warning" sx={{ fontSize: 15, fontWeight: 600 }}>
          Vous êtes dans le navigateur de {inApp}. L'installation n'y fonctionne pas : ouvrez cette page dans{' '}
          {platform === 'ios' ? 'Safari' : 'Chrome'}.
        </Alert>
        {platform === 'android' ? (
          <>
            <Button
              component="a"
              href="intent://stokeya.com/installer#Intent;scheme=https;package=com.android.chrome;end"
              variant="contained"
              size="large"
              startIcon={<OpenInBrowserIcon />}
              sx={primaryButtonSx}
            >
              Ouvrir dans Chrome
            </Button>
            <Typography sx={{ fontSize: 14, color: '#64748B', textAlign: 'center' }}>
              Si rien ne se passe : touchez <Key icon={<MoreVertIcon />}>⋮</Key> en haut à droite, puis{' '}
              <b>« Ouvrir dans Chrome »</b>.
            </Typography>
          </>
        ) : (
          <Stack spacing={1.5}>
            <Step n={1}>
              Touchez <Key>•••</Key> ou <Key icon={<IosShareIcon />}>Partager</Key> dans {inApp}.
            </Step>
            <Step n={2}>
              Choisissez <b>« Ouvrir dans Safari »</b> (ou « Ouvrir dans le navigateur »).
            </Step>
          </Stack>
        )}
        <Button
          onClick={copyLink}
          variant="outlined"
          size="large"
          startIcon={<ContentCopyIcon />}
          sx={secondaryButtonSx}
        >
          {copied ? 'Lien copié ✓' : 'Copier le lien'}
        </Button>
        {platform === 'android' && <ApkButton />}
      </Stack>
    );
  } else if (platform === 'ios') {
    body = (
      <Stack spacing={2.5}>
        <Typography sx={{ color: '#475569', fontSize: 16 }}>
          Sur iPhone et iPad, Stokeya s'installe depuis <b>Safari</b> en 2 gestes :
        </Typography>
        <Stack spacing={2}>
          <Step n={1}>
            Touchez <Key icon={<IosShareIcon />}>Partager</Key> en bas de l'écran Safari.
          </Step>
          <Step n={2}>
            Faites défiler puis choisissez <Key icon={<AddBoxOutlinedIcon />}>Sur l'écran d'accueil</Key>.
          </Step>
          <Step n={3}>
            Touchez <b>Ajouter</b> en haut à droite. L'icône Stokeya apparaît sur votre écran d'accueil.
          </Step>
        </Stack>
        <Alert severity="info" sx={{ fontSize: 14 }}>
          Vous n'êtes pas sur Safari (Chrome, Firefox…) ? Ouvrez <b>stokeya.com/installer</b> dans Safari.
        </Alert>
      </Stack>
    );
  } else if (platform === 'android') {
    body = (
      <Stack spacing={2.5}>
        {canInstall ? (
          <>
            <Button
              onClick={install}
              variant="contained"
              size="large"
              startIcon={<InstallMobileIcon />}
              sx={primaryButtonSx}
            >
              Installer Stokeya
            </Button>
            <Typography sx={{ fontSize: 14, color: '#64748B', textAlign: 'center' }}>
              Installation en quelques secondes, sans fichier à télécharger.
            </Typography>
          </>
        ) : (
          <Stack spacing={1.5}>
            <Typography sx={{ color: '#475569', fontSize: 16 }}>Dans Chrome :</Typography>
            <Step n={1}>
              Touchez <Key icon={<MoreVertIcon />}>⋮</Key> en haut à droite.
            </Step>
            <Step n={2}>
              Choisissez <b>« Installer l'application »</b> (ou « Ajouter à l'écran d'accueil »).
            </Step>
          </Stack>
        )}
        <Divider sx={{ color: '#94A3B8', fontSize: 13 }}>ou</Divider>
        <ApkButton />
        <Typography sx={{ fontSize: 13, color: '#64748B', textAlign: 'center' }}>
          Avec l'APK, Android demande d'autoriser l'installation depuis Chrome, puis peut afficher un
          avertissement Play Protect : choisissez « Installer quand même ».
        </Typography>
      </Stack>
    );
  } else {
    body = (
      <Stack spacing={3}>
        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={3} alignItems="center">
          <Box
            sx={{ p: 1.5, bgcolor: '#fff', borderRadius: 2, border: '1px solid #E2E8F0', lineHeight: 0, flexShrink: 0 }}
          >
            <QRCodeSVG value={INSTALL_URL} size={176} level="H" fgColor={NAVY} marginSize={0} title="QR code stokeya.com/installer" />
          </Box>
          <Stack spacing={1}>
            <Typography sx={{ fontWeight: 800, color: NAVY, fontSize: 17 }}>Sur votre téléphone</Typography>
            <Typography sx={{ color: '#475569' }}>
              Scannez ce code avec l'appareil photo (Android ou iPhone) pour installer Stokeya.
            </Typography>
          </Stack>
        </Stack>
        <Divider sx={{ color: '#94A3B8', fontSize: 13 }}>Sur cet ordinateur</Divider>
        {canInstall ? (
          <Button
            onClick={install}
            variant="contained"
            size="large"
            startIcon={<InstallMobileIcon />}
            sx={primaryButtonSx}
          >
            Installer Stokeya sur cet ordinateur
          </Button>
        ) : (
          <Typography sx={{ color: '#475569' }}>
            Dans <b>Chrome</b> ou <b>Edge</b>, cliquez sur l'icône d'installation à droite de la barre d'adresse, ou
            utilisez simplement Stokeya ici :{' '}
            <Link component={RouterLink} to="/login" sx={{ fontWeight: 700, color: BRAND }}>
              se connecter
            </Link>
            .
          </Typography>
        )}
        <ApkButton />
      </Stack>
    );
  }

  return (
    <Box
      sx={{
        minHeight: '100vh',
        display: 'flex',
        alignItems: { xs: 'flex-start', sm: 'center' },
        justifyContent: 'center',
        px: 2,
        py: { xs: 3, sm: 6 },
        background: `radial-gradient(ellipse 80% 60% at 10% 0%, rgba(13,148,136,0.18) 0%, transparent 60%),
          linear-gradient(180deg, #F8FAFC 0%, #EEF2F7 100%)`,
      }}
    >
      <Box
        sx={{
          width: '100%',
          maxWidth: 520,
          bgcolor: '#fff',
          borderRadius: 4,
          boxShadow: '0 20px 50px rgba(11,31,58,0.12)',
          overflow: 'hidden',
        }}
      >
        <Box sx={{ px: { xs: 3, sm: 4 }, pt: 4, pb: 3, background: `linear-gradient(165deg, #061525 0%, ${NAVY} 55%, #123A6B 100%)` }}>
          <StokeyaMark size={42} light />
          <Typography
            component="h1"
            sx={{ mt: 2.5, color: '#F8FAFC', fontFamily: '"Fraunces", serif', fontWeight: 700, fontSize: { xs: 26, sm: 30 } }}
          >
            Installer l'application
          </Typography>
          <Typography sx={{ mt: 0.75, color: 'rgba(248,250,252,0.78)' }}>
            Caisse, stock et boutique en ligne, directement sur votre écran d'accueil.
          </Typography>
        </Box>
        <Box sx={{ px: { xs: 3, sm: 4 }, py: 3.5 }}>{body}</Box>
        <Box sx={{ px: { xs: 3, sm: 4 }, pb: 3, textAlign: 'center' }}>
          <Link component={RouterLink} to="/login" sx={{ fontSize: 14, color: '#64748B' }}>
            Continuer sur le site
          </Link>
        </Box>
      </Box>
    </Box>
  );
}
