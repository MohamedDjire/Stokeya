import { useEffect, useRef, useState, type ReactNode } from 'react';
import {
  Avatar,
  Badge,
  Box,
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
import type { ShopInfo } from '../../api/shop';
import SiteFooter from '../SiteFooter';
import { shopImageUrl } from './utils';
import {
  SHOP, SHOP_EASE, safeAlpha, shopHeroGradient, shopPageBackground, shopPrimary, shopSecondary,
} from './shopTheme';
import { useLocale } from '../../locale/useLocale';

const fadeDown = keyframes`
  from { opacity: 0; transform: translateY(-6px); }
  to { opacity: 1; transform: translateY(0); }
`;

const bump = keyframes`
  0% { transform: scale(1); }
  30% { transform: scale(1.22); }
  60% { transform: scale(0.94); }
  100% { transform: scale(1); }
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
}

function SearchBox({
  value, onChange, primary, placeholder, autoFocus,
}: { value: string; onChange: (v: string) => void; primary: string; placeholder: string; autoFocus?: boolean }) {
  return (
    <InputBase
      value={value}
      autoFocus={autoFocus}
      onChange={(e) => onChange(e.target.value)}
      placeholder={placeholder}
      inputProps={{ 'aria-label': placeholder, enterKeyHint: 'search' }}
      startAdornment={(
        <InputAdornment position="start" sx={{ ml: 1.25 }}>
          <SearchIcon sx={{ fontSize: 20, color: SHOP.muted }} />
        </InputAdornment>
      )}
      endAdornment={value ? (
        <IconButton size="small" onClick={() => onChange('')} sx={{ mr: 0.5 }} aria-label="Effacer">
          <CloseIcon sx={{ fontSize: 16 }} />
        </IconButton>
      ) : null}
      sx={{
        width: '100%',
        height: 42,
        borderRadius: 999,
        bgcolor: SHOP.ice,
        border: '1.5px solid transparent',
        fontSize: '0.9rem',
        transition: `border-color .2s, background-color .2s, box-shadow .2s`,
        '&:hover': { bgcolor: '#E6EEF1' },
        '&.Mui-focused': {
          bgcolor: '#fff',
          borderColor: primary,
          boxShadow: `0 0 0 4px ${safeAlpha(primary, 0.12)}`,
        },
      }}
    />
  );
}

export default function ShopShell({
  shop, cartCount, search, onSearchChange, onCartOpen, children, nav, showSearch = true,
}: Props) {
  const { tr, version } = useLocale();
  void version;
  const primary = shopPrimary(shop.primary_color);
  const secondary = shopSecondary(shop.secondary_color);
  const cover = shopImageUrl(shop.cover_image);
  const logo = shopImageUrl(shop.logo);
  const [scrolled, setScrolled] = useState(false);
  const [bumpKey, setBumpKey] = useState(0);
  const prevCount = useRef(cartCount);
  const searchPlaceholder = tr('Rechercher un produit…');

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    if (cartCount > prevCount.current) setBumpKey((k) => k + 1);
    prevCount.current = cartCount;
  }, [cartCount]);

  const whatsappHref = shop.whatsapp ? `https://wa.me/${shop.whatsapp.replace(/\D/g, '')}` : null;
  const description = (shop.description || '').trim();

  const iconBtnSx = {
    width: 42,
    height: 42,
    color: SHOP.ink,
    bgcolor: 'transparent',
    transition: 'background-color .2s, transform .2s',
    '&:hover': { bgcolor: SHOP.ice },
    '&:active': { transform: 'scale(0.94)' },
  } as const;

  return (
    <Box sx={{ minHeight: '100vh', display: 'flex', flexDirection: 'column', ...shopPageBackground() }}>
      {/* En-tête collant */}
      <Box
        component="header"
        sx={{
          position: 'sticky',
          top: 0,
          zIndex: 1100,
          bgcolor: alpha('#fff', scrolled ? 0.92 : 1),
          backdropFilter: scrolled ? 'saturate(180%) blur(14px)' : 'none',
          borderBottom: '1px solid',
          borderColor: scrolled ? SHOP.line : 'transparent',
          boxShadow: scrolled ? `0 6px 24px ${alpha(SHOP.ink, 0.06)}` : 'none',
          transition: 'box-shadow .25s, border-color .25s, background-color .25s',
        }}
      >
        <Container maxWidth="lg" sx={{ px: { xs: 2, sm: 3 } }}>
          <Stack direction="row" alignItems="center" spacing={{ xs: 1.25, md: 2.5 }} sx={{ height: { xs: 60, md: 68 } }}>
            <Stack direction="row" alignItems="center" spacing={1.25} sx={{ minWidth: 0, flexShrink: 1 }}>
              <Avatar
                src={logo}
                alt={shop.name}
                sx={{
                  width: { xs: 36, md: 40 },
                  height: { xs: 36, md: 40 },
                  bgcolor: primary,
                  color: '#fff',
                  fontWeight: 800,
                  fontSize: '1rem',
                  boxShadow: `0 0 0 2px #fff, 0 0 0 3px ${safeAlpha(primary, 0.25)}`,
                }}
              >
                {shop.name.charAt(0).toUpperCase()}
              </Avatar>
              <Box sx={{ minWidth: 0 }}>
                <Typography
                  noWrap
                  sx={{ fontWeight: 800, fontSize: { xs: '0.98rem', md: '1.08rem' }, letterSpacing: '-0.015em', color: SHOP.ink, lineHeight: 1.2 }}
                >
                  {shop.name}
                </Typography>
                {shop.hours && (
                  <Typography noWrap sx={{ fontSize: '0.72rem', color: SHOP.muted, lineHeight: 1.3 }}>
                    {shop.hours}
                  </Typography>
                )}
              </Box>
            </Stack>

            <Box sx={{ flex: 1, display: { xs: 'none', md: 'block' }, maxWidth: 520, mx: 'auto !important' }}>
              {showSearch && (
                <SearchBox value={search} onChange={onSearchChange} primary={primary} placeholder={searchPlaceholder} />
              )}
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
              <Tooltip title={tr('Mon panier')}>
                <IconButton onClick={onCartOpen} sx={iconBtnSx} aria-label={tr('Ouvrir le panier')}>
                  <Badge
                    key={bumpKey}
                    badgeContent={cartCount}
                    max={99}
                    sx={{
                      '& .MuiBadge-badge': {
                        bgcolor: primary,
                        color: '#fff',
                        fontWeight: 800,
                        fontSize: '0.68rem',
                        minWidth: 18,
                        height: 18,
                        animation: bumpKey ? `${bump} .45s ${SHOP_EASE}` : 'none',
                      },
                    }}
                  >
                    <ShoppingBagOutlinedIcon sx={{ fontSize: 23 }} />
                  </Badge>
                </IconButton>
              </Tooltip>
            </Stack>
          </Stack>

          {showSearch && (
            <Box sx={{ display: { xs: 'block', md: 'none' }, pb: 1.25 }}>
              <SearchBox value={search} onChange={onSearchChange} primary={primary} placeholder={searchPlaceholder} />
            </Box>
          )}
        </Container>
      </Box>

      {/* Bannière compacte */}
      <Container maxWidth="lg" sx={{ px: { xs: 2, sm: 3 }, pt: { xs: 1.5, md: 2.5 } }}>
        <Box
          sx={{
            position: 'relative',
            overflow: 'hidden',
            borderRadius: { xs: '14px', md: '18px' },
            minHeight: cover ? { xs: 132, md: 188 } : { xs: 0, md: 0 },
            background: shopHeroGradient(primary, secondary),
            color: '#fff',
            animation: `${fadeDown} .5s ${SHOP_EASE}`,
            display: description || cover ? 'block' : 'none',
          }}
        >
          {cover && (
            <Box
              component="img"
              src={cover}
              alt=""
              sx={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover' }}
            />
          )}
          <Box
            sx={{
              position: cover ? 'absolute' : 'relative',
              inset: 0,
              display: 'flex',
              alignItems: 'flex-end',
              background: cover
                ? `linear-gradient(180deg, ${alpha('#000', 0)} 30%, ${alpha('#000', 0.62)} 100%)`
                : 'none',
              px: { xs: 2, md: 3.5 },
              py: { xs: 1.75, md: 2.5 },
            }}
          >
            {description && (
              <Typography
                sx={{
                  maxWidth: 620,
                  fontSize: { xs: '0.85rem', md: '0.98rem' },
                  fontWeight: 500,
                  lineHeight: 1.5,
                  textShadow: cover ? '0 1px 8px rgba(0,0,0,.35)' : 'none',
                  display: '-webkit-box',
                  WebkitLineClamp: 2,
                  WebkitBoxOrient: 'vertical',
                  overflow: 'hidden',
                }}
              >
                {description}
              </Typography>
            )}
          </Box>
        </Box>

        {/* Garanties — discrètes */}
        <Stack
          direction="row"
          spacing={{ xs: 1.5, md: 3 }}
          useFlexGap
          flexWrap="wrap"
          sx={{ mt: 1.5, color: SHOP.muted }}
        >
          {[
            { icon: <LocalShippingOutlinedIcon sx={{ fontSize: 16 }} />, text: tr('Livraison ou retrait') },
            { icon: <VerifiedUserOutlinedIcon sx={{ fontSize: 16 }} />, text: tr('Commande sécurisée') },
            ...(shop.address ? [{ icon: <PlaceOutlinedIcon sx={{ fontSize: 16 }} />, text: shop.address }] : []),
          ].map((item) => (
            <Stack
              key={item.text}
              direction="row"
              spacing={0.6}
              alignItems="center"
              sx={{ minWidth: 0, display: item.text === shop.address ? { xs: 'none', sm: 'flex' } : 'flex' }}
            >
              <Box sx={{ color: primary, display: 'flex' }}>{item.icon}</Box>
              <Typography noWrap sx={{ fontSize: '0.75rem', fontWeight: 600, maxWidth: 220 }}>{item.text}</Typography>
            </Stack>
          ))}
        </Stack>

        <Box sx={{ mt: { xs: 1.5, md: 2 } }}>{nav}</Box>
      </Container>

      <Container
        component="main"
        maxWidth="lg"
        sx={{ px: { xs: 2, sm: 3 }, pt: { xs: 2, md: 2.5 }, pb: { xs: 12, md: 6 }, flex: 1 }}
      >
        {children}
      </Container>

      <Box component="footer" sx={{ mt: 'auto' }}>
        <Box sx={{ bgcolor: '#fff', borderTop: '1px solid', borderColor: SHOP.line, py: 3 }}>
          <Container maxWidth="lg" sx={{ px: { xs: 2, sm: 3 } }}>
            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} justifyContent="space-between" alignItems={{ sm: 'center' }}>
              <Box>
                <Typography sx={{ fontWeight: 800, color: SHOP.ink }}>{shop.name}</Typography>
                {shop.address && (
                  <Typography sx={{ fontSize: '0.82rem', color: SHOP.muted, mt: 0.25 }}>{shop.address}</Typography>
                )}
              </Box>
              <Stack direction="row" spacing={2.5} sx={{ color: SHOP.muted }}>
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
                  <Stack direction="row" spacing={0.75} alignItems="center" sx={{ fontSize: '0.85rem', display: { xs: 'none', md: 'flex' } }}>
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
