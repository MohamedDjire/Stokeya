import { memo, useEffect, useMemo, useRef, useState } from 'react';
import {
  Box, ButtonBase, IconButton, MenuItem, Select, Skeleton, Stack, Typography, alpha, keyframes,
} from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import RemoveIcon from '@mui/icons-material/Remove';
import CheckIcon from '@mui/icons-material/Check';
import AddShoppingCartRoundedIcon from '@mui/icons-material/AddShoppingCartRounded';
import ChevronLeftIcon from '@mui/icons-material/ChevronLeft';
import ChevronRightIcon from '@mui/icons-material/ChevronRight';
import SearchOffIcon from '@mui/icons-material/SearchOff';
import TuneIcon from '@mui/icons-material/Tune';
import AutoAwesomeIcon from '@mui/icons-material/AutoAwesome';
import GridViewRoundedIcon from '@mui/icons-material/GridViewRounded';
import LocalOfferRoundedIcon from '@mui/icons-material/LocalOfferRounded';
import Inventory2OutlinedIcon from '@mui/icons-material/Inventory2Outlined';
import BoltRoundedIcon from '@mui/icons-material/BoltRounded';
import type { ShopInfo, ShopProduct } from '../../api/shop';
import { formatCurrency } from '../../utils/format';
import { GALLERY_AUTOPLAY_MS, shopImageUrl, shopTiers, unitPrice, maxOrderQty } from './utils';
import {
  BRAND, SHOP, SHOP_EASE, brandAlpha, initials, productTint, safeAlpha, shopPrimary,
} from './shopTheme';
import { useReveal } from './useReveal';
import QtyInput from '../QtyInput';
import { useLocale } from '../../locale/useLocale';

const pop = keyframes`
  0% { transform: scale(.5); opacity: 0; }
  60% { transform: scale(1.18); opacity: 1; }
  100% { transform: scale(1); }
`;
const shine = keyframes`
  from { transform: translateX(-120%) skewX(-18deg); }
  to { transform: translateX(260%) skewX(-18deg); }
`;
const ring = keyframes`
  from { box-shadow: 0 0 0 0 rgba(22,163,74,.45); }
  to { box-shadow: 0 0 0 14px rgba(22,163,74,0); }
`;
const gradientPan = keyframes`
  0% { background-position: 0% 50%; }
  50% { background-position: 100% 50%; }
  100% { background-position: 0% 50%; }
`;

const chipIn = keyframes`
  from { opacity: 0; transform: translateX(14px); }
  to { opacity: 1; transform: none; }
`;

type SortKey = 'relevance' | 'price_asc' | 'price_desc' | 'name';

interface Props {
  shop: ShopInfo;
  products: ShopProduct[];
  categories: Array<{ id: number; name: string }>;
  categoryId: number | '';
  onCategoryChange: (id: number | '') => void;
  qtys?: Record<number, number>;
  onQtyChange?: (productId: number, qty: number) => void;
  onAddToCart: (product: ShopProduct, qty?: number) => void;
  onOpenProduct?: (product: ShopProduct) => void;
  /** Quantités déjà dans le panier (affiche un sélecteur − / + sur la carte). */
  cartQtys?: Record<number, number>;
  onSetCartQty?: (productId: number, qty: number) => void;
  loading?: boolean;
  search?: string;
}

/** Disponibilité côté client : seule la rupture compte ici. */
export function productStatus(p: ShopProduct): 'out' | 'ok' {
  if (p.in_stock === false || p.stock_status === 'out_of_stock') return 'out';
  if (p.stock_available != null && p.stock_available <= 0) return 'out';
  return 'ok';
}

/** Quantité restante à afficher comme argument de rareté, uniquement si elle est réellement faible.
 *  Le « stock faible » interne (seuil de réapprovisionnement du commerçant) n'est jamais montré au client. */
export const SCARCITY_MAX = 3;
export function scarcity(p: ShopProduct, showStock: boolean): number | null {
  if (!showStock || productStatus(p) === 'out') return null;
  const q = p.stock_available;
  if (q == null || q <= 0 || q > SCARCITY_MAX) return null;
  return Math.floor(q);
}

/** Meilleure remise de gros possible (dernier palier), en %. */
export function wholesaleDiscount(p: ShopProduct): number {
  const retail = Number(p.price || 0);
  const tiers = shopTiers(p);
  const best = tiers[tiers.length - 1];
  if (!retail || !best) return 0;
  return Math.round((1 - best.unit_price / retail) * 100);
}

const canHover = () => typeof window !== 'undefined'
  && typeof window.matchMedia === 'function'
  && window.matchMedia('(hover: hover)').matches;

/** Sépare « 2 500 F CFA » en montant + devise pour une mise en forme lisible. */
function splitMoney(value: number) {
  const s = formatCurrency(value);
  const i = s.lastIndexOf(' ');
  return i > 0 ? { amount: s.slice(0, i), currency: s.slice(i + 1) } : { amount: s, currency: '' };
}

function packagingLabel(p: ShopProduct) {
  const raw = (p.packaging || '').trim().toLowerCase();
  if (!raw || raw === 'unite' || raw === 'unité' || raw === 'u') return 'pièce';
  return p.packaging.trim();
}

const GRID_SX = {
  display: 'grid',
  gridTemplateColumns: {
    xs: 'repeat(2, minmax(0, 1fr))',
    sm: 'repeat(3, minmax(0, 1fr))',
    md: 'repeat(4, minmax(0, 1fr))',
    lg: 'repeat(5, minmax(0, 1fr))',
  },
  gap: { xs: 1.25, sm: 2, md: 2.25 },
} as const;

/* ───────────────────────── Visuel produit ───────────────────────── */

function ProductVisual({
  product, out, hoverSwap = true, rounded = '0px', primary,
}: { product: ShopProduct; out: boolean; hoverSwap?: boolean; rounded?: string; primary?: string }) {
  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState(false);
  const [hoverIdx, setHoverIdx] = useState(0);
  const timer = useRef<number | undefined>(undefined);
  const img = failed ? undefined : shopImageUrl(product.image);
  const gallery = product.images || [];
  const cycles = hoverSwap && Boolean(img) && gallery.length > 1;
  const alt = cycles && hoverIdx > 0 ? shopImageUrl(gallery[hoverIdx]) : undefined;
  const tint = productTint(product.category_name || product.brand || product.name);

  useEffect(() => () => window.clearInterval(timer.current), []);

  /* Survol : on montre tout de suite la 2e photo puis on fait défiler les suivantes. */
  const startCycle = () => {
    if (!cycles || !canHover()) return;
    window.clearInterval(timer.current);
    setHoverIdx(1);
    timer.current = window.setInterval(
      () => setHoverIdx((i) => (i + 1) % gallery.length),
      GALLERY_AUTOPLAY_MS,
    );
  };
  const stopCycle = () => {
    window.clearInterval(timer.current);
    setHoverIdx(0);
  };

  return (
    <Box
      onMouseEnter={startCycle}
      onMouseLeave={stopCycle}
      sx={{
        position: 'relative',
        aspectRatio: '1 / 1',
        overflow: 'hidden',
        borderRadius: rounded,
        bgcolor: img ? '#F2F4F6' : tint.bg,
        isolation: 'isolate',
      }}
    >
      {img ? (
        <>
          {!loaded && (
            <Skeleton variant="rectangular" animation="wave" sx={{ position: 'absolute', inset: 0, height: '100%', transform: 'none', bgcolor: '#EBEEF1' }} />
          )}
          <Box
            component="img"
            className="pv-main"
            src={img}
            alt={product.name}
            loading="lazy"
            decoding="async"
            onLoad={() => setLoaded(true)}
            onError={() => setFailed(true)}
            sx={{
              position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover',
              opacity: loaded ? 1 : 0,
              transform: loaded ? 'scale(1)' : 'scale(1.04)',
              transition: `opacity .5s, transform .9s ${SHOP_EASE}`,
              filter: out ? 'grayscale(.85) opacity(.7)' : 'none',
            }}
          />
          {alt && (
            <Box
              key={alt}
              component="img"
              src={alt}
              alt=""
              sx={{
                position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover',
                animation: `pvFade .45s ${SHOP_EASE}`,
                '@keyframes pvFade': { from: { opacity: 0 }, to: { opacity: 1 } },
              }}
            />
          )}
          {cycles && hoverIdx > 0 && (
            <Stack direction="row" spacing={0.5} sx={{ position: 'absolute', bottom: 8, left: 0, right: 0, justifyContent: 'center', zIndex: 2, pointerEvents: 'none' }}>
              {gallery.map((_, i) => (
                <Box
                  key={i}
                  sx={{
                    width: i === hoverIdx ? 14 : 5, height: 5, borderRadius: 4,
                    bgcolor: i === hoverIdx ? '#fff' : alpha('#fff', 0.6),
                    boxShadow: '0 1px 3px rgba(0,0,0,.3)',
                    transition: `width .3s ${SHOP_EASE}`,
                  }}
                />
              ))}
            </Stack>
          )}
        </>
      ) : (
        /* Sans photo : visuel coloré et vivant plutôt qu'un carré vide */
        <Box
          className="pv-main"
          sx={{
            position: 'absolute', inset: 0, display: 'grid', placeItems: 'center',
            transition: `transform .9s ${SHOP_EASE}`,
            filter: out ? 'grayscale(.9) opacity(.6)' : 'none',
            background: `
              radial-gradient(circle at 85% 12%, ${alpha('#fff', 0.75)} 0, transparent 22%),
              radial-gradient(circle at 80% 20%, ${tint.accent} 0, transparent 46%),
              radial-gradient(circle at 8% 95%, ${primary ? safeAlpha(primary, 0.22) : tint.accent} 0, transparent 42%),
              linear-gradient(150deg, ${tint.bg} 0%, ${tint.accent} 140%)`,
          }}
        >
          {/* Motif décoratif */}
          <Box
            aria-hidden
            sx={{
              position: 'absolute', inset: 0, opacity: 0.35,
              backgroundImage: `radial-gradient(${alpha(tint.ink, 0.18)} 1px, transparent 1.4px)`,
              backgroundSize: '14px 14px',
              maskImage: 'linear-gradient(200deg, #000 0%, transparent 60%)',
            }}
          />
          <Box
            sx={{
              position: 'relative',
              width: '50%', aspectRatio: '1', borderRadius: '28%', display: 'grid', placeItems: 'center',
              bgcolor: alpha('#fff', 0.86),
              boxShadow: `0 14px 34px ${alpha(tint.ink, 0.18)}, inset 0 0 0 1px ${alpha('#fff', 0.95)}`,
            }}
          >
            <Typography sx={{ fontWeight: 900, fontSize: { xs: '1.4rem', sm: '1.65rem', md: '1.8rem' }, color: tint.ink, letterSpacing: '-0.04em' }}>
              {initials(product.name)}
            </Typography>
          </Box>
        </Box>
      )}
    </Box>
  );
}

/* ───────────────────────── Prix (lisible, étiqueté) ───────────────────────── */

function PriceBlock({ product, primary, out }: { product: ShopProduct; primary: string; out: boolean }) {
  const { tr } = useLocale();
  const price = unitPrice(product, 1);
  const tiers = shopTiers(product);
  const first = tiers[0];
  const best = tiers[tiers.length - 1];
  const { amount, currency } = splitMoney(price);

  if (!price) {
    return (
      <Typography sx={{ fontSize: '0.8rem', fontWeight: 700, color: SHOP.muted }}>{tr('Prix sur demande')}</Typography>
    );
  }

  return (
    <Box>
      <Stack direction="row" alignItems="baseline" spacing={0.5} sx={{ flexWrap: 'wrap', rowGap: 0 }}>
        <Typography
          component="span"
          sx={{
            fontSize: { xs: '1.12rem', sm: '1.2rem' }, fontWeight: 900, letterSpacing: '-0.03em', lineHeight: 1.1,
            color: out ? SHOP.muted : primary,
          }}
        >
          {amount}
        </Typography>
        <Typography component="span" sx={{ fontSize: '0.72rem', fontWeight: 800, color: out ? SHOP.muted : primary }}>
          {currency}
        </Typography>
      </Stack>
      <Typography sx={{ fontSize: '0.68rem', fontWeight: 600, color: SHOP.muted, mt: 0.15 }}>
        {tr('Prix pour 1')} {tr(packagingLabel(product))}
      </Typography>
      {first && (
        <Stack
          direction="row"
          spacing={0.6}
          alignItems="center"
          sx={{
            mt: 0.75, px: 0.9, py: 0.5, borderRadius: '9px',
            bgcolor: alpha('#F59E0B', 0.12), color: '#92400E',
            border: `1px dashed ${alpha('#D97706', 0.45)}`,
          }}
        >
          <Inventory2OutlinedIcon sx={{ fontSize: 14, flexShrink: 0 }} />
          <Typography sx={{ fontSize: '0.68rem', fontWeight: 700, lineHeight: 1.3, minWidth: 0 }}>
            {tiers.length === 1 ? (
              <>{tr('En gros')} : <b>{formatCurrency(first.unit_price)}</b> {tr('dès')} {first.min_qty}</>
            ) : (
              <>{tr('Dès')} {first.min_qty} : <b>{formatCurrency(first.unit_price)}</b> · {tr('jusqu’à')} <b>{formatCurrency(best.unit_price)}</b></>
            )}
          </Typography>
        </Stack>
      )}
    </Box>
  );
}

/* ───────────────────────── Carte produit ───────────────────────── */

const ProductCard = memo(function ProductCard({
  product, index, shop, primary, inCart, onAdd, onOpen, onSetCartQty,
}: {
  product: ShopProduct;
  index: number;
  shop: ShopInfo;
  primary: string;
  inCart: number;
  onAdd: (p: ShopProduct) => void;
  onOpen?: (p: ShopProduct) => void;
  onSetCartQty?: (productId: number, qty: number) => void;
}) {
  const { tr } = useLocale();
  const { ref, visible } = useReveal<HTMLDivElement>();
  const [added, setAdded] = useState(false);
  const out = productStatus(product) === 'out';
  const left = scarcity(product, shop.show_stock);
  const discount = wholesaleDiscount(product);
  const hasVariants = (product.attributes || []).some((a) => a.values.length > 1);
  const optionCount = (product.attributes || []).reduce((n, a) => n + (a.values.length > 1 ? a.values.length : 0), 0);
  const tag = product.category_name || product.brand;
  const tint = productTint(tag || product.name);
  const showStepper = inCart > 0 && !hasVariants && Boolean(onSetCartQty);
  const maxQty = maxOrderQty(product);
  const atMax = inCart >= maxQty;

  const handleAdd = (event: React.MouseEvent) => {
    event.stopPropagation();
    if (out) return;
    if (hasVariants && onOpen) {
      onOpen(product);
      return;
    }
    onAdd(product);
    setAdded(true);
    window.setTimeout(() => setAdded(false), 1200);
  };

  const step = (event: React.MouseEvent, delta: number) => {
    event.stopPropagation();
    onSetCartQty?.(product.id, Math.max(0, inCart + delta));
  };

  return (
    <Box
      ref={ref}
      sx={{
        height: '100%',
        opacity: visible ? 1 : 0,
        transform: visible ? 'none' : 'translateY(26px) scale(.97)',
        transition: `opacity .7s ${SHOP_EASE}, transform .7s ${SHOP_EASE}`,
        transitionDelay: `${(index % 5) * 70}ms`,
      }}
    >
      <ButtonBase
        component="div"
        onClick={() => onOpen?.(product)}
        disableRipple
        sx={{
          width: '100%',
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'stretch',
          textAlign: 'left',
          borderRadius: { xs: '16px', md: '20px' },
          overflow: 'hidden',
          bgcolor: '#fff',
          border: '1px solid',
          borderColor: inCart > 0 ? safeAlpha(primary, 0.55) : SHOP.line,
          boxShadow: inCart > 0
            ? `0 0 0 3px ${safeAlpha(primary, 0.12)}, 0 6px 18px ${alpha(SHOP.ink, 0.06)}`
            : `0 2px 6px ${alpha(SHOP.ink, 0.04)}`,
          cursor: 'pointer',
          transition: `transform .4s ${SHOP_EASE}, box-shadow .4s ${SHOP_EASE}, border-color .3s`,
          '&:focus-visible': { outline: `2px solid ${primary}`, outlineOffset: 3 },
          '&:active': { transform: 'scale(.985)' },
          '@media (hover: hover)': {
            '&:hover': {
              transform: 'translateY(-6px)',
              boxShadow: `0 22px 44px ${alpha(SHOP.ink, 0.12)}, 0 0 0 1px ${safeAlpha(primary, 0.25)}`,
            },
            '&:hover .pv-main': { transform: 'scale(1.07)' },
            '&:hover .pv-alt': { opacity: 1 },
            '&:hover .pc-name': { color: primary },
          },
        }}
      >
        {/* Image */}
        <Box sx={{ position: 'relative' }}>
          <ProductVisual product={product} out={out} primary={primary} />

          {/* Badges */}
          <Stack spacing={0.5} alignItems="flex-start" sx={{ position: 'absolute', top: 8, left: 8, zIndex: 2 }}>
            {out && <Badge tone="dark">{tr('Épuisé')}</Badge>}
            {!out && discount > 0 && (
              <Badge tone="accent" color={primary}>
                {shopTiers(product).length > 1 ? `${tr('Jusqu’à')} -${discount}%` : `-${discount}% ${tr('en gros')}`}
              </Badge>
            )}
            {!out && left != null && <Badge tone="warn">{left === 1 ? tr('Dernier article') : `${tr('Plus que')} ${left}`}</Badge>}
          </Stack>

          {inCart > 0 && (
            <Box
              key={inCart}
              sx={{
                position: 'absolute', top: 8, right: 8, zIndex: 2,
                display: 'flex', alignItems: 'center', gap: 0.4,
                px: 0.9, height: 24, borderRadius: 999, bgcolor: '#16A34A', color: '#fff',
                fontSize: '0.68rem', fontWeight: 800, boxShadow: `0 4px 12px ${alpha('#16A34A', 0.4)}`,
                animation: `${pop} .4s ${SHOP_EASE}`,
              }}
            >
              <CheckIcon sx={{ fontSize: 13 }} /> {inCart} {tr('au panier')}
            </Box>
          )}
        </Box>

        {/* Contenu */}
        <Box sx={{ p: { xs: 1.25, sm: 1.5 }, pt: { xs: 1.1, sm: 1.25 }, display: 'flex', flexDirection: 'column', flex: 1, gap: 0.75 }}>
          {tag ? (
            <Box
              component="span"
              sx={{
                alignSelf: 'flex-start', maxWidth: '100%', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
                px: 0.8, py: 0.2, borderRadius: '6px', bgcolor: tint.bg, color: tint.ink,
                fontSize: '0.62rem', fontWeight: 800, letterSpacing: '0.06em', textTransform: 'uppercase',
              }}
            >
              {tag}
            </Box>
          ) : null}

          <Typography
            className="pc-name"
            title={product.name}
            sx={{
              fontSize: { xs: '0.86rem', sm: '0.92rem' },
              fontWeight: 700,
              lineHeight: 1.3,
              color: SHOP.ink,
              transition: 'color .25s',
              display: '-webkit-box',
              WebkitLineClamp: 2,
              WebkitBoxOrient: 'vertical',
              overflow: 'hidden',
              minHeight: '2.6em',
            }}
          >
            {product.name}
          </Typography>

          {hasVariants && optionCount > 0 && (
            <Typography sx={{ fontSize: '0.7rem', color: SHOP.muted, fontWeight: 600, mt: -0.25 }}>
              {optionCount} {tr('options disponibles')}
            </Typography>
          )}

          <Box sx={{ flex: 1 }} />

          {shop.show_prices && (
            <Box sx={{ pt: 0.75, borderTop: '1px dashed', borderColor: SHOP.line }}>
              <PriceBlock product={product} primary={primary} out={out} />
            </Box>
          )}

          {/* Action */}
          {out ? (
            <Box
              sx={{
                mt: 0.25, height: 40, borderRadius: '11px', display: 'grid', placeItems: 'center',
                bgcolor: SHOP.ice, color: SHOP.muted, fontSize: '0.78rem', fontWeight: 700,
              }}
            >
              {tr('Indisponible')}
            </Box>
          ) : showStepper ? (
            <Stack
              direction="row"
              alignItems="center"
              onClick={(e) => e.stopPropagation()}
              sx={{
                mt: 0.25, height: 40, borderRadius: '11px', overflow: 'hidden',
                bgcolor: safeAlpha(primary, 0.1), border: `1.5px solid ${safeAlpha(primary, 0.4)}`,
              }}
            >
              <IconButton size="small" onClick={(e) => step(e, -1)} aria-label={tr('Retirer un')} sx={{ borderRadius: 0, height: '100%', width: 40, color: primary }}>
                <RemoveIcon sx={{ fontSize: 18 }} />
              </IconButton>
              <QtyInput
                value={inCart}
                onChange={(q) => onSetCartQty?.(product.id, q)}
                max={Number.isFinite(maxQty) ? Math.max(1, maxQty) : undefined}
                ariaLabel={`${tr('Quantité')} ${product.name}`}
                sx={{ flex: 1, justifyContent: 'center', fontWeight: 900, color: primary, fontSize: '0.95rem' }}
              />
              <IconButton size="small" disabled={atMax} onClick={(e) => step(e, 1)} aria-label={atMax ? tr('Stock maximum atteint') : tr('Ajouter un')} sx={{ borderRadius: 0, height: '100%', width: 40, color: '#fff', bgcolor: primary, '&:hover': { bgcolor: primary, filter: 'brightness(1.1)' }, '&.Mui-disabled': { bgcolor: alpha(SHOP.ink, 0.12), color: alpha(SHOP.ink, 0.35) } }}>
                <AddIcon sx={{ fontSize: 18 }} />
              </IconButton>
            </Stack>
          ) : (
            <ButtonBase
              onClick={handleAdd}
              sx={{
                mt: 0.25, height: 40, borderRadius: '11px', gap: 0.75, width: '100%',
                fontSize: { xs: '0.78rem', sm: '0.82rem' }, fontWeight: 800, color: '#fff',
                overflow: 'hidden', position: 'relative',
                bgcolor: added ? '#16A34A' : primary,
                boxShadow: `0 6px 16px ${added ? alpha('#16A34A', 0.35) : safeAlpha(primary, 0.3)}`,
                animation: added ? `${ring} .7s ease-out` : 'none',
                transition: `background-color .25s, transform .2s ${SHOP_EASE}, box-shadow .25s`,
                '&:active': { transform: 'scale(.95)' },
                '&::after': {
                  content: '""', position: 'absolute', top: 0, bottom: 0, left: 0, width: '35%',
                  background: 'linear-gradient(90deg, transparent, rgba(255,255,255,.35), transparent)',
                  transform: 'translateX(-120%) skewX(-18deg)',
                },
                '@media (hover: hover)': {
                  '&:hover': { bgcolor: added ? '#16A34A' : BRAND },
                  '&:hover::after': { animation: `${shine} .8s ${SHOP_EASE}` },
                },
              }}
            >
              {added ? (
                <><CheckIcon sx={{ fontSize: 18, animation: `${pop} .35s ${SHOP_EASE}` }} />{tr('Ajouté')}</>
              ) : hasVariants ? (
                <><TuneIcon sx={{ fontSize: 17 }} />{tr('Choisir')}</>
              ) : (
                <><AddShoppingCartRoundedIcon sx={{ fontSize: 17 }} />{tr('Ajouter')}</>
              )}
            </ButtonBase>
          )}
        </Box>
      </ButtonBase>
    </Box>
  );
});

function Badge({ children, tone, color }: { children: React.ReactNode; tone: 'dark' | 'warn' | 'accent'; color?: string }) {
  const styles = {
    dark: { bgcolor: brandAlpha(0.88), color: '#fff' },
    warn: { bgcolor: '#F97316', color: '#fff', boxShadow: `0 4px 12px ${alpha('#F97316', 0.35)}` },
    accent: { bgcolor: color || SHOP.primary, color: '#fff' },
  }[tone];
  return (
    <Box
      sx={{
        px: 0.9, py: 0.3, borderRadius: '7px', fontSize: '0.66rem', fontWeight: 800,
        letterSpacing: '0.01em', lineHeight: 1.45, whiteSpace: 'nowrap', ...styles,
      }}
    >
      {children}
    </Box>
  );
}

/* ───────────────────────── Catégories ───────────────────────── */

function CategoryRail({
  categories, products, categoryId, onChange, primary,
}: {
  categories: Array<{ id: number; name: string }>;
  products: ShopProduct[];
  categoryId: number | '';
  onChange: (id: number | '') => void;
  primary: string;
}) {
  const { tr } = useLocale();
  // Une photo représentative par catégorie (mémorisée pour rester stable quand on filtre).
  const covers = useRef<Record<number, string>>({});
  for (const p of products) {
    if (p.category_id && p.image && !covers.current[p.category_id]) covers.current[p.category_id] = p.image;
  }
  const [broken, setBroken] = useState<Record<number, true>>({});

  // Fonction de rendu (pas un composant) : évite de remonter les puces — et rejouer l'animation — à chaque clic.
  const renderChip = (id: number | '', label: string, i: number, image?: string) => {
    const active = categoryId === id;
    if (id !== '' && broken[id]) image = undefined;
    const tint = productTint(label);
    return (
      <ButtonBase
        key={id === '' ? 'all' : id}
        onClick={() => onChange(id)}
        sx={{
          flexShrink: 0, height: 46, pl: 0.6, pr: 1.75, gap: 1, borderRadius: 999,
          bgcolor: active ? primary : '#fff',
          color: active ? '#fff' : SHOP.ink,
          border: '1px solid', borderColor: active ? primary : SHOP.line,
          boxShadow: active ? `0 10px 22px ${safeAlpha(primary, 0.35)}` : `0 2px 6px ${alpha(SHOP.ink, 0.04)}`,
          fontWeight: 800, fontSize: '0.82rem', whiteSpace: 'nowrap',
          transition: `all .35s ${SHOP_EASE}`,
          opacity: 0,
          animation: `${chipIn} .5s ${SHOP_EASE} ${Math.min(i, 10) * 45}ms forwards`,
          '&:hover': { transform: 'translateY(-2px)', borderColor: active ? primary : safeAlpha(primary, 0.45) },
        }}
      >
        <Box
          sx={{
            width: 34, height: 34, borderRadius: '50%', overflow: 'hidden', flexShrink: 0,
            display: 'grid', placeItems: 'center',
            bgcolor: id === '' ? (active ? alpha('#fff', 0.22) : safeAlpha(primary, 0.12)) : (active ? alpha('#fff', 0.22) : tint.bg),
          }}
        >
          {id === '' ? (
            <GridViewRoundedIcon sx={{ fontSize: 18, color: active ? '#fff' : primary }} />
          ) : image ? (
            <Box component="img" src={shopImageUrl(image)} alt="" loading="lazy" onError={() => setBroken((b) => ({ ...b, [id as number]: true }))} sx={{ width: '100%', height: '100%', objectFit: 'cover' }} />
          ) : (
            <Typography sx={{ fontWeight: 900, color: active ? '#fff' : tint.ink, fontSize: '0.72rem' }}>{initials(label)}</Typography>
          )}
        </Box>
        {label}
      </ButtonBase>
    );
  };

  return (
    <Box sx={{ position: 'relative', mx: { xs: -2, sm: 0 } }}>
      <Box
        sx={{
          display: 'flex', gap: 1, overflowX: 'auto', py: 1, px: { xs: 2, sm: 0.25 },
          scrollbarWidth: 'none', '&::-webkit-scrollbar': { display: 'none' },
          maskImage: { xs: 'linear-gradient(90deg, transparent 0, #000 16px, #000 calc(100% - 28px), transparent)', sm: 'none' },
        }}
      >
        {renderChip('', tr('Tout voir'), 0)}
        {categories.map((c, i) => renderChip(c.id, tr(c.name), i + 1, covers.current[c.id]))}
      </Box>
    </Box>
  );
}

/* ───────────────────────── Sélection du moment ───────────────────────── */

function FeaturedStrip({
  products, shop, primary, onOpen,
}: { products: ShopProduct[]; shop: ShopInfo; primary: string; onOpen?: (p: ShopProduct) => void }) {
  const { tr } = useLocale();
  const scroller = useRef<HTMLDivElement>(null);
  const { ref, visible } = useReveal<HTMLDivElement>();
  const [paused, setPaused] = useState(false);
  const drag = useRef<{ x: number; left: number; moved: boolean } | null>(null);
  const suppressClick = useRef(false);
  const scrollBy = (dir: number) => scroller.current?.scrollBy({ left: dir * scroller.current.clientWidth * 0.8, behavior: 'smooth' });

  /* Avance d'une carte toutes les 3 s ; revient au début en fin de liste. */
  useEffect(() => {
    if (paused || !visible || products.length < 2) return undefined;
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (reduce) return undefined;
    const id = window.setInterval(() => {
      const el = scroller.current;
      if (!el || document.hidden) return;
      const card = el.firstElementChild as HTMLElement | null;
      const gap = parseFloat(getComputedStyle(el).columnGap || '0') || 0;
      const stepPx = card ? card.offsetWidth + gap : el.clientWidth * 0.8;
      const atEnd = el.scrollLeft + el.clientWidth >= el.scrollWidth - 8;
      el.scrollTo({ left: atEnd ? 0 : el.scrollLeft + stepPx, behavior: 'smooth' });
    }, GALLERY_AUTOPLAY_MS);
    return () => window.clearInterval(id);
  }, [paused, visible, products.length]);

  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType !== 'mouse' || e.button !== 0 || !scroller.current) return;
    drag.current = { x: e.clientX, left: scroller.current.scrollLeft, moved: false };
  };
  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const el = scroller.current;
    const d = drag.current;
    if (!el || !d) return;
    const dx = e.clientX - d.x;
    if (!d.moved && Math.abs(dx) > 6) {
      d.moved = true;
      el.style.scrollSnapType = 'none';
      el.style.cursor = 'grabbing';
      el.setPointerCapture(e.pointerId);
    }
    if (d.moved) el.scrollLeft = d.left - dx;
  };
  const endDrag = () => {
    const el = scroller.current;
    const d = drag.current;
    drag.current = null;
    if (!el || !d?.moved) return;
    suppressClick.current = true;
    window.setTimeout(() => { suppressClick.current = false; }, 0);
    el.style.cursor = '';
    // Réactive l'aimantation : le navigateur recale sur la carte la plus proche.
    el.style.scrollSnapType = '';
  };

  return (
    <Box
      ref={ref}
      sx={{
        position: 'relative', overflow: 'hidden', isolation: 'isolate',
        mb: { xs: 3.5, md: 5 }, mx: { xs: -2, sm: 0 },
        borderRadius: { xs: 0, sm: '28px' },
        px: { xs: 2, sm: 3, md: 4 }, py: { xs: 2.5, md: 3.5 },
        color: '#fff',
        background: `linear-gradient(120deg, ${BRAND} 0%, ${primary} 55%, ${BRAND} 100%)`,
        backgroundSize: '220% 220%',
        animation: `${gradientPan} 14s ease infinite`,
        opacity: visible ? 1 : 0, transform: visible ? 'none' : 'translateY(24px)',
        transition: `opacity .8s ${SHOP_EASE}, transform .8s ${SHOP_EASE}`,
      }}
    >
      {/* Halos décoratifs */}
      <Box aria-hidden sx={{ position: 'absolute', zIndex: -1, width: 320, height: 320, borderRadius: '50%', top: -140, right: -60, background: `radial-gradient(circle, ${alpha('#fff', 0.22)} 0, transparent 70%)` }} />
      <Box aria-hidden sx={{ position: 'absolute', zIndex: -1, width: 260, height: 260, borderRadius: '50%', bottom: -150, left: -40, background: `radial-gradient(circle, ${alpha('#fff', 0.14)} 0, transparent 70%)` }} />

      <Stack direction="row" alignItems="flex-end" justifyContent="space-between" sx={{ mb: 2 }}>
        <Box>
          <Stack direction="row" spacing={0.75} alignItems="center" sx={{ mb: 0.4 }}>
            <AutoAwesomeIcon sx={{ fontSize: 16, color: '#FDE68A' }} />
            <Typography sx={{ fontSize: '0.72rem', fontWeight: 800, letterSpacing: '0.12em', textTransform: 'uppercase', color: '#FDE68A' }}>{tr('À la une')}</Typography>
          </Stack>
          <Typography component="h2" sx={{ fontSize: { xs: '1.3rem', md: '1.65rem' }, fontWeight: 900, letterSpacing: '-0.03em' }}>
            {tr('Sélection du moment')}
          </Typography>
        </Box>
        <Stack direction="row" spacing={1} sx={{ display: { xs: 'none', md: 'flex' } }}>
          {[-1, 1].map((d) => (
            <IconButton
              key={d}
              onClick={() => scrollBy(d)}
              aria-label={d < 0 ? tr('Précédent') : tr('Suivant')}
              sx={{ width: 42, height: 42, color: '#fff', bgcolor: alpha('#fff', 0.14), border: `1px solid ${alpha('#fff', 0.3)}`, '&:hover': { bgcolor: '#fff', color: SHOP.ink } }}
            >
              {d < 0 ? <ChevronLeftIcon /> : <ChevronRightIcon />}
            </IconButton>
          ))}
        </Stack>
      </Stack>

      <Box
        ref={scroller}
        onMouseEnter={() => setPaused(true)}
        onMouseLeave={() => { setPaused(false); endDrag(); }}
        onTouchStart={() => setPaused(true)}
        onTouchEnd={() => window.setTimeout(() => setPaused(false), GALLERY_AUTOPLAY_MS)}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
        onClickCapture={(e) => {
          if (suppressClick.current) {
            e.preventDefault();
            e.stopPropagation();
          }
        }}
        onDragStart={(e) => e.preventDefault()}
        sx={{
          cursor: { md: 'grab' }, userSelect: 'none',
          display: 'grid', gridAutoFlow: 'column', gridAutoColumns: { xs: '58%', sm: '34%', md: 'calc((100% - 60px) / 4)' },
          gap: { xs: 1.5, md: 2.5 }, overflowX: 'auto', scrollSnapType: 'x mandatory', pb: 0.5,
          mx: { xs: -2, sm: 0 }, px: { xs: 2, sm: 0 }, scrollPaddingLeft: { xs: 16, sm: 0 },
          scrollbarWidth: 'none', '&::-webkit-scrollbar': { display: 'none' },
        }}
      >
        {products.map((p, i) => {
          const price = unitPrice(p, 1);
          return (
            <ButtonBase
              key={p.id}
              onClick={() => onOpen?.(p)}
              disableRipple
              sx={{
                scrollSnapAlign: 'start', position: 'relative', borderRadius: '20px', overflow: 'hidden', display: 'block', textAlign: 'left',
                bgcolor: '#fff', color: SHOP.ink,
                boxShadow: `0 14px 34px ${alpha('#000', 0.22)}`,
                opacity: visible ? 1 : 0, transform: visible ? 'none' : 'translateX(30px)',
                transition: `opacity .6s ${SHOP_EASE} ${150 + i * 80}ms, transform .6s ${SHOP_EASE} ${150 + i * 80}ms`,
                '&:hover .pv-main': { transform: 'scale(1.07)' },
              }}
            >
              <ProductVisual product={p} out={false} hoverSwap={false} primary={primary} />
              {shop.show_prices && price > 0 && (
                <Box
                  sx={{
                    position: 'absolute', top: 10, right: 10, px: 1.1, py: 0.45, borderRadius: 999,
                    bgcolor: '#fff', color: primary, fontWeight: 900, fontSize: '0.8rem',
                    boxShadow: `0 6px 16px ${alpha('#000', 0.18)}`,
                  }}
                >
                  {formatCurrency(price)}
                </Box>
              )}
              <Box sx={{ px: 1.5, py: 1.25 }}>
                <Typography noWrap sx={{ fontWeight: 800, fontSize: '0.9rem' }}>{p.name}</Typography>
                <Typography noWrap sx={{ fontSize: '0.72rem', color: SHOP.muted, fontWeight: 600 }}>
                  {p.category_name || p.brand || tr('Voir le produit')}
                </Typography>
              </Box>
            </ButtonBase>
          );
        })}
      </Box>
    </Box>
  );
}

/* ───────────────────────── Squelette ───────────────────────── */

export function ShopCatalogSkeleton() {
  return (
    <Box sx={GRID_SX}>
      {Array.from({ length: 10 }).map((_, i) => (
        <Box key={i} sx={{ bgcolor: '#fff', borderRadius: '18px', overflow: 'hidden', border: '1px solid', borderColor: SHOP.line }}>
          <Skeleton variant="rectangular" animation="wave" sx={{ aspectRatio: '1 / 1', height: 'auto' }} />
          <Box sx={{ p: 1.5 }}>
            <Skeleton width="35%" height={14} />
            <Skeleton width="90%" />
            <Skeleton width="50%" height={30} />
            <Skeleton variant="rounded" height={40} sx={{ mt: 1, borderRadius: '11px' }} />
          </Box>
        </Box>
      ))}
    </Box>
  );
}

/* ───────────────────────── Catalogue ───────────────────────── */

export default function ShopCatalog({
  shop, products, categories, categoryId, onCategoryChange, onAddToCart, onOpenProduct,
  cartQtys, onSetCartQty, loading, search,
}: Props) {
  const { tr, version } = useLocale();
  void version;
  const primary = shopPrimary(shop.primary_color);
  const [sort, setSort] = useState<SortKey>('relevance');

  const sorted = useMemo(() => {
    const list = [...products];
    const p = (x: ShopProduct) => Number(x.price || 0);
    if (sort === 'price_asc') list.sort((a, b) => p(a) - p(b));
    else if (sort === 'price_desc') list.sort((a, b) => p(b) - p(a));
    else if (sort === 'name') list.sort((a, b) => a.name.localeCompare(b.name, 'fr'));
    else list.sort((a, b) => Number(!a.image) - Number(!b.image)); // pertinence : les produits avec photo d'abord
    return list.sort((a, b) => Number(productStatus(a) === 'out') - Number(productStatus(b) === 'out'));
  }, [products, sort]);

  // À la une : d'abord les produits avec photo, complétés par les autres pour remplir le bandeau.
  const featured = useMemo(() => {
    const available = products.filter((p) => productStatus(p) !== 'out');
    const withImg = available.filter((p) => p.image);
    const rest = available.filter((p) => !p.image);
    return [...withImg, ...rest].slice(0, 8);
  }, [products]);
  const showFeatured = !loading && !search && categoryId === '' && featured.length >= 4;
  const activeCategory = categories.find((c) => c.id === categoryId)?.name;
  const hasWholesale = products.some((p) => wholesaleDiscount(p) > 0);

  return (
    <Box id="catalogue" sx={{ scrollMarginTop: 90 }}>
      {categories.length > 0 && (
        <Box sx={{ mb: { xs: 2.5, md: 3.5 } }}>
          <CategoryRail categories={categories} products={products} categoryId={categoryId} onChange={onCategoryChange} primary={primary} />
        </Box>
      )}

      {showFeatured && <FeaturedStrip products={featured} shop={shop} primary={primary} onOpen={onOpenProduct} />}

      {/* En-tête de liste */}
      <Stack
        direction="row"
        alignItems="center"
        justifyContent="space-between"
        spacing={2}
        sx={{ mb: { xs: 1.75, md: 2.5 } }}
      >
        <Stack direction="row" spacing={1.25} alignItems="center" sx={{ minWidth: 0 }}>
          <Box
            sx={{
              width: 6, alignSelf: 'stretch', minHeight: 40, borderRadius: 3, flexShrink: 0,
              background: `linear-gradient(180deg, ${primary}, ${BRAND})`,
            }}
          />
          <Box sx={{ minWidth: 0 }}>
            <Typography component="h2" noWrap sx={{ fontSize: { xs: '1.2rem', md: '1.5rem' }, fontWeight: 900, color: SHOP.ink, letterSpacing: '-0.03em', lineHeight: 1.2 }}>
              {search ? `${tr('Résultats pour')} « ${search} »` : activeCategory ? tr(activeCategory) : tr('Tous nos produits')}
            </Typography>
            <Stack direction="row" spacing={0.75} alignItems="center" sx={{ mt: 0.3 }}>
              <Box
                sx={{
                  px: 0.9, py: 0.1, borderRadius: 999, bgcolor: safeAlpha(primary, 0.12), color: primary,
                  fontSize: '0.72rem', fontWeight: 800,
                }}
              >
                {loading ? '…' : `${products.length} ${products.length > 1 ? tr('articles') : tr('article')}`}
              </Box>
              {hasWholesale && (
                <Stack direction="row" spacing={0.4} alignItems="center" sx={{ color: '#B45309', display: { xs: 'none', sm: 'flex' } }}>
                  <LocalOfferRoundedIcon sx={{ fontSize: 14 }} />
                  <Typography sx={{ fontSize: '0.72rem', fontWeight: 700 }}>{tr('Prix de gros disponibles')}</Typography>
                </Stack>
              )}
            </Stack>
          </Box>
        </Stack>
        <Select
          size="small"
          value={sort}
          onChange={(e) => setSort(e.target.value as SortKey)}
          variant="outlined"
          renderValue={(v) => (
            <Stack direction="row" spacing={0.75} alignItems="center">
              <TuneIcon sx={{ fontSize: 16, color: primary }} />
              <span>{{ relevance: tr('Trier'), price_asc: tr('Prix ↑'), price_desc: tr('Prix ↓'), name: tr('A → Z') }[v as SortKey]}</span>
            </Stack>
          )}
          sx={{
            flexShrink: 0, height: 40, borderRadius: '12px', bgcolor: '#fff', fontSize: '0.82rem', fontWeight: 800,
            boxShadow: `0 2px 6px ${alpha(SHOP.ink, 0.05)}`,
            '& fieldset': { borderColor: SHOP.line },
            '& .MuiSelect-select': { py: 0.5, pl: 1.5 },
          }}
        >
          <MenuItem value="relevance">{tr('Pertinence')}</MenuItem>
          <MenuItem value="price_asc">{tr('Prix croissant')}</MenuItem>
          <MenuItem value="price_desc">{tr('Prix décroissant')}</MenuItem>
          <MenuItem value="name">{tr('Nom A → Z')}</MenuItem>
        </Select>
      </Stack>

      {loading ? (
        <ShopCatalogSkeleton />
      ) : sorted.length === 0 ? (
        <Box sx={{ textAlign: 'center', py: 9, px: 2, bgcolor: '#fff', borderRadius: '20px', border: '1px dashed', borderColor: SHOP.line }}>
          <Box sx={{ width: 72, height: 72, borderRadius: '50%', bgcolor: safeAlpha(primary, 0.1), display: 'grid', placeItems: 'center', mx: 'auto', mb: 2 }}>
            <SearchOffIcon sx={{ fontSize: 34, color: primary }} />
          </Box>
          <Typography sx={{ fontWeight: 800, color: SHOP.ink, fontSize: '1.05rem' }}>
            {search ? tr('Aucun résultat') : tr('Aucun produit pour le moment')}
          </Typography>
          <Typography sx={{ fontSize: '0.88rem', color: SHOP.muted, mt: 0.5 }}>
            {search
              ? tr('Essayez un autre mot-clé ou parcourez toutes les catégories.')
              : tr('Revenez bientôt, le vendeur ajoute ses articles.')}
          </Typography>
          {categoryId !== '' && (
            <ButtonBase
              onClick={() => onCategoryChange('')}
              sx={{ mt: 2.5, px: 2.5, height: 42, borderRadius: '12px', bgcolor: primary, color: '#fff', fontWeight: 700, fontSize: '0.85rem' }}
            >
              {tr('Voir tous les produits')}
            </ButtonBase>
          )}
        </Box>
      ) : (
        <>
          <Box sx={GRID_SX}>
            {sorted.map((p, index) => (
              <ProductCard
                key={p.id}
                product={p}
                index={index}
                shop={shop}
                primary={primary}
                inCart={cartQtys?.[p.id] || 0}
                onAdd={(prod) => onAddToCart(prod, 1)}
                onOpen={onOpenProduct}
                onSetCartQty={onSetCartQty}
              />
            ))}
          </Box>
          {sorted.length > 6 && (
            <Stack direction="row" spacing={1} alignItems="center" justifyContent="center" sx={{ mt: 4, color: SHOP.muted }}>
              <BoltRoundedIcon sx={{ fontSize: 18, color: primary }} />
              <Typography sx={{ fontSize: '0.82rem', fontWeight: 600 }}>
                {tr('Touchez un produit pour voir les détails et les options')}
              </Typography>
            </Stack>
          )}
        </>
      )}
    </Box>
  );
}
