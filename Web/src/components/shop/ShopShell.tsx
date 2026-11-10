import { useEffect, useRef, useState, type ReactNode } from 'react';
import {
  Avatar,
  Badge,
  Box,
  ButtonBase,
  Container,
  IconButton,
  InputAdornment,
  InputBase,
  Stack,
  Tooltip,
  Typography,
  alpha,
  keyframes,
} from '@mui/material';
import SearchIcon from '@mui/icons-material/Search';
import CloseIcon from '@mui/icons-material/Close';
import ShoppingBagOutlinedIcon from '@mui/icons-material/ShoppingBagOutlined';
import WhatsAppIcon from '@mui/icons-material/WhatsApp';
import PhoneOutlinedIcon from '@mui/icons-material/PhoneOutlined';
import LocalShippingOutlinedIcon from '@mui/icons-material/LocalShippingOutlined';
import VerifiedUserOutlinedIcon from '@mui/icons-material/VerifiedUserOutlined';
import AccessTimeIcon from '@mui/icons-material/AccessTime';
import PlaceOutlinedIcon from '@mui/icons-material/PlaceOutlined';
import PaymentsOutlinedIcon from '@mui/icons-material/PaymentsOutlined';
import SupportAgentOutlinedIcon from '@mui/icons-material/SupportAgentOutlined';
import ArrowForwardIcon from '@mui/icons-material/ArrowForward';
import StorefrontOutlinedIcon from '@mui/icons-material/StorefrontOutlined';
import type { ShopInfo, ShopProduct } from '../../api/shop';
import SiteFooter from '../SiteFooter';
import { shopImageUrl } from './utils';
import {
  SHOP, SHOP_EASE, safeAlpha, shopPageBackground, shopPrimary, shopSecondary,
} from './shopTheme';
import { useReveal } from './useReveal';
import { useLocale } from '../../locale/useLocale';

const rise = keyframes`
  from { opacity: 0; transform: translateY(18px); }
  to { opacity: 1; transform: translateY(0); }
`;
const bump = keyframes`
  0% { transform: scale(1); } 30% { transform: scale(1.25); } 60% { transform: scale(0.92); } 100% { transform: scale(1); }
`;
const marquee = keyframes`
  from { transform: translateX(0); }
  to { transform: translateX(-50%); }
`;
const float = keyframes`
  0%, 100% { transform: translateY(0) rotate(var(--r, 0deg)); }
  50% { transform: translateY(-10px) rotate(var(--r, 0deg)); }
`;
const drift = keyframes`
  0%, 100% { transform: translate(0, 0) scale(1); }
  33% { transform: translate(30px, -20px) scale(1.08); }
  66% { transform: translate(-20px, 16px) scale(.95); }
`;
const pulseDot = keyframes`
  0% { box-shadow: 0 0 0 0 rgba(34,197,94,.55); }
  70% { box-shadow: 0 0 0 8px rgba(34,197,94,0); }
  100% { box-shadow: 0 0 0 0 rgba(34,197,94,0); }
`;

interface Props {
  shop: ShopInfo;
  cartCount: number;
  search: string;
  onSearchChange: (v: string) => void;
  onCartOpen: () => void;
  children: ReactNode;
  nav: ReactNode;
  showSearch?: boolean;
  /** Produits utilisés pour illustrer la bannière d'accueil. */
  heroProducts?: ShopProduct[];
  productCount?: number;
  categoryCount?: number;
}

function SearchBox({
  value, onChange, primary, placeholder,
}: { value: string; onChange: (v: string) => void; primary: string; placeholder: string }) {
  return (
    <InputBase
      value={value}
      onChange={(e) => onChange(e.target.value)}
      placeholder={placeholder}
      inputProps={{ 'aria-label': placeholder, enterKeyHint: 'search' }}
      startAdornment={(
        <InputAdornment position="start" sx={{ ml: 1.5 }}>
          <SearchIcon sx={{ fontSize: 20, color: SHOP.muted }} />
        </InputAdornment>
      )}
      endAdornment={value ? (
        <IconButton size="small" onClick={() => onChange('')} sx={{ mr: 0.75 }} aria-label="Effacer">
          <CloseIcon sx={{ fontSize: 16 }} />
        </IconButton>
      ) : null}
      sx={{
        width: '100%',
        height: 46,
        borderRadius: '14px',
        bgcolor: '#F2F4F6',
        border: '1.5px solid transparent',
        fontSize: '0.92rem',
        transition: 'border-color .2s, background-color .2s, box-shadow .2s',
        '&:hover': { bgcolor: '#ECEFF2' },
        '&.Mui-focused': {
          bgcolor: '#fff',
          borderColor: primary,
          boxShadow: `0 0 0 4px ${safeAlpha(primary, 0.12)}`,
        },
      }}
    />
  );
}

function AnnouncementBar({ items }: { items: string[] }) {
  if (!items.length) return null;
  const row = (key: string) => (
    <Stack key={key} direction="row" sx={{ flexShrink: 0 }}>
      {items.map((t, i) => (
        <Stack key={`${key}-${i}`} direction="row" alignItems="center" sx={{ px: { xs: 2.5, md: 4 } }}>
          <Box sx={{ width: 4, height: 4, borderRadius: '50%', bgcolor: alpha('#fff', 0.5), mr: { xs: 2.5, md: 4 } }} />
          <Typography noWrap sx={{ fontSize: '0.74rem', fontWeight: 600, letterSpacing: '0.02em' }}>{t}</Typography>
        </Stack>
      ))}
    </Stack>
  );
  return (
    <Box
      sx={{
        bgcolor: SHOP.ink, color: '#fff', height: 34, overflow: 'hidden', display: 'flex', alignItems: 'center',
        '&:hover .ab-track': { animationPlayState: 'paused' },
      }}
    >
      <Box
        className="ab-track"
        sx={{
          display: 'flex', width: 'max-content',
          animation: `${marquee} 38s linear infinite`,
          '@media (prefers-reduced-motion: reduce)': { animation: 'none' },
        }}
      >
        {row('a')}{row('b')}{row('c')}{row('d')}
      </Box>
    </Box>
  );
}

function Hero({
  shop, primary, secondary, heroProducts, productCount, categoryCount, whatsappHref,
}: {
  shop: ShopInfo; primary: string; secondary: string; heroProducts: ShopProduct[];
  productCount?: number; categoryCount?: number; whatsappHref: string | null;
}) {
  const { tr } = useLocale();
  const cover = shopImageUrl(shop.cover_image);
  const logo = shopImageUrl(shop.logo);
  const description = (shop.description || '').trim();
  const [broken, setBroken] = useState<Record<string, true>>({});
  const [coverBroken, setCoverBroken] = useState(false);
  const pics = (heroProducts.map((p) => shopImageUrl(p.image)).filter(Boolean) as string[])
    .filter((src) => !broken[src])
    .slice(0, 3);
  const showCover = Boolean(cover) && !coverBroken;

  const goCatalog = () => document.getElementById('catalogue')?.scrollIntoView({ behavior: 'smooth', block: 'start' });

  const stats = [
    productCount ? { n: productCount, l: productCount > 1 ? tr('articles') : tr('article') } : null,
    categoryCount ? { n: categoryCount, l: categoryCount > 1 ? tr('catégories') : tr('catégorie') } : null,
  ].filter(Boolean) as Array<{ n: number; l: string }>;

  return (
    <Box
      sx={{
        position: 'relative',
        overflow: 'hidden',
        borderRadius: { xs: '22px', md: '28px' },
        bgcolor: safeAlpha(primary, 0.07),
        border: '1px solid',
        borderColor: safeAlpha(primary, 0.12),
        isolation: 'isolate',
      }}
    >
      {/* Halos animés */}
      <Box aria-hidden sx={{ position: 'absolute', inset: 0, zIndex: -1, '@media (prefers-reduced-motion: reduce)': { '& > *': { animation: 'none !important' } } }}>
        <Box sx={{ position: 'absolute', width: 420, height: 420, borderRadius: '50%', top: -180, right: { xs: -200, md: 80 }, background: safeAlpha(primary, 0.22), filter: 'blur(70px)', animation: `${drift} 16s ease-in-out infinite` }} />
        <Box sx={{ position: 'absolute', width: 360, height: 360, borderRadius: '50%', bottom: -200, left: -120, background: safeAlpha(secondary, 0.16), filter: 'blur(70px)', animation: `${drift} 20s ease-in-out infinite reverse` }} />
        <Box
          sx={{
            position: 'absolute', inset: 0, opacity: 0.5,
            backgroundImage: `radial-gradient(${safeAlpha(primary, 0.18)} 1px, transparent 1px)`,
            backgroundSize: '22px 22px',
            maskImage: 'linear-gradient(90deg, transparent 0%, #000 60%)',
          }}
        />
      </Box>

      <Stack direction={{ xs: 'column', md: 'row' }} alignItems="center" sx={{ px: { xs: 2.25, sm: 4, md: 6 }, py: { xs: 2.75, md: 6 }, gap: { xs: 2.5, md: 6 } }}>
        {/* Texte */}
        <Box sx={{ flex: 1, minWidth: 0, width: '100%' }}>
          <Stack direction="row" spacing={1} alignItems="center" sx={{ animation: `${rise} .7s ${SHOP_EASE} both` }}>
            <Stack
              direction="row"
              spacing={0.9}
              alignItems="center"
              sx={{ px: 1.25, py: 0.5, borderRadius: 999, bgcolor: '#fff', boxShadow: `0 2px 10px ${alpha(SHOP.ink, 0.06)}` }}
            >
              <Box sx={{ width: 7, height: 7, borderRadius: '50%', bgcolor: '#22C55E', animation: `${pulseDot} 2s infinite` }} />
              <Typography noWrap sx={{ fontSize: '0.74rem', fontWeight: 700, color: SHOP.ink }}>
                {shop.hours ? `${tr('Ouvert')} · ${shop.hours}` : tr('Commandes en ligne ouvertes')}
              </Typography>
            </Stack>
          </Stack>

          <Typography
            component="h1"
            sx={{
              mt: { xs: 1.5, md: 2.25 },
              fontSize: { xs: '1.85rem', sm: '2.5rem', md: '3.2rem' },
              lineHeight: 1.04,
              fontWeight: 800,
              letterSpacing: '-0.04em',
              color: SHOP.ink,
              animation: `${rise} .7s ${SHOP_EASE} .08s both`,
              wordBreak: 'break-word',
            }}
          >
            {shop.name}
          </Typography>

          {description && (
            <Typography
              sx={{
                mt: { xs: 1, md: 1.5 }, maxWidth: 520, fontSize: { xs: '0.9rem', md: '1.05rem' }, lineHeight: 1.6, color: SHOP.muted,
                display: '-webkit-box', WebkitLineClamp: { xs: 2, md: 3 }, WebkitBoxOrient: 'vertical', overflow: 'hidden',
                animation: `${rise} .7s ${SHOP_EASE} .16s both`,
              }}
            >
              {description}
            </Typography>
          )}

          <Stack direction="row" spacing={1} sx={{ mt: { xs: 2, md: 3.5 }, animation: `${rise} .7s ${SHOP_EASE} .24s both` }}>
            <ButtonBase
              onClick={goCatalog}
              sx={{
                height: { xs: 46, md: 50 }, px: { xs: 2, md: 3 }, borderRadius: '14px', gap: 1, fontWeight: 700, fontSize: { xs: '0.88rem', md: '0.92rem' }, whiteSpace: 'nowrap',
                bgcolor: primary, color: '#fff',
                boxShadow: `0 12px 26px ${safeAlpha(primary, 0.35)}`,
                transition: `transform .25s ${SHOP_EASE}, box-shadow .25s`,
                '&:hover': { transform: 'translateY(-2px)', boxShadow: `0 16px 32px ${safeAlpha(primary, 0.42)}` },
                '&:hover svg': { transform: 'translateX(3px)' },
                '& svg': { transition: `transform .25s ${SHOP_EASE}` },
              }}
            >
              {tr('Voir les produits')}
              <ArrowForwardIcon sx={{ fontSize: 18 }} />
            </ButtonBase>
            {whatsappHref && (
              <ButtonBase
                component="a"
                href={whatsappHref}
                target="_blank"
                rel="noopener"
                sx={{
                  height: { xs: 46, md: 50 }, px: { xs: 1.75, md: 2.5 }, borderRadius: '14px', gap: 1, fontWeight: 700, fontSize: { xs: '0.88rem', md: '0.92rem' }, whiteSpace: 'nowrap',
                  bgcolor: '#fff', color: SHOP.ink, border: '1px solid', borderColor: SHOP.line,
                  transition: 'border-color .2s, color .2s',
                  '&:hover': { borderColor: '#25D366', color: '#128C7E' },
                }}
              >
                <WhatsAppIcon sx={{ fontSize: 20, color: '#25D366' }} />
                <Box component="span" sx={{ display: { xs: 'none', sm: 'inline' } }}>{tr('Commander sur WhatsApp')}</Box>
                <Box component="span" sx={{ display: { xs: 'inline', sm: 'none' } }}>WhatsApp</Box>
              </ButtonBase>
            )}
          </Stack>

          {stats.length > 0 && (
            <Stack direction="row" spacing={3} sx={{ display: { xs: 'none', sm: 'flex' }, mt: { xs: 2.75, md: 4 }, animation: `${rise} .7s ${SHOP_EASE} .32s both` }}>
              {stats.map((s) => (
                <Box key={s.l}>
                  <Typography sx={{ fontWeight: 800, fontSize: { xs: '1.2rem', md: '1.4rem' }, color: SHOP.ink, letterSpacing: '-0.03em', lineHeight: 1.1 }}>
                    {s.n}{s.n >= 50 ? '+' : ''}
                  </Typography>
                  <Typography sx={{ fontSize: '0.75rem', color: SHOP.muted, fontWeight: 600 }}>{s.l}</Typography>
                </Box>
              ))}
              <Box>
                <Typography sx={{ fontWeight: 800, fontSize: { xs: '1.2rem', md: '1.4rem' }, color: SHOP.ink, letterSpacing: '-0.03em', lineHeight: 1.1 }}>24h</Typography>
                <Typography sx={{ fontSize: '0.75rem', color: SHOP.muted, fontWeight: 600 }}>{tr('pour commander')}</Typography>
              </Box>
            </Stack>
          )}
        </Box>

        {/* Visuel */}
        <Box sx={{ display: { xs: showCover ? 'block' : 'none', md: 'block' }, width: { xs: '100%', md: 440 }, flexShrink: 0, animation: `${rise} .9s ${SHOP_EASE} .2s both` }}>
          {showCover ? (
            <Box sx={{ position: 'relative' }}>
              <Box
                component="img"
                src={cover}
                onError={() => setCoverBroken(true)}
                alt=""
                sx={{ width: '100%', aspectRatio: { xs: '16 / 9', md: '5 / 4' }, objectFit: 'cover', borderRadius: '22px', display: 'block', boxShadow: `0 30px 60px ${alpha(SHOP.ink, 0.18)}` }}
              />
              <FloatingCard primary={primary} sx={{ left: { xs: 12, md: -28 }, bottom: { xs: 12, md: 28 } }} />
            </Box>
          ) : pics.length > 0 ? (
            <Box sx={{ position: 'relative', height: 360 }}>
              {pics.map((src, i) => {
                const pos = [
                  { top: 0, right: 30, width: 230, r: '4deg', d: '0s' },
                  { top: 110, left: 0, width: 200, r: '-6deg', d: '1.2s' },
                  { bottom: 0, right: 0, width: 170, r: '8deg', d: '2.1s' },
                ][i];
                return (
                  <Box
                    key={src}
                    sx={{
                      position: 'absolute', ...pos, aspectRatio: '1', borderRadius: '24px', overflow: 'hidden', bgcolor: '#fff', p: 0.75,
                      boxShadow: `0 24px 50px ${alpha(SHOP.ink, 0.16)}`,
                      '--r': pos.r,
                      animation: `${float} 6s ease-in-out ${pos.d} infinite`,
                      transform: `rotate(${pos.r})`,
                    }}
                  >
                    <Box component="img" src={src} alt="" onError={() => setBroken((b) => ({ ...b, [src]: true }))} sx={{ width: '100%', height: '100%', objectFit: 'cover', borderRadius: '18px', display: 'block' }} />
                  </Box>
                );
              })}
              <FloatingCard primary={primary} sx={{ left: 40, bottom: 20 }} />
            </Box>
          ) : (
            <Box sx={{ position: 'relative', height: 320, display: 'grid', placeItems: 'center' }}>
              {[300, 230, 160].map((s, i) => (
                <Box key={s} sx={{ position: 'absolute', width: s, height: s, borderRadius: '50%', border: '1px solid', borderColor: safeAlpha(primary, 0.15 + i * 0.08), animation: `${float} ${7 + i}s ease-in-out infinite` }} />
              ))}
              <Avatar src={logo} sx={{ width: 120, height: 120, bgcolor: primary, fontSize: '2.8rem', fontWeight: 800, boxShadow: `0 24px 50px ${safeAlpha(primary, 0.35)}` }}>
                {shop.name.charAt(0).toUpperCase()}
              </Avatar>
              <FloatingCard primary={primary} sx={{ right: 10, bottom: 40 }} />
            </Box>
          )}
        </Box>
      </Stack>
    </Box>
  );
}

function FloatingCard({ primary, sx }: { primary: string; sx: object }) {
  const { tr } = useLocale();
  return (
    <Stack
      direction="row"
      spacing={1.25}
      alignItems="center"
      sx={{
        position: 'absolute', zIndex: 2, px: 1.5, py: 1.1, borderRadius: '16px', bgcolor: alpha('#fff', 0.94), backdropFilter: 'blur(10px)',
        boxShadow: `0 16px 36px ${alpha(SHOP.ink, 0.16)}`,
        animation: `${float} 5s ease-in-out .6s infinite`,
        ...sx,
      }}
    >
      <Box sx={{ width: 36, height: 36, borderRadius: '11px', bgcolor: safeAlpha(primary, 0.12), color: primary, display: 'grid', placeItems: 'center' }}>
        <LocalShippingOutlinedIcon sx={{ fontSize: 20 }} />
      </Box>
      <Box>
        <Typography sx={{ fontSize: '0.8rem', fontWeight: 800, color: SHOP.ink, lineHeight: 1.2 }}>{tr('Livraison ou retrait')}</Typography>
        <Typography sx={{ fontSize: '0.7rem', color: SHOP.muted }}>{tr('Commande en 2 minutes')}</Typography>
      </Box>
    </Stack>
  );
}

function Reassurance({ shop, primary }: { shop: ShopInfo; primary: string }) {
  const { tr } = useLocale();
  const { ref, visible } = useReveal<HTMLDivElement>();
  const pay = [
    shop.accept_cod !== false ? tr('à la livraison') : null,
    shop.accept_wave !== false && shop.wave_number ? 'Wave' : null,
    shop.accept_orange_money !== false && shop.orange_money_number ? 'Orange Money' : null,
  ].filter(Boolean).join(', ');
  const items = [
    { icon: <LocalShippingOutlinedIcon />, t: tr('Livraison ou retrait'), d: tr('Faites-vous livrer ou passez récupérer votre commande.') },
    { icon: <PaymentsOutlinedIcon />, t: tr('Paiement facile'), d: pay ? `${tr('Payez')} ${pay}.` : tr('Plusieurs moyens de paiement.') },
    { icon: <VerifiedUserOutlinedIcon />, t: tr('Commande sécurisée'), d: tr('Suivez votre commande à tout moment avec son numéro.') },
    { icon: <SupportAgentOutlinedIcon />, t: tr('À votre écoute'), d: shop.whatsapp ? tr('Une question ? Écrivez-nous sur WhatsApp.') : tr('Le vendeur vous répond rapidement.') },
  ];
  return (
    <Box
      ref={ref}
      sx={{
        display: 'grid', gridTemplateColumns: { xs: '1fr 1fr', md: 'repeat(4, 1fr)' }, gap: { xs: 1.5, md: 2.5 },
      }}
    >
      {items.map((it, i) => (
        <Box
          key={it.t}
          sx={{
            p: { xs: 2, md: 2.5 }, borderRadius: '18px', bgcolor: '#fff', border: '1px solid', borderColor: SHOP.line,
            opacity: visible ? 1 : 0, transform: visible ? 'none' : 'translateY(18px)',
            transition: `opacity .7s ${SHOP_EASE} ${i * 90}ms, transform .7s ${SHOP_EASE} ${i * 90}ms, box-shadow .3s`,
            '&:hover': { boxShadow: `0 14px 30px ${alpha(SHOP.ink, 0.07)}` },
          }}
        >
          <Box sx={{ width: 44, height: 44, borderRadius: '13px', bgcolor: safeAlpha(primary, 0.1), color: primary, display: 'grid', placeItems: 'center', mb: 1.5 }}>
            {it.icon}
          </Box>
          <Typography sx={{ fontWeight: 800, fontSize: '0.92rem', color: SHOP.ink }}>{it.t}</Typography>
          <Typography sx={{ fontSize: '0.8rem', color: SHOP.muted, mt: 0.4, lineHeight: 1.5 }}>{it.d}</Typography>
        </Box>
      ))}
    </Box>
  );
}

export default function ShopShell({
  shop, cartCount, search, onSearchChange, onCartOpen, children, nav, showSearch = true,
  heroProducts = [], productCount, categoryCount,
}: Props) {
  const { tr, version } = useLocale();
  void version;
  const primary = shopPrimary(shop.primary_color);
  const secondary = shopSecondary(shop.secondary_color);
  const logo = shopImageUrl(shop.logo);
  const [scrolled, setScrolled] = useState(false);
  const [bumpKey, setBumpKey] = useState(0);
  const prevCount = useRef(cartCount);
  const searchPlaceholder = tr('Rechercher un produit, une marque…');

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 40);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    if (cartCount > prevCount.current) setBumpKey((k) => k + 1);
    prevCount.current = cartCount;
  }, [cartCount]);

  const whatsappHref = shop.whatsapp ? `https://wa.me/${shop.whatsapp.replace(/\D/g, '')}` : null;

  const announcements = [
    tr('Livraison ou retrait en boutique'),
    shop.accept_cod !== false ? tr('Paiement à la livraison') : '',
    shop.accept_wave !== false && shop.wave_number ? tr('Wave accepté') : '',
    shop.accept_orange_money !== false && shop.orange_money_number ? tr('Orange Money accepté') : '',
    whatsappHref ? tr('Commandez aussi sur WhatsApp') : '',
    shop.address || '',
  ].filter(Boolean);

  const iconBtnSx = {
    width: 44,
    height: 44,
    color: SHOP.ink,
    transition: 'background-color .2s, transform .2s',
    '&:hover': { bgcolor: '#F2F4F6' },
    '&:active': { transform: 'scale(0.92)' },
  } as const;

  return (
    <Box sx={{ minHeight: '100vh', display: 'flex', flexDirection: 'column', ...shopPageBackground() }}>
      <AnnouncementBar items={announcements} />

      {/* En-tête collant */}
      <Box
        component="header"
        sx={{
          position: 'sticky',
          top: 0,
          zIndex: 1100,
          bgcolor: alpha('#fff', scrolled ? 0.86 : 1),
          backdropFilter: 'saturate(180%) blur(16px)',
          borderBottom: '1px solid',
          borderColor: SHOP.line,
          boxShadow: scrolled ? `0 10px 30px ${alpha(SHOP.ink, 0.07)}` : 'none',
          transition: 'box-shadow .3s, background-color .3s',
        }}
      >
        <Container maxWidth="lg" sx={{ px: { xs: 2, sm: 3 } }}>
          <Stack direction="row" alignItems="center" spacing={{ xs: 1.25, md: 3 }} sx={{ height: { xs: 62, md: scrolled ? 66 : 76 }, transition: `height .3s ${SHOP_EASE}` }}>
            <Stack direction="row" alignItems="center" spacing={1.25} sx={{ minWidth: 0, flexShrink: 1 }}>
              <Avatar
                src={logo}
                alt={shop.name}
                variant="rounded"
                sx={{ width: { xs: 38, md: 42 }, height: { xs: 38, md: 42 }, borderRadius: '12px', bgcolor: primary, color: '#fff', fontWeight: 800, fontSize: '1.05rem' }}
              >
                {shop.name.charAt(0).toUpperCase()}
              </Avatar>
              <Box sx={{ minWidth: 0 }}>
                <Typography noWrap sx={{ fontWeight: 800, fontSize: { xs: '1rem', md: '1.12rem' }, letterSpacing: '-0.02em', color: SHOP.ink, lineHeight: 1.2 }}>
                  {shop.name}
                </Typography>
                <Stack direction="row" spacing={0.5} alignItems="center">
                  <StorefrontOutlinedIcon sx={{ fontSize: 12, color: SHOP.muted }} />
                  <Typography noWrap sx={{ fontSize: '0.7rem', color: SHOP.muted, lineHeight: 1.3, fontWeight: 600 }}>
                    {tr('Boutique officielle')}
                  </Typography>
                </Stack>
              </Box>
            </Stack>

            <Box sx={{ flex: 1, display: { xs: 'none', md: 'block' }, maxWidth: 560, mx: 'auto !important' }}>
              {showSearch && <SearchBox value={search} onChange={onSearchChange} primary={primary} placeholder={searchPlaceholder} />}
            </Box>
            <Box sx={{ flex: 1, display: { xs: 'block', md: 'none' } }} />

            <Stack direction="row" spacing={0.25} alignItems="center">
              {shop.phone && (
                <Tooltip title={tr('Appeler')}>
                  <IconButton href={`tel:${shop.phone}`} sx={{ ...iconBtnSx, display: { xs: 'none', sm: 'inline-flex' } }} aria-label={tr('Appeler')}>
                    <PhoneOutlinedIcon sx={{ fontSize: 21 }} />
                  </IconButton>
                </Tooltip>
              )}
              {whatsappHref && (
                <Tooltip title="WhatsApp">
                  <IconButton href={whatsappHref} target="_blank" rel="noopener" sx={{ ...iconBtnSx, color: '#128C7E' }} aria-label="WhatsApp">
                    <WhatsAppIcon sx={{ fontSize: 22 }} />
                  </IconButton>
                </Tooltip>
              )}
              <ButtonBase
                onClick={onCartOpen}
                aria-label={tr('Ouvrir le panier')}
                sx={{
                  height: 44, borderRadius: '13px', px: { xs: 1.25, md: 1.75 }, gap: 1, ml: 0.5,
                  bgcolor: SHOP.ink, color: '#fff', fontWeight: 700, fontSize: '0.85rem',
                  transition: `transform .2s ${SHOP_EASE}, background-color .2s`,
                  '&:hover': { bgcolor: primary },
                  '&:active': { transform: 'scale(.95)' },
                }}
              >
                <Badge
                  key={bumpKey}
                  badgeContent={cartCount}
                  max={99}
                  sx={{
                    '& .MuiBadge-badge': {
                      bgcolor: primary, color: '#fff', fontWeight: 800, fontSize: '0.66rem', minWidth: 18, height: 18,
                      border: `2px solid ${SHOP.ink}`,
                      animation: bumpKey ? `${bump} .45s ${SHOP_EASE}` : 'none',
                    },
                  }}
                >
                  <ShoppingBagOutlinedIcon sx={{ fontSize: 21 }} />
                </Badge>
                <Box component="span" sx={{ display: { xs: 'none', md: 'inline' } }}>{tr('Panier')}</Box>
              </ButtonBase>
            </Stack>
          </Stack>

          {showSearch && (
            <Box sx={{ display: { xs: 'block', md: 'none' }, pb: 1.25 }}>
              <SearchBox value={search} onChange={onSearchChange} primary={primary} placeholder={searchPlaceholder} />
            </Box>
          )}
        </Container>
      </Box>

      <Container maxWidth="lg" sx={{ px: { xs: 2, sm: 3 }, pt: { xs: 2, md: 3 } }}>
        {showSearch && !search && (
          <Hero
            shop={shop}
            primary={primary}
            secondary={secondary}
            heroProducts={heroProducts}
            productCount={productCount}
            categoryCount={categoryCount}
            whatsappHref={whatsappHref}
          />
        )}
        <Box sx={{ mt: { xs: 2.5, md: 3.5 } }}>{nav}</Box>
      </Container>

      <Container component="main" maxWidth="lg" sx={{ px: { xs: 2, sm: 3 }, pt: { xs: 2.5, md: 3.5 }, pb: { xs: 6, md: 8 }, flex: 1 }}>
        {children}
      </Container>

      <Container maxWidth="lg" sx={{ px: { xs: 2, sm: 3 }, pb: { xs: 5, md: 7 } }}>
        <Reassurance shop={shop} primary={primary} />
      </Container>

      <Box component="footer" sx={{ mt: 'auto' }}>
        <Box sx={{ bgcolor: '#fff', borderTop: '1px solid', borderColor: SHOP.line, py: { xs: 3, md: 4 } }}>
          <Container maxWidth="lg" sx={{ px: { xs: 2, sm: 3 } }}>
            <Stack direction={{ xs: 'column', md: 'row' }} spacing={2.5} justifyContent="space-between" alignItems={{ md: 'center' }}>
              <Stack direction="row" spacing={1.5} alignItems="center">
                <Avatar src={logo} variant="rounded" sx={{ width: 44, height: 44, borderRadius: '12px', bgcolor: primary, fontWeight: 800 }}>
                  {shop.name.charAt(0).toUpperCase()}
                </Avatar>
                <Box>
                  <Typography sx={{ fontWeight: 800, color: SHOP.ink }}>{shop.name}</Typography>
                  {shop.address && (
                    <Stack direction="row" spacing={0.5} alignItems="center" sx={{ color: SHOP.muted, mt: 0.25 }}>
                      <PlaceOutlinedIcon sx={{ fontSize: 15 }} />
                      <Typography sx={{ fontSize: '0.82rem' }}>{shop.address}</Typography>
                    </Stack>
                  )}
                </Box>
              </Stack>
              <Stack direction="row" spacing={2.5} useFlexGap flexWrap="wrap" sx={{ color: SHOP.muted }}>
                {shop.phone && (
                  <Stack component="a" href={`tel:${shop.phone}`} direction="row" spacing={0.75} alignItems="center" sx={{ color: 'inherit', textDecoration: 'none', fontSize: '0.85rem', '&:hover': { color: primary } }}>
                    <PhoneOutlinedIcon sx={{ fontSize: 17 }} /> <span>{shop.phone}</span>
                  </Stack>
                )}
                {whatsappHref && (
                  <Stack component="a" href={whatsappHref} target="_blank" rel="noopener" direction="row" spacing={0.75} alignItems="center" sx={{ color: 'inherit', textDecoration: 'none', fontSize: '0.85rem', '&:hover': { color: '#128C7E' } }}>
                    <WhatsAppIcon sx={{ fontSize: 17 }} /> <span>WhatsApp</span>
                  </Stack>
                )}
                {shop.hours && (
                  <Stack direction="row" spacing={0.75} alignItems="center" sx={{ fontSize: '0.85rem' }}>
                    <AccessTimeIcon sx={{ fontSize: 17 }} /> <span>{shop.hours}</span>
                  </Stack>
                )}
              </Stack>
            </Stack>
          </Container>
        </Box>
        <Box sx={{ pb: { xs: 9, md: 0 } }}>
          <SiteFooter />
        </Box>
      </Box>
    </Box>
  );
}
