import {
  useCallback, useEffect, useMemo, useRef, useState, type ReactNode,
} from 'react';
import {
  Alert,
  Avatar,
  Box,
  Button,
  ButtonBase,
  Card,
  Chip,
  CircularProgress,
  IconButton,
  InputAdornment,
  Paper,
  Snackbar,
  Stack,
  Switch,
  TextField,
  Tooltip,
  Typography,
  alpha,
  MenuItem,
} from '@mui/material';
import StorefrontOutlinedIcon from '@mui/icons-material/StorefrontOutlined';
import PaletteOutlinedIcon from '@mui/icons-material/PaletteOutlined';
import WallpaperOutlinedIcon from '@mui/icons-material/WallpaperOutlined';
import ContactPhoneOutlinedIcon from '@mui/icons-material/ContactPhoneOutlined';
import ShareOutlinedIcon from '@mui/icons-material/ShareOutlined';
import PaymentsOutlinedIcon from '@mui/icons-material/PaymentsOutlined';
import TuneOutlinedIcon from '@mui/icons-material/TuneOutlined';
import GavelOutlinedIcon from '@mui/icons-material/GavelOutlined';
import ContentCopyIcon from '@mui/icons-material/ContentCopyOutlined';
import OpenInNewIcon from '@mui/icons-material/OpenInNew';
import WhatsAppIcon from '@mui/icons-material/WhatsApp';
import FacebookIcon from '@mui/icons-material/Facebook';
import InstagramIcon from '@mui/icons-material/Instagram';
import MusicNoteIcon from '@mui/icons-material/MusicNote';
import PhoneOutlinedIcon from '@mui/icons-material/PhoneOutlined';
import AccessTimeIcon from '@mui/icons-material/AccessTime';
import PlaceOutlinedIcon from '@mui/icons-material/PlaceOutlined';
import MapOutlinedIcon from '@mui/icons-material/MapOutlined';
import PhotoCameraOutlinedIcon from '@mui/icons-material/PhotoCameraOutlined';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutline';
import CheckCircleRoundedIcon from '@mui/icons-material/CheckCircleRounded';
import EditNoteOutlinedIcon from '@mui/icons-material/EditNoteOutlined';
import CheckIcon from '@mui/icons-material/Check';
import { getApiErrorMessage } from '../../api/client';
import {
  removeOnlineShopLogo,
  updateOnlineShop,
  uploadOnlineShopLogo,
  type OnlineShop,
} from '../../api/sites';
import OperatorLogo from '../OperatorLogo';
import { OPERATORS, countryInfo, knownCountry, mobileMoneyFor, type OperatorCode } from '../../payments/operators';
import { fetchCompany } from '../../api/company';
import { useLocale } from '../../locale/useLocale';
import ShopCoverEditor from './ShopCoverEditor';
import { ACCEPTED_IMAGES, MAX_UPLOAD_BYTES, prepareImage } from './imageUpload';

/* ------------------------------------------------------------------ */
/* Formulaire                                                          */
/* ------------------------------------------------------------------ */

const FIELDS = [
  'enabled', 'name', 'description', 'primary_color', 'secondary_color', 'cover_blur', 'cover_overlay',
  'phone', 'whatsapp', 'address', 'maps_url', 'hours',
  'social_facebook', 'social_instagram', 'social_tiktok',
  'terms_of_sale', 'return_policy', 'show_prices', 'show_stock',
  'payment_timing', 'wave_number', 'orange_money_number', 'accept_cod', 'accept_wave', 'accept_orange_money',
  'mobile_money_operator', 'mobile_money_number',
] as const;

type FieldKey = typeof FIELDS[number];
type Form = Pick<OnlineShop, Exclude<FieldKey, 'cover_blur' | 'cover_overlay'>> & {
  cover_blur: number;
  cover_overlay: number;
};

function toForm(shop: OnlineShop): Form {
  return {
    enabled: !!shop.enabled,
    name: shop.name || '',
    description: shop.description || '',
    primary_color: shop.primary_color || '#0E8A9A',
    secondary_color: shop.secondary_color || '#0B2A3A',
    cover_blur: shop.cover_blur ?? 8,
    cover_overlay: shop.cover_overlay ?? 45,
    phone: shop.phone || '',
    whatsapp: shop.whatsapp || '',
    address: shop.address || '',
    maps_url: shop.maps_url || '',
    hours: shop.hours || '',
    social_facebook: shop.social_facebook || '',
    social_instagram: shop.social_instagram || '',
    social_tiktok: shop.social_tiktok || '',
    terms_of_sale: shop.terms_of_sale || '',
    return_policy: shop.return_policy || '',
    show_prices: shop.show_prices !== false,
    show_stock: !!shop.show_stock,
    payment_timing: shop.payment_timing || 'on_delivery',
    wave_number: shop.wave_number || '',
    orange_money_number: shop.orange_money_number || '',
    mobile_money_operator: shop.mobile_money_operator || '',
    mobile_money_number: shop.mobile_money_number || '',
    accept_cod: shop.accept_cod !== false,
    accept_wave: shop.accept_wave !== false,
    accept_orange_money: shop.accept_orange_money !== false,
  };
}

/** Section du formulaire à laquelle appartient chaque champ (pour y faire défiler en cas d'erreur). */
const FIELD_SECTION: Partial<Record<FieldKey, SectionId>> = {
  name: 'identity', description: 'identity', primary_color: 'identity', secondary_color: 'identity',
  cover_blur: 'cover', cover_overlay: 'cover',
  phone: 'contact', whatsapp: 'contact', address: 'contact', maps_url: 'contact', hours: 'contact',
  social_facebook: 'social', social_instagram: 'social', social_tiktok: 'social',
  payment_timing: 'payment', wave_number: 'payment', orange_money_number: 'payment',
  mobile_money_operator: 'payment', mobile_money_number: 'payment',
  accept_cod: 'payment', accept_wave: 'payment', accept_orange_money: 'payment',
  show_prices: 'display', show_stock: 'display',
  terms_of_sale: 'terms', return_policy: 'terms',
};

const COLOR_PRESETS = ['#0E8A9A', '#1565C0', '#4F46E5', '#7C3AED', '#DB2777', '#DC2626', '#EA580C', '#CA8A04', '#16A34A', '#0B2A3A', '#111827', '#78350F'];
const HOURS_SUGGESTIONS = ['Lun – Sam · 8h – 20h', 'Tous les jours · 8h – 22h', 'Lun – Ven · 8h – 18h'];
const DESCRIPTION_MAX = 300;

type SectionId = 'identity' | 'cover' | 'contact' | 'social' | 'payment' | 'display' | 'terms';

function absoluteLink(path?: string) {
  if (!path) return '';
  if (path.startsWith('http')) return path;
  return `${window.location.origin}${path}`;
}

/* ------------------------------------------------------------------ */
/* Petits composants de mise en page                                    */
/* ------------------------------------------------------------------ */

function Section({
  id, icon, title, subtitle, children, action,
}: { id: SectionId; icon: ReactNode; title: string; subtitle?: string; children: ReactNode; action?: ReactNode }) {
  return (
    <Card id={`shop-settings-${id}`} variant="outlined" sx={{ borderRadius: 3, scrollMarginTop: 96, overflow: 'visible' }}>
      <Stack direction="row" spacing={1.5} alignItems="flex-start" sx={{ px: { xs: 2, sm: 3 }, pt: { xs: 2, sm: 2.5 }, pb: 2 }}>
        <Box sx={{ width: 38, height: 38, borderRadius: 2, display: 'grid', placeItems: 'center', bgcolor: (t) => alpha(t.palette.primary.main, 0.08), color: 'primary.main', flexShrink: 0 }}>
          {icon}
        </Box>
        <Box sx={{ flex: 1, minWidth: 0 }}>
          <Typography variant="subtitle1" sx={{ fontWeight: 700, lineHeight: 1.3 }}>{title}</Typography>
          {subtitle && <Typography variant="body2" color="text.secondary">{subtitle}</Typography>}
        </Box>
        {action}
      </Stack>
      <Box sx={{ px: { xs: 2, sm: 3 }, pb: { xs: 2.5, sm: 3 } }}>{children}</Box>
    </Card>
  );
}

function SwitchRow({
  checked, onChange, title, description, children,
}: { checked: boolean; onChange: (v: boolean) => void; title: string; description?: string; children?: ReactNode }) {
  return (
    <Box sx={{ border: 1, borderColor: checked ? 'primary.light' : 'divider', borderRadius: 2, transition: 'border-color .2s, background-color .2s', bgcolor: (t) => (checked ? alpha(t.palette.primary.main, 0.03) : 'transparent') }}>
      <Stack
        component="label"
        direction="row"
        alignItems="center"
        spacing={1.5}
        sx={{ px: 2, py: 1.25, cursor: 'pointer' }}
      >
        <Box sx={{ flex: 1, minWidth: 0 }}>
          <Typography variant="body2" sx={{ fontWeight: 600 }}>{title}</Typography>
          {description && <Typography variant="caption" color="text.secondary">{description}</Typography>}
        </Box>
        <Switch checked={checked} onChange={(e) => onChange(e.target.checked)} />
      </Stack>
      {checked && children && <Box sx={{ px: 2, pb: 2 }}>{children}</Box>}
    </Box>
  );
}

function ColorPicker({
  label, value, onChange, error,
}: { label: string; value: string; onChange: (v: string) => void; error?: string }) {
  const { tr } = useLocale();
  const isPreset = COLOR_PRESETS.some((c) => c.toLowerCase() === value.toLowerCase());
  return (
    <Box>
      <Typography variant="body2" sx={{ fontWeight: 600, mb: 1 }}>{label}</Typography>
      <Stack direction="row" flexWrap="wrap" useFlexGap spacing={1} alignItems="center">
        {COLOR_PRESETS.map((c) => {
          const active = c.toLowerCase() === value.toLowerCase();
          return (
            <Tooltip key={c} title={c}>
              <ButtonBase
                onClick={() => onChange(c)}
                aria-label={c}
                sx={{
                  width: 30, height: 30, borderRadius: '50%', bgcolor: c, color: '#fff',
                  boxShadow: active ? `0 0 0 2px #fff, 0 0 0 4px ${c}` : 'inset 0 0 0 1px rgba(0,0,0,.08)',
                  transition: 'transform .15s', '&:hover': { transform: 'scale(1.1)' },
                }}
              >
                {active && <CheckIcon sx={{ fontSize: 16 }} />}
              </ButtonBase>
            </Tooltip>
          );
        })}
        <Tooltip title={tr('Couleur personnalisée')}>
          <Box
            component="label"
            sx={{
              position: 'relative', width: 30, height: 30, borderRadius: '50%', cursor: 'pointer', overflow: 'hidden',
              background: isPreset ? 'conic-gradient(red, yellow, lime, aqua, blue, magenta, red)' : value,
              boxShadow: !isPreset ? `0 0 0 2px #fff, 0 0 0 4px ${value}` : 'none',
            }}
          >
            <Box component="input" type="color" value={value} onChange={(e) => onChange(e.target.value)} sx={{ position: 'absolute', inset: 0, opacity: 0, cursor: 'pointer' }} />
          </Box>
        </Tooltip>
        <Typography variant="caption" color="text.secondary" sx={{ fontFamily: 'monospace', ml: 0.5 }}>{value.toUpperCase()}</Typography>
      </Stack>
      {error && <Typography variant="caption" color="error">{error}</Typography>}
    </Box>
  );
}

/* ------------------------------------------------------------------ */
/* Écran                                                               */
/* ------------------------------------------------------------------ */

interface Props {
  shop: OnlineShop;
  onShopChange: (shop: OnlineShop) => void;
}

export default function OnlineShopSettings({ shop, onShopChange }: Props) {
  const { tr } = useLocale();
  const [baseline, setBaseline] = useState<Form>(() => toForm(shop));
  const [form, setForm] = useState<Form>(() => toForm(shop));
  // Seuls les opérateurs du pays de l'entreprise sont proposés.
  const [countryCode, setCountryCode] = useState('');
  useEffect(() => { fetchCompany().then((c) => setCountryCode(knownCountry(c.country))).catch(() => undefined); }, []);
  const country = countryInfo(countryCode);
  const waveHere = country.operators.includes('wave');
  const orangeHere = country.operators.includes('orange_money');
  const otherOperators = mobileMoneyFor(country.code).filter((c) => c !== 'orange_money');
  const [saving, setSaving] = useState(false);
  const [errors, setErrors] = useState<Partial<Record<FieldKey, string>>>({});
  const [toast, setToast] = useState<{ message: string; severity: 'success' | 'error'; action?: boolean; retry?: boolean } | null>(null);
  const [copied, setCopied] = useState(false);
  const [logoBusy, setLogoBusy] = useState(false);
  const [activeSection, setActiveSection] = useState<SectionId>('identity');
  const logoInput = useRef<HTMLInputElement>(null);

  const dirtyKeys = useMemo(
    () => FIELDS.filter((k) => JSON.stringify(form[k]) !== JSON.stringify(baseline[k])),
    [form, baseline],
  );
  const dirty = dirtyKeys.length > 0;
  const shopLink = absoluteLink(shop.shop_url);
  const shortLink = absoluteLink(shop.short_url);

  const set = useCallback(<K extends keyof Form>(key: K, value: Form[K]) => {
    setForm((f) => ({ ...f, [key]: value }));
    setErrors((e) => (e[key as FieldKey] ? { ...e, [key]: undefined } : e));
  }, []);

  const notify = useCallback((message: string, severity: 'success' | 'error' = 'success', action = false, retry = false) => {
    setToast({ message, severity, action, retry });
  }, []);

  /* --- Validation locale ------------------------------------------------ */
  const validate = (f: Form) => {
    const e: Partial<Record<FieldKey, string>> = {};
    if (!f.name.trim()) e.name = tr('Le nom de la boutique est obligatoire.');
    const phoneOk = (v: string) => !v || v.replace(/\D/g, '').length >= 8;
    if (!phoneOk(f.phone)) e.phone = tr('Numéro incomplet.');
    if (!phoneOk(f.whatsapp)) e.whatsapp = tr('Numéro incomplet.');
    const wave = waveHere && f.accept_wave;
    const orange = orangeHere && f.accept_orange_money;
    const other = Boolean(f.mobile_money_operator && (f.mobile_money_number || "").trim());
    if (wave && !f.wave_number.trim()) e.wave_number = tr('Indiquez le numéro Wave qui reçoit les paiements.');
    if (orange && !f.orange_money_number.trim()) e.orange_money_number = tr('Indiquez le numéro Orange Money qui reçoit les paiements.');
    if (!f.accept_cod && !wave && !orange && !other) e.accept_cod = tr('Activez au moins un moyen de paiement.');
    if (f.payment_timing === 'before_delivery' && !wave && !orange && !other) {
      e.payment_timing = tr('Le paiement avant livraison demande un numéro Mobile Money.');
    }
    return e;
  };

  const scrollToSection = (id: SectionId) => {
    document.getElementById(`shop-settings-${id}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const focusFirstError = (e: Partial<Record<FieldKey, string>>) => {
    const first = FIELDS.find((k) => e[k]);
    const section = first ? FIELD_SECTION[first] : undefined;
    if (section) scrollToSection(section);
  };

  /* --- Enregistrement ---------------------------------------------------- */
  const save = async () => {
    if (saving) return;
    const local = validate(form);
    if (Object.keys(local).length) {
      setErrors(local);
      focusFirstError(local);
      notify(tr('Certains champs sont à corriger avant d’enregistrer.'), 'error');
      return;
    }
    setSaving(true);
    try {
      const payload: Partial<OnlineShop> = {};
      dirtyKeys.forEach((k) => { (payload as Record<string, unknown>)[k] = form[k]; });
      // Opérateurs absents du pays : désactivés sur la boutique.
      if (!waveHere && form.accept_wave) payload.accept_wave = false;
      if (!orangeHere && form.accept_orange_money) payload.accept_orange_money = false;
      const updated = await updateOnlineShop(payload);
      onShopChange(updated);
      const next = toForm(updated);
      setBaseline(next);
      setForm(next);
      setErrors({});
      notify(tr('Boutique enregistrée. Vos clients voient déjà les changements.'), 'success', true);
    } catch (err) {
      const data = (err as { response?: { data?: unknown } }).response?.data;
      if (data && typeof data === 'object' && !Array.isArray(data)) {
        const fieldErrors: Partial<Record<FieldKey, string>> = {};
        Object.entries(data as Record<string, unknown>).forEach(([k, v]) => {
          if ((FIELDS as readonly string[]).includes(k)) {
            fieldErrors[k as FieldKey] = Array.isArray(v) ? String(v[0]) : String(v);
          }
        });
        if (Object.keys(fieldErrors).length) {
          setErrors(fieldErrors);
          focusFirstError(fieldErrors);
          notify(tr('Certains champs sont à corriger avant d’enregistrer.'), 'error');
          return;
        }
      }
      notify(getApiErrorMessage(err, tr('Enregistrement impossible. Réessayez.')), 'error', false, true);
    } finally {
      setSaving(false);
    }
  };

  const discard = () => {
    setForm(baseline);
    setErrors({});
  };

  // Ctrl/Cmd + S pour enregistrer
  const saveRef = useRef(save);
  saveRef.current = save;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        void saveRef.current();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // Avertit avant de quitter la page avec des modifications non enregistrées
  useEffect(() => {
    if (!dirty) return undefined;
    const onBeforeUnload = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = ''; };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [dirty]);

  // Surligne la section visible dans le menu
  useEffect(() => {
    const ids: SectionId[] = ['identity', 'cover', 'contact', 'social', 'payment', 'display', 'terms'];
    const els = ids.map((id) => document.getElementById(`shop-settings-${id}`)).filter(Boolean) as HTMLElement[];
    if (!els.length || typeof IntersectionObserver === 'undefined') return undefined;
    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries.filter((en) => en.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)[0];
        if (visible) setActiveSection(visible.target.id.replace('shop-settings-', '') as SectionId);
      },
      { rootMargin: '-90px 0px -55% 0px' },
    );
    els.forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, []);

  /* --- Logo -------------------------------------------------------------- */
  const handleLogo = async (file?: File | null) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      notify(tr('Choisissez une image (JPG, PNG ou WebP).'), 'error');
      return;
    }
    setLogoBusy(true);
    try {
      const { blob, name } = await prepareImage(file, { maxSide: 600, keepAlpha: true });
      if (blob.size > MAX_UPLOAD_BYTES) throw new Error(tr('Image trop lourde (8 Mo maximum).'));
      onShopChange(await uploadOnlineShopLogo(blob, name));
      notify(tr('Logo enregistré.'));
    } catch (err) {
      notify(err instanceof Error && !('isAxiosError' in err) ? err.message : getApiErrorMessage(err), 'error');
    } finally {
      setLogoBusy(false);
      if (logoInput.current) logoInput.current.value = '';
    }
  };

  const removeLogo = async () => {
    setLogoBusy(true);
    try {
      onShopChange(await removeOnlineShopLogo());
      notify(tr('Logo retiré.'));
    } catch (err) {
      notify(getApiErrorMessage(err), 'error');
    } finally {
      setLogoBusy(false);
    }
  };

  /* --- Partage ----------------------------------------------------------- */
  const copyLink = () => {
    if (!shopLink) return;
    navigator.clipboard?.writeText(shopLink).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    }).catch(() => notify(tr('Copie impossible. Sélectionnez le lien manuellement.'), 'error'));
  };
  const openShop = () => { if (shopLink) window.open(shopLink, '_blank', 'noopener,noreferrer'); };
  const shareWhatsApp = () => {
    const text = encodeURIComponent(`${tr('Découvrez notre boutique :')} ${shopLink}`);
    window.open(`https://wa.me/?text=${text}`, '_blank', 'noopener');
  };

  /* --- Rendu -------------------------------------------------------------- */
  const primary = form.primary_color;
  const logoSrc = shop.logo_url || shop.logo || undefined;
  const hasOwnLogo = Boolean(shop.logo);

  const nav: Array<{ id: SectionId; label: string; icon: ReactNode }> = [
    { id: 'identity', label: tr('Identité'), icon: <PaletteOutlinedIcon fontSize="small" /> },
    { id: 'cover', label: tr('Photo de couverture'), icon: <WallpaperOutlinedIcon fontSize="small" /> },
    { id: 'contact', label: tr('Contact & adresse'), icon: <ContactPhoneOutlinedIcon fontSize="small" /> },
    { id: 'social', label: tr('Réseaux sociaux'), icon: <ShareOutlinedIcon fontSize="small" /> },
    { id: 'payment', label: tr('Paiement'), icon: <PaymentsOutlinedIcon fontSize="small" /> },
    { id: 'display', label: tr('Affichage'), icon: <TuneOutlinedIcon fontSize="small" /> },
    { id: 'terms', label: tr('Conditions'), icon: <GavelOutlinedIcon fontSize="small" /> },
  ];
  const sectionHasError = (id: SectionId) => FIELDS.some((k) => errors[k] && FIELD_SECTION[k] === id);
  const sectionDirty = (id: SectionId) => dirtyKeys.some((k) => FIELD_SECTION[k] === id);

  // Une description existante plus longue n'est jamais tronquée
  const descriptionMax = Math.max(DESCRIPTION_MAX, baseline.description.length);

  const tf = (key: FieldKey) => ({
    error: Boolean(errors[key]),
    helperText: errors[key],
  });

  return (
    <Box>
      {/* ---------- En-tête : statut, lien, partage ---------- */}
      <Card variant="outlined" sx={{ borderRadius: 3, mb: 2.5, overflow: 'hidden' }}>
        <Box
          sx={{
            position: 'relative', px: { xs: 2, sm: 3 }, py: { xs: 2.5, sm: 3 }, color: '#fff', isolation: 'isolate',
            background: `linear-gradient(120deg, ${form.secondary_color} 0%, ${primary} 100%)`,
          }}
        >
          {shop.cover_image && (
            <Box
              component="img" src={shop.cover_image} alt="" aria-hidden
              sx={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover', zIndex: -2, filter: `blur(${Math.max(form.cover_blur, 6)}px)`, transform: 'scale(1.15)' }}
            />
          )}
          <Box sx={{ position: 'absolute', inset: 0, zIndex: -1, background: shop.cover_image ? `linear-gradient(90deg, ${alpha('#0B1220', 0.82)} 0%, ${alpha('#0B1220', 0.45)} 100%)` : 'transparent' }} />
          <Stack direction={{ xs: 'column', md: 'row' }} spacing={2.5} alignItems={{ md: 'center' }} justifyContent="space-between">
            <Stack direction="row" spacing={2} alignItems="center" sx={{ minWidth: 0 }}>
              <Avatar src={logoSrc} variant="rounded" sx={{ width: 56, height: 56, borderRadius: 2.5, bgcolor: alpha('#fff', 0.2), border: `2px solid ${alpha('#fff', 0.35)}`, fontWeight: 800, fontSize: '1.4rem' }}>
                {(form.name || 'B').charAt(0).toUpperCase()}
              </Avatar>
              <Box sx={{ minWidth: 0 }}>
                <Typography variant="h6" noWrap sx={{ fontWeight: 800, lineHeight: 1.2 }}>{form.name || tr('Ma boutique')}</Typography>
                <Stack direction="row" spacing={1} alignItems="center" sx={{ mt: 0.5 }}>
                  <Box sx={{ width: 8, height: 8, borderRadius: '50%', bgcolor: baseline.enabled ? '#22C55E' : '#F59E0B' }} />
                  <Typography variant="body2" sx={{ opacity: 0.9 }}>
                    {baseline.enabled ? tr('En ligne · visible par vos clients') : tr('Hors ligne · invisible pour vos clients')}
                  </Typography>
                </Stack>
              </Box>
            </Stack>
            <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
              <Button variant="contained" onClick={openShop} startIcon={<OpenInNewIcon />} sx={{ bgcolor: '#fff', color: '#0B1220', '&:hover': { bgcolor: alpha('#fff', 0.88) } }}>
                {tr('Voir ma boutique')}
              </Button>
              <Button variant="outlined" onClick={shareWhatsApp} startIcon={<WhatsAppIcon />} sx={{ color: '#fff', borderColor: alpha('#fff', 0.5), '&:hover': { borderColor: '#fff', bgcolor: alpha('#fff', 0.1) } }}>
                {tr('Partager')}
              </Button>
            </Stack>
          </Stack>
        </Box>
        <Stack direction={{ xs: 'column', md: 'row' }} spacing={2} alignItems={{ md: 'center' }} sx={{ px: { xs: 2, sm: 3 }, py: 2 }}>
          <TextField
            size="small"
            fullWidth
            label={tr('Lien de votre boutique')}
            value={shopLink}
            InputProps={{
              readOnly: true,
              endAdornment: (
                <InputAdornment position="end">
                  <Tooltip title={copied ? tr('Copié !') : tr('Copier le lien')}>
                    <IconButton onClick={copyLink} edge="end" aria-label={tr('Copier le lien')}>
                      {copied ? <CheckCircleRoundedIcon fontSize="small" color="success" /> : <ContentCopyIcon fontSize="small" />}
                    </IconButton>
                  </Tooltip>
                </InputAdornment>
              ),
            }}
            helperText={shortLink ? `${tr('Lien court :')} ${shortLink}` : undefined}
          />
          <Box sx={{ flexShrink: 0, minWidth: { md: 300 } }}>
            <SwitchRow
              checked={form.enabled}
              onChange={(v) => set('enabled', v)}
              title={tr('Boutique ouverte en ligne')}
              description={form.enabled ? tr('Les clients peuvent commander') : tr('Votre lien n’est plus accessible aux clients')}
            />
          </Box>
        </Stack>
      </Card>

      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: '220px minmax(0, 1fr)' }, gap: 3, alignItems: 'start' }}>
        {/* ---------- Menu des sections ---------- */}
        <Box component="nav" sx={{ display: { xs: 'none', md: 'block' }, position: 'sticky', top: 88 }}>
          <Stack spacing={0.5}>
            {nav.map((n) => {
              const active = activeSection === n.id;
              const hasError = sectionHasError(n.id);
              return (
                <ButtonBase
                  key={n.id}
                  onClick={() => scrollToSection(n.id)}
                  sx={{
                    justifyContent: 'flex-start', gap: 1.25, px: 1.5, py: 1, borderRadius: 2, textAlign: 'left',
                    color: hasError ? 'error.main' : active ? 'primary.main' : 'text.secondary',
                    bgcolor: (t) => (active ? alpha(t.palette.primary.main, 0.08) : 'transparent'),
                    fontWeight: active ? 700 : 500, fontSize: '0.875rem',
                    transition: 'background-color .2s, color .2s',
                    '&:hover': { bgcolor: (t) => alpha(t.palette.primary.main, 0.05), color: hasError ? 'error.main' : 'text.primary' },
                  }}
                >
                  {n.icon}
                  <Box component="span" sx={{ flex: 1 }}>{n.label}</Box>
                  {(hasError || sectionDirty(n.id)) && (
                    <Box sx={{ width: 7, height: 7, borderRadius: '50%', bgcolor: hasError ? 'error.main' : 'warning.main' }} />
                  )}
                </ButtonBase>
              );
            })}
          </Stack>
        </Box>

        {/* ---------- Sections ---------- */}
        <Stack spacing={2.5} sx={{ minWidth: 0 }}>
          <Section id="identity" icon={<StorefrontOutlinedIcon fontSize="small" />} title={tr('Identité de la boutique')} subtitle={tr('Ce que vos clients voient en premier : nom, logo, couleurs.')}>
            <Stack spacing={2.5}>
              <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2.5} alignItems={{ sm: 'center' }}>
                <Box sx={{ position: 'relative', width: 88, height: 88, flexShrink: 0 }}>
                  <Avatar src={logoSrc} variant="rounded" sx={{ width: 88, height: 88, borderRadius: 3, bgcolor: primary, fontSize: '2rem', fontWeight: 800, border: 1, borderColor: 'divider' }}>
                    {(form.name || 'B').charAt(0).toUpperCase()}
                  </Avatar>
                  {logoBusy && (
                    <Box sx={{ position: 'absolute', inset: 0, borderRadius: 3, display: 'grid', placeItems: 'center', bgcolor: alpha('#fff', 0.6) }}>
                      <CircularProgress size={24} />
                    </Box>
                  )}
                </Box>
                <Box>
                  <Typography variant="body2" sx={{ fontWeight: 600 }}>{tr('Logo')}</Typography>
                  <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 1 }}>
                    {hasOwnLogo
                      ? tr('Format carré conseillé, fond transparent idéal.')
                      : logoSrc
                        ? tr('Le logo de votre entreprise est utilisé. Vous pouvez en mettre un propre à la boutique.')
                        : tr('Format carré conseillé (PNG, JPG ou WebP).')}
                  </Typography>
                  <input ref={logoInput} type="file" hidden accept={ACCEPTED_IMAGES} onChange={(e) => void handleLogo(e.target.files?.[0])} />
                  <Stack direction="row" spacing={1}>
                    <Button size="small" variant="outlined" startIcon={<PhotoCameraOutlinedIcon />} onClick={() => logoInput.current?.click()} disabled={logoBusy}>
                      {hasOwnLogo ? tr('Changer') : tr('Ajouter un logo')}
                    </Button>
                    {hasOwnLogo && (
                      <Button size="small" color="error" startIcon={<DeleteOutlineIcon />} onClick={removeLogo} disabled={logoBusy}>
                        {tr('Retirer')}
                      </Button>
                    )}
                  </Stack>
                </Box>
              </Stack>

              <TextField
                label={tr('Nom affiché')}
                required
                value={form.name}
                onChange={(e) => set('name', e.target.value)}
                fullWidth
                inputProps={{ maxLength: 200 }}
                {...tf('name')}
              />
              <TextField
                label={tr('Description')}
                placeholder={tr('Ex. : Produits alimentaires de qualité, livrés chez vous à Abidjan.')}
                value={form.description}
                onChange={(e) => set('description', e.target.value.slice(0, descriptionMax))}
                fullWidth
                multiline
                minRows={2}
                error={Boolean(errors.description)}
                helperText={errors.description || `${form.description.length}/${descriptionMax} · ${tr('Affichée sous le nom dans la bannière.')}`}
              />
              <Stack direction={{ xs: 'column', lg: 'row' }} spacing={3}>
                <Box sx={{ flex: 1 }}>
                  <ColorPicker label={tr('Couleur principale')} value={form.primary_color} onChange={(v) => set('primary_color', v)} error={errors.primary_color} />
                  <Typography variant="caption" color="text.secondary">{tr('Boutons, prix, badges.')}</Typography>
                </Box>
                <Box sx={{ flex: 1 }}>
                  <ColorPicker label={tr('Couleur secondaire')} value={form.secondary_color} onChange={(v) => set('secondary_color', v)} error={errors.secondary_color} />
                  <Typography variant="caption" color="text.secondary">{tr('Fonds et dégradés.')}</Typography>
                </Box>
              </Stack>
            </Stack>
          </Section>

          <Section id="cover" icon={<WallpaperOutlinedIcon fontSize="small" />} title={tr('Photo de couverture')} subtitle={tr('Une photo de votre boutique (devanture, rayons, produits…) en fond de la bannière d’accueil. Format paysage conseillé.')}>
            <ShopCoverEditor
              shop={shop}
              name={form.name}
              primary={primary}
              blur={form.cover_blur}
              overlay={form.cover_overlay}
              onEffectsChange={(b, o) => { set('cover_blur', b); set('cover_overlay', o); }}
              onUpdated={onShopChange}
              onNotify={(m) => notify(m)}
            />
          </Section>

          <Section id="contact" icon={<ContactPhoneOutlinedIcon fontSize="small" />} title={tr('Contact & adresse')} subtitle={tr('Pour que vos clients vous appellent, vous écrivent ou viennent sur place.')}>
            <Stack spacing={2}>
              <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
                <TextField
                  label={tr('Téléphone')} value={form.phone} onChange={(e) => set('phone', e.target.value)} fullWidth
                  inputProps={{ inputMode: 'tel' }}
                  InputProps={{ startAdornment: <InputAdornment position="start"><PhoneOutlinedIcon fontSize="small" /></InputAdornment> }}
                  {...tf('phone')}
                />
                <TextField
                  label="WhatsApp" value={form.whatsapp} onChange={(e) => set('whatsapp', e.target.value)} fullWidth
                  inputProps={{ inputMode: 'tel' }}
                  InputProps={{ startAdornment: <InputAdornment position="start"><WhatsAppIcon fontSize="small" sx={{ color: '#25D366' }} /></InputAdornment> }}
                  error={Boolean(errors.whatsapp)}
                  helperText={errors.whatsapp || (
                    form.phone && form.phone !== form.whatsapp ? (
                      <Box component="span" role="button" tabIndex={0} onClick={() => set('whatsapp', form.phone)} sx={{ color: 'primary.main', cursor: 'pointer', fontWeight: 600 }}>
                        {tr('Utiliser le même numéro que le téléphone')}
                      </Box>
                    ) : tr('Bouton « Commander sur WhatsApp » de la boutique.')
                  )}
                />
              </Stack>
              <Box>
                <TextField
                  label={tr('Horaires')} value={form.hours} onChange={(e) => set('hours', e.target.value)} fullWidth
                  placeholder="Lun – Sam · 8h – 20h"
                  InputProps={{ startAdornment: <InputAdornment position="start"><AccessTimeIcon fontSize="small" /></InputAdornment> }}
                  {...tf('hours')}
                />
                <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap sx={{ mt: 1 }}>
                  {HOURS_SUGGESTIONS.map((h) => (
                    <Chip key={h} size="small" label={h} variant={form.hours === h ? 'filled' : 'outlined'} color={form.hours === h ? 'primary' : 'default'} onClick={() => set('hours', h)} />
                  ))}
                </Stack>
              </Box>
              <TextField
                label={tr('Adresse')} value={form.address} onChange={(e) => set('address', e.target.value)} fullWidth
                placeholder={tr('Quartier, rue, repère…')}
                InputProps={{ startAdornment: <InputAdornment position="start"><PlaceOutlinedIcon fontSize="small" /></InputAdornment> }}
                {...tf('address')}
              />
              <TextField
                label={tr('Lien Google Maps')} value={form.maps_url} onChange={(e) => set('maps_url', e.target.value)} fullWidth
                placeholder="maps.app.goo.gl/…"
                inputProps={{ inputMode: 'url' }}
                InputProps={{ startAdornment: <InputAdornment position="start"><MapOutlinedIcon fontSize="small" /></InputAdornment> }}
                error={Boolean(errors.maps_url)}
                helperText={errors.maps_url || tr('Dans Google Maps : Partager → Copier le lien.')}
              />
            </Stack>
          </Section>

          <Section id="social" icon={<ShareOutlinedIcon fontSize="small" />} title={tr('Réseaux sociaux')} subtitle={tr('Facultatif. Collez le lien de votre page, « https:// » est ajouté automatiquement.')}>
            <Stack spacing={2}>
              {([
                ['social_facebook', 'Facebook', <FacebookIcon key="f" fontSize="small" sx={{ color: '#1877F2' }} />, 'facebook.com/maboutique'],
                ['social_instagram', 'Instagram', <InstagramIcon key="i" fontSize="small" sx={{ color: '#E4405F' }} />, 'instagram.com/maboutique'],
                ['social_tiktok', 'TikTok', <MusicNoteIcon key="t" fontSize="small" />, 'tiktok.com/@maboutique'],
              ] as const).map(([key, label, icon, placeholder]) => (
                <TextField
                  key={key}
                  label={label}
                  value={form[key]}
                  onChange={(e) => set(key, e.target.value)}
                  placeholder={placeholder}
                  fullWidth
                  inputProps={{ inputMode: 'url' }}
                  InputProps={{ startAdornment: <InputAdornment position="start">{icon}</InputAdornment> }}
                  {...tf(key)}
                />
              ))}
            </Stack>
          </Section>

          <Section id="payment" icon={<PaymentsOutlinedIcon fontSize="small" />} title={tr('Paiement des clients')} subtitle={`${tr('Les clients paient directement sur vos numéros. Préparation des commandes :')} ${shop.fulfillment_branch_name}.`}>
            <Stack spacing={2.5}>
              <Box>
                <Typography variant="body2" sx={{ fontWeight: 600, mb: 1 }}>{tr('Moment du paiement')}</Typography>
                <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: 'repeat(3, 1fr)' }, gap: 1.25 }}>
                  {([
                    ['on_delivery', tr('À la livraison'), tr('Le client paie en recevant sa commande.')],
                    ['before_delivery', tr('Avant la livraison'), tr('Paiement Wave / Orange Money à la commande.')],
                    ['both', tr('Au choix du client'), tr('Le client choisit au moment de commander.')],
                  ] as const).map(([value, title, desc]) => {
                    const active = form.payment_timing === value;
                    return (
                      <ButtonBase
                        key={value}
                        onClick={() => set('payment_timing', value)}
                        aria-pressed={active}
                        sx={{
                          display: 'block', textAlign: 'left', p: 1.75, borderRadius: 2, border: 1.5,
                          borderColor: active ? 'primary.main' : 'divider',
                          bgcolor: (t) => (active ? alpha(t.palette.primary.main, 0.05) : 'transparent'),
                          transition: 'border-color .2s, background-color .2s',
                          '&:hover': { borderColor: active ? 'primary.main' : 'text.disabled' },
                        }}
                      >
                        <Stack direction="row" alignItems="center" justifyContent="space-between">
                          <Typography variant="body2" sx={{ fontWeight: 700 }}>{title}</Typography>
                          <Box sx={{ width: 18, height: 18, borderRadius: '50%', border: 2, borderColor: active ? 'primary.main' : 'divider', display: 'grid', placeItems: 'center' }}>
                            {active && <Box sx={{ width: 8, height: 8, borderRadius: '50%', bgcolor: 'primary.main' }} />}
                          </Box>
                        </Stack>
                        <Typography variant="caption" color="text.secondary">{desc}</Typography>
                      </ButtonBase>
                    );
                  })}
                </Box>
                {errors.payment_timing && <Typography variant="caption" color="error">{errors.payment_timing}</Typography>}
              </Box>

              <Box>
                <Typography variant="body2" sx={{ fontWeight: 600, mb: 1 }}>{tr('Moyens acceptés')}</Typography>
                <Stack spacing={1.25}>
                  <SwitchRow checked={form.accept_cod} onChange={(v) => set('accept_cod', v)} title={tr('Espèces à la livraison')} description={tr('Le livreur encaisse à la remise du colis.')} />
                  {waveHere && (
                  <SwitchRow checked={form.accept_wave} onChange={(v) => set('accept_wave', v)} title="Wave" description={tr('Le client vous envoie le montant sur Wave.')}>
                    <TextField size="small" label={tr('Numéro Wave')} value={form.wave_number} onChange={(e) => set('wave_number', e.target.value)} fullWidth inputProps={{ inputMode: 'tel' }} {...tf('wave_number')} />
                  </SwitchRow>
                  )}
                  {orangeHere && (
                  <SwitchRow checked={form.accept_orange_money} onChange={(v) => set('accept_orange_money', v)} title="Orange Money" description={tr('Le client vous envoie le montant sur Orange Money.')}>
                    <TextField size="small" label={tr('Numéro Orange Money')} value={form.orange_money_number} onChange={(e) => set('orange_money_number', e.target.value)} fullWidth inputProps={{ inputMode: 'tel' }} {...tf('orange_money_number')} />
                  </SwitchRow>
                  )}
                </Stack>
                {otherOperators.length > 0 && (<>
                <Typography variant="body2" sx={{ fontWeight: 600, mt: 2, mb: 1 }}>{tr('Autre Mobile Money')} · {country.flag} {country.name}</Typography>
                <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5}>
                  <TextField
                    select
                    size="small"
                    label={tr('Opérateur')}
                    value={form.mobile_money_operator}
                    onChange={(e) => set('mobile_money_operator', e.target.value)}
                    sx={{ flex: 1 }}
                    SelectProps={{
                      displayEmpty: true,
                      renderValue: (v) => {
                        const code = v as OperatorCode | '';
                        if (!code) return <Box component="span" sx={{ color: 'text.secondary' }}>{otherOperators.map((o) => OPERATORS[o].label).join(', ')}</Box>;
                        return (
                          <Stack direction="row" spacing={1} alignItems="center">
                            <OperatorLogo code={code} size={22} />
                            <span>{OPERATORS[code].label}</span>
                          </Stack>
                        );
                      },
                    }}
                    InputLabelProps={{ shrink: true }}
                  >
                    <MenuItem value=""><em>{tr('Aucun')}</em></MenuItem>
                    {otherOperators.map((code) => (
                      <MenuItem key={code} value={code} sx={{ gap: 1.25 }}>
                        <OperatorLogo code={code} size={28} />
                        {OPERATORS[code].label}
                      </MenuItem>
                    ))}
                  </TextField>
                  <TextField
                    size="small"
                    label={tr('Numéro')}
                    value={form.mobile_money_number}
                    onChange={(e) => set('mobile_money_number', e.target.value)}
                    disabled={!form.mobile_money_operator}
                    inputProps={{ inputMode: 'tel' }}
                    sx={{ flex: 1 }}
                  />
                </Stack>
                </>)}
                {errors.accept_cod && <Alert severity="error" sx={{ mt: 1.25 }}>{errors.accept_cod}</Alert>}
              </Box>
            </Stack>
          </Section>

          <Section id="display" icon={<TuneOutlinedIcon fontSize="small" />} title={tr('Affichage')} subtitle={tr('Ce que la boutique montre sur chaque produit.')}>
            <Stack spacing={1.25}>
              <SwitchRow checked={form.show_prices} onChange={(v) => set('show_prices', v)} title={tr('Afficher les prix')} description={tr('Désactivé : les prix sont masqués sur la boutique.')} />
              <SwitchRow checked={form.show_stock} onChange={(v) => set('show_stock', v)} title={tr('Afficher le stock')} description={tr('Indique « En stock », « Plus que N » ou « Rupture ».')} />
            </Stack>
          </Section>

          <Section id="terms" icon={<GavelOutlinedIcon fontSize="small" />} title={tr('Conditions')} subtitle={tr('Facultatif. Vos règles de vente et de retour, à garder à jour.')}>
            <Stack spacing={2}>
              <TextField label={tr('Conditions de vente')} value={form.terms_of_sale} onChange={(e) => set('terms_of_sale', e.target.value)} fullWidth multiline minRows={3} placeholder={tr('Ex. : Livraison sous 24 à 48h à Abidjan. Frais de livraison à la charge du client…')} {...tf('terms_of_sale')} />
              <TextField label={tr('Politique de retour')} value={form.return_policy} onChange={(e) => set('return_policy', e.target.value)} fullWidth multiline minRows={3} placeholder={tr('Ex. : Échange possible sous 7 jours sur présentation du reçu…')} {...tf('return_policy')} />
            </Stack>
          </Section>

          {/* ---------- Barre d'enregistrement (toujours visible) ---------- */}
          <Paper
            elevation={0}
            sx={{
              position: 'sticky', bottom: { xs: 12, md: 20 }, zIndex: 5,
              px: { xs: 2, sm: 2.5 }, py: 1.5, borderRadius: 3, border: 1,
              borderColor: dirty ? 'warning.light' : 'divider',
              bgcolor: (t) => alpha(t.palette.background.paper, 0.92),
              backdropFilter: 'blur(12px)',
              boxShadow: dirty ? '0 12px 32px rgba(15, 23, 42, .16)' : '0 4px 16px rgba(15, 23, 42, .06)',
              transition: 'border-color .25s, box-shadow .25s',
            }}
          >
            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5} alignItems={{ sm: 'center' }} justifyContent="space-between">
              <Stack direction="row" spacing={1.25} alignItems="center" sx={{ minWidth: 0 }}>
                {dirty ? (
                  <EditNoteOutlinedIcon sx={{ color: 'warning.main' }} />
                ) : (
                  <CheckCircleRoundedIcon sx={{ color: 'success.main' }} />
                )}
                <Box sx={{ minWidth: 0 }}>
                  <Typography variant="body2" sx={{ fontWeight: 700 }}>
                    {dirty
                      ? `${dirtyKeys.length} ${dirtyKeys.length > 1 ? tr('modifications non enregistrées') : tr('modification non enregistrée')}`
                      : tr('Tout est enregistré')}
                  </Typography>
                  <Typography variant="caption" color="text.secondary" sx={{ display: { xs: 'none', sm: 'block' } }}>
                    {dirty ? tr('Enregistrez pour les publier sur votre boutique (Ctrl + S).') : tr('Votre boutique en ligne est à jour.')}
                  </Typography>
                </Box>
              </Stack>
              <Stack direction="row" spacing={1} justifyContent="flex-end">
                {dirty && (
                  <Button color="inherit" onClick={discard} disabled={saving}>{tr('Annuler')}</Button>
                )}
                <Button
                  variant="contained"
                  onClick={save}
                  disabled={!dirty || saving}
                  startIcon={saving ? <CircularProgress size={16} color="inherit" /> : undefined}
                  sx={{ minWidth: 150 }}
                >
                  {saving ? tr('Enregistrement…') : tr('Enregistrer')}
                </Button>
              </Stack>
            </Stack>
          </Paper>
        </Stack>
      </Box>

      <Snackbar
        open={Boolean(toast)}
        autoHideDuration={toast?.severity === 'error' ? 6000 : 4000}
        onClose={(_, reason) => { if (reason !== 'clickaway') setToast(null); }}
        anchorOrigin={{ vertical: 'top', horizontal: 'center' }}
      >
        {toast ? (
          <Alert
            severity={toast.severity}
            variant="filled"
            onClose={() => setToast(null)}
            sx={{ alignItems: 'center', boxShadow: 6 }}
            action={toast.retry ? (
              <Button color="inherit" size="small" onClick={() => { setToast(null); void save(); }}>
                {tr('Réessayer')}
              </Button>
            ) : toast.action ? (
              <Button color="inherit" size="small" onClick={openShop} endIcon={<OpenInNewIcon fontSize="small" />}>
                {tr('Voir')}
              </Button>
            ) : undefined}
          >
            {toast.message}
          </Alert>
        ) : <span />}
      </Snackbar>
    </Box>
  );
}

