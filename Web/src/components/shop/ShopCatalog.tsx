import { memo, useMemo, useRef, useState } from 'react';
import {
  Box, ButtonBase, IconButton, MenuItem, Select, Skeleton, Stack, Typography, alpha, keyframes,
} from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import CheckIcon from '@mui/icons-material/Check';
import ShoppingBagOutlinedIcon from '@mui/icons-material/ShoppingBagOutlined';
import ChevronLeftIcon from '@mui/icons-material/ChevronLeft';
import ChevronRightIcon from '@mui/icons-material/ChevronRight';
import SearchOffIcon from '@mui/icons-material/SearchOff';
import TuneIcon from '@mui/icons-material/Tune';
import AutoAwesomeIcon from '@mui/icons-material/AutoAwesome';
import GridViewRoundedIcon from '@mui/icons-material/GridViewRounded';
import type { ShopInfo, ShopProduct } from '../../api/shop';
import { formatCurrency } from '../../utils/format';
import { shopImageUrl, unitPrice } from './utils';
import { SHOP, SHOP_EASE, initials, productTint, safeAlpha, shopPrimary } from './shopTheme';
import { useReveal } from './useReveal';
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

export function wholesaleDiscount(p: ShopProduct): number {
  const retail = Number(p.price || 0);
  const wholesale = Number(p.wholesale_price || 0);
  if (!retail || !wholesale || wholesale >= retail) return 0;
  return Math.round((1 - wholesale / retail) * 100);
}

const GRID_SX = {
  display: 'grid',
  gridTemplateColumns: {
    xs: 'repeat(2, minmax(0, 1fr))',
    sm: 'repeat(3, minmax(0, 1fr))',
    md: 'repeat(4, minmax(0, 1fr))',
    lg: 'repeat(5, minmax(0, 1fr))',
  },
  columnGap: { xs: 1.5, sm: 2, md: 2.5 },
  rowGap: { xs: 2.5, md: 3.5 },
} as const;

/* ───────────────────────── Visuel produit ───────────────────────── */

function ProductVisual({
  product, out, hoverSwap = true, rounded = '16px',
}: { product: ShopProduct; out: boolean; hoverSwap?: boolean; rounded?: string }) {
  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState(false);
  const img = failed ? undefined : shopImageUrl(product.image);
  const alt = hoverSwap && product.images && product.images.length > 1 ? shopImageUrl(product.images[1]) : undefined;
  const tint = productTint(product.category_name || product.name);

  return (
    <Box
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
              component="img"
              className="pv-alt"
              src={alt}
              alt=""
              loading="lazy"
              sx={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover', opacity: 0, transition: `opacity .5s ${SHOP_EASE}` }}
            />
          )}
        </>
      ) : (
        <Box
          className="pv-main"
          sx={{
            position: 'absolute', inset: 0, display: 'grid', placeItems: 'center',
            transition: `transform .9s ${SHOP_EASE}`,
            filter: out ? 'grayscale(.9) opacity(.6)' : 'none',
            background: `radial-gradient(circle at 78% 18%, ${tint.accent} 0, transparent 38%), radial-gradient(circle at 12% 92%, ${alpha(tint.accent, 0.8)} 0, transparent 34%), ${tint.bg}`,
          }}
        >
          <Box
            sx={{
              width: '46%', aspectRatio: '1', borderRadius: '50%', display: 'grid', placeItems: 'center',
              bgcolor: alpha('#fff', 0.7), backdropFilter: 'blur(4px)',
              boxShadow: `0 10px 30px ${alpha(tint.ink, 0.12)}, inset 0 0 0 1px ${alpha('#fff', 0.9)}`,
            }}
          >
            <Typography sx={{ fontWeight: 800, fontSize: { xs: '1.35rem', sm: '1.6rem', md: '1.75rem' }, color: tint.ink, letterSpacing: '-0.03em' }}>
              {initials(product.name)}
            </Typography>
          </Box>
        </Box>
      )}
    </Box>
  );
}

/* ───────────────────────── Carte produit ───────────────────────── */

const ProductCard = memo(function ProductCard({
  product, index, shop, primary, onAdd, onOpen,
}: {
  product: ShopProduct;
  index: number;
  shop: ShopInfo;
  primary: string;
  onAdd: (p: ShopProduct) => void;
  onOpen?: (p: ShopProduct) => void;
}) {
  const { tr } = useLocale();
  const { ref, visible } = useReveal<HTMLDivElement>();
  const [added, setAdded] = useState(false);
  const out = productStatus(product) === 'out';
  const left = scarcity(product, shop.show_stock);
  const price = unitPrice(product, 1);
  const wholesale = Number(product.wholesale_price || 0);
  const discount = wholesaleDiscount(product);
  const hasVariants = (product.attributes || []).some((a) => a.values.length > 1);
  const colorCount = (product.attributes || []).reduce((n, a) => n + (a.values.length > 1 ? a.values.length : 0), 0);

  const handleAdd = (event: React.MouseEvent) => {
    event.stopPropagation();
    if (out) return;
    if (hasVariants && onOpen) {
      onOpen(product);
      return;
    }
    onAdd(product);
    setAdded(true);
    window.setTimeout(() => setAdded(false), 1400);
  };

  return (
    <Box
      ref={ref}
      sx={{
        opacity: visible ? 1 : 0,
        transform: visible ? 'none' : 'translateY(22px)',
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
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'stretch',
          textAlign: 'left',
          borderRadius: '18px',
          cursor: 'pointer',
          '&:focus-visible': { outline: `2px solid ${primary}`, outlineOffset: 3 },
          '@media (hover: hover)': {
            '&:hover .pv-main': { transform: 'scale(1.06)' },
            '&:hover .pv-alt': { opacity: 1 },
            '&:hover .pc-cta': { opacity: 1, transform: 'translateY(0)' },
            '&:hover .pc-frame': { boxShadow: `0 18px 40px ${alpha(SHOP.ink, 0.12)}` },
            '&:hover .pc-name': { color: primary },
          },
        }}
      >
        {/* Image */}
        <Box
          className="pc-frame"
          sx={{ position: 'relative', borderRadius: '16px', transition: `box-shadow .45s ${SHOP_EASE}`, boxShadow: `0 1px 2px ${alpha(SHOP.ink, 0.06)}` }}
        >
          <ProductVisual product={product} out={out} />

          {/* Badges */}
          <Stack spacing={0.5} alignItems="flex-start" sx={{ position: 'absolute', top: 10, left: 10, zIndex: 2 }}>
            {out && <Badge tone="dark">{tr('Épuisé')}</Badge>}
            {!out && discount > 0 && <Badge tone="accent" color={primary}>-{discount}% {tr('en gros')}</Badge>}
            {!out && left != null && <Badge tone="warn">{left === 1 ? tr('Dernier article') : `${tr('Plus que')} ${left}`}</Badge>}
          </Stack>

          {/* Desktop : barre « Ajouter » qui glisse au survol */}
          {!out && (
            <Box
              className="pc-cta"
              sx={{
                display: { xs: 'none', md: 'block' },
                position: 'absolute', left: 10, right: 10, bottom: 10, zIndex: 2,
                opacity: 0, transform: 'translateY(12px)',
                transition: `opacity .35s ${SHOP_EASE}, transform .35s ${SHOP_EASE}`,
              }}
            >
              <ButtonBase
                onClick={handleAdd}
                sx={{
                  width: '100%', height: 42, borderRadius: '12px', gap: 0.75,
                  fontSize: '0.82rem', fontWeight: 700, color: '#fff', overflow: 'hidden', position: 'relative',
                  bgcolor: added ? '#16A34A' : alpha(SHOP.ink, 0.88),
                  backdropFilter: 'blur(8px)',
                  transition: 'background-color .25s',
                  '&:hover': { bgcolor: added ? '#16A34A' : primary },
                  '&:hover::after': {
                    content: '""', position: 'absolute', top: 0, bottom: 0, width: '30%',
                    background: 'linear-gradient(90deg, transparent, rgba(255,255,255,.35), transparent)',
                    animation: `${shine} .8s ${SHOP_EASE}`,
                  },
                }}
              >
                {added ? (
                  <><CheckIcon sx={{ fontSize: 18, animation: `${pop} .35s ${SHOP_EASE}` }} />{tr('Ajouté')}</>
                ) : hasVariants ? (
                  <><TuneIcon sx={{ fontSize: 17 }} />{tr('Choisir une option')}</>
                ) : (
                  <><ShoppingBagOutlinedIcon sx={{ fontSize: 17 }} />{tr('Ajouter au panier')}</>
                )}
              </ButtonBase>
            </Box>
          )}

          {/* Mobile : bouton rond */}
          {!out && (
            <IconButton
              onClick={handleAdd}
              aria-label={tr('Ajouter au panier')}
              sx={{
                display: { xs: 'inline-flex', md: 'none' },
                position: 'absolute', right: 8, bottom: 8, zIndex: 2,
                width: 38, height: 38,
                bgcolor: added ? '#16A34A' : '#fff',
                color: added ? '#fff' : SHOP.ink,
                boxShadow: `0 6px 16px ${alpha(SHOP.ink, 0.2)}`,
                transition: `background-color .25s, color .25s, transform .2s ${SHOP_EASE}`,
                '&:hover': { bgcolor: added ? '#16A34A' : '#fff' },
                '&:active': { transform: 'scale(.88)' },
              }}
            >
              {added
                ? <CheckIcon sx={{ fontSize: 19, animation: `${pop} .35s ${SHOP_EASE}` }} />
                : <AddIcon sx={{ fontSize: 22 }} />}
            </IconButton>
          )}
        </Box>

        {/* Texte */}
        <Box sx={{ px: 0.5, pt: 1.4 }}>
          <Typography noWrap sx={{ fontSize: '0.66rem', fontWeight: 700, letterSpacing: '0.08em', textTransform: 'uppercase', color: SHOP.muted, mb: 0.35, minHeight: '1.5em' }}>
            {product.brand || product.category_name || ' '}
          </Typography>
          <Typography
            className="pc-name"
            title={product.name}
            sx={{
              fontSize: { xs: '0.86rem', sm: '0.9rem' },
              fontWeight: 600,
              lineHeight: 1.35,
              color: SHOP.ink,
              transition: 'color .25s',
              display: '-webkit-box',
              WebkitLineClamp: 2,
              WebkitBoxOrient: 'vertical',
              overflow: 'hidden',
              minHeight: '2.7em',
            }}
          >
            {product.name}
          </Typography>
          {shop.show_prices && (
            <Box sx={{ mt: 0.6 }}>
              <Typography sx={{ fontSize: { xs: '1rem', sm: '1.06rem' }, fontWeight: 800, color: out ? SHOP.muted : SHOP.ink, letterSpacing: '-0.02em' }}>
                {formatCurrency(price)}
              </Typography>
              {wholesale > 0 && (
                <Typography noWrap sx={{ fontSize: '0.72rem', fontWeight: 600, color: safeAlpha(primary, 1), mt: 0.15 }}>
                  {formatCurrency(wholesale)} {tr('dès')} {Number(product.wholesale_min_qty || 10)} {tr('pcs')}
                </Typography>
              )}
            </Box>
          )}
          {hasVariants && colorCount > 0 && (
            <Typography sx={{ fontSize: '0.72rem', color: SHOP.muted, mt: 0.4 }}>
              {colorCount} {tr('options disponibles')}
            </Typography>
          )}
        </Box>
      </ButtonBase>
    </Box>
  );
});

function Badge({ children, tone, color }: { children: React.ReactNode; tone: 'dark' | 'warn' | 'accent'; color?: string }) {
  const styles = {
    dark: { bgcolor: alpha(SHOP.ink, 0.86), color: '#fff' },
    warn: { bgcolor: '#FFFFFF', color: '#C2410C', boxShadow: `0 2px 8px ${alpha(SHOP.ink, 0.1)}` },
    accent: { bgcolor: color || SHOP.primary, color: '#fff' },
  }[tone];
  return (
    <Box
      sx={{
        px: 1, py: 0.35, borderRadius: '8px', fontSize: '0.68rem', fontWeight: 800,
        letterSpacing: '0.01em', lineHeight: 1.45, whiteSpace: 'nowrap', ...styles,
      }}
    >
      {children}
    </Box>
  );
}

/* ───────────────────────── Catégories illustrées ───────────────────────── */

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
  const Tile = ({ id, label, image }: { id: number | ''; label: string; image?: string }) => {
    const active = categoryId === id;
    if (id !== '' && broken[id]) image = undefined;
    const tint = productTint(label);
    return (
      <ButtonBase
        onClick={() => onChange(id)}
        sx={{
          flexDirection: 'column', gap: 0.9, flexShrink: 0, width: { xs: 72, md: 86 }, borderRadius: '14px', py: 0.5,
          '&:hover .cr-circle': { transform: 'translateY(-3px)' },
        }}
      >
        <Box
          className="cr-circle"
          sx={{
            width: { xs: 62, md: 72 }, height: { xs: 62, md: 72 }, borderRadius: '50%', overflow: 'hidden',
            display: 'grid', placeItems: 'center',
            bgcolor: id === '' ? SHOP.ink : tint.bg,
            boxShadow: active ? `0 0 0 2px #fff, 0 0 0 4px ${primary}` : `0 0 0 1px ${SHOP.line}`,
            transition: `transform .35s ${SHOP_EASE}, box-shadow .3s`,
          }}
        >
          {id === '' ? (
            <GridViewRoundedIcon sx={{ color: '#fff', fontSize: 26 }} />
          ) : image ? (
            <Box component="img" src={shopImageUrl(image)} alt="" loading="lazy" onError={() => setBroken((b) => ({ ...b, [id as number]: true }))} sx={{ width: '100%', height: '100%', objectFit: 'cover' }} />
          ) : (
            <Typography sx={{ fontWeight: 800, color: tint.ink, fontSize: '1.05rem' }}>{initials(label)}</Typography>
          )}
        </Box>
        <Typography
          sx={{
            fontSize: '0.74rem', fontWeight: active ? 800 : 600, color: active ? SHOP.ink : SHOP.muted,
            textAlign: 'center', lineHeight: 1.2, width: '100%',
            display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden',
          }}
        >
          {label}
        </Typography>
      </ButtonBase>
    );
  };

  return (
    <Box
      sx={{
        display: 'flex', gap: { xs: 1, md: 1.5 }, overflowX: 'auto', pb: 1, mx: { xs: -2, sm: 0 }, px: { xs: 2, sm: 0 },
        scrollbarWidth: 'none', '&::-webkit-scrollbar': { display: 'none' },
      }}
    >
      <Tile id="" label={tr('Tout voir')} />
      {categories.map((c) => <Tile key={c.id} id={c.id} label={tr(c.name)} image={covers.current[c.id]} />)}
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
  const scrollBy = (dir: number) => scroller.current?.scrollBy({ left: dir * scroller.current.clientWidth * 0.8, behavior: 'smooth' });

  return (
    <Box ref={ref} sx={{ mb: { xs: 4, md: 5 }, opacity: visible ? 1 : 0, transform: visible ? 'none' : 'translateY(20px)', transition: `all .8s ${SHOP_EASE}` }}>
      <Stack direction="row" alignItems="flex-end" justifyContent="space-between" sx={{ mb: 1.75 }}>
        <Box>
          <Stack direction="row" spacing={0.75} alignItems="center" sx={{ color: primary, mb: 0.3 }}>
            <AutoAwesomeIcon sx={{ fontSize: 16 }} />
            <Typography sx={{ fontSize: '0.72rem', fontWeight: 800, letterSpacing: '0.1em', textTransform: 'uppercase' }}>{tr('À la une')}</Typography>
          </Stack>
          <Typography component="h2" sx={{ fontSize: { xs: '1.25rem', md: '1.5rem' }, fontWeight: 800, color: SHOP.ink, letterSpacing: '-0.025em' }}>
            {tr('Sélection du moment')}
          </Typography>
        </Box>
        <Stack direction="row" spacing={1} sx={{ display: { xs: 'none', md: 'flex' } }}>
          {[-1, 1].map((d) => (
            <IconButton
              key={d}
              onClick={() => scrollBy(d)}
              aria-label={d < 0 ? tr('Précédent') : tr('Suivant')}
              sx={{ width: 40, height: 40, border: '1px solid', borderColor: SHOP.line, bgcolor: '#fff', '&:hover': { bgcolor: SHOP.ink, color: '#fff', borderColor: SHOP.ink } }}
            >
              {d < 0 ? <ChevronLeftIcon /> : <ChevronRightIcon />}
            </IconButton>
          ))}
        </Stack>
      </Stack>
      <Box
        ref={scroller}
        sx={{
          display: 'grid', gridAutoFlow: 'column', gridAutoColumns: { xs: '62%', sm: '36%', md: 'calc((100% - 60px) / 4)' },
          gap: { xs: 1.5, md: 2.5 }, overflowX: 'auto', scrollSnapType: 'x mandatory', pb: 0.5,
          mx: { xs: -2, sm: 0 }, px: { xs: 2, sm: 0 }, scrollPaddingLeft: { xs: 16, sm: 0 },
          scrollbarWidth: 'none', '&::-webkit-scrollbar': { display: 'none' },
        }}
      >
        {products.map((p) => (
          <ButtonBase
            key={p.id}
            onClick={() => onOpen?.(p)}
            disableRipple
            sx={{
              scrollSnapAlign: 'start', position: 'relative', borderRadius: '20px', overflow: 'hidden', display: 'block', textAlign: 'left',
              '&:hover .pv-main': { transform: 'scale(1.07)' },
            }}
          >
            <ProductVisual product={p} out={false} hoverSwap={false} rounded="20px" />
            <Box
              sx={{
                position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column', justifyContent: 'flex-end', p: 1.75,
                background: `linear-gradient(180deg, transparent 45%, ${alpha('#000', 0.72)} 100%)`, color: '#fff',
              }}
            >
              <Typography sx={{ fontWeight: 700, fontSize: '0.92rem', lineHeight: 1.3, display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>
                {p.name}
              </Typography>
              {shop.show_prices && (
                <Typography sx={{ fontWeight: 800, fontSize: '1rem', mt: 0.25 }}>{formatCurrency(unitPrice(p, 1))}</Typography>
              )}
            </Box>
          </ButtonBase>
        ))}
      </Box>
    </Box>
  );
}

/* ───────────────────────── Squelette ───────────────────────── */

export function ShopCatalogSkeleton() {
  return (
    <Box sx={GRID_SX}>
      {Array.from({ length: 10 }).map((_, i) => (
        <Box key={i}>
          <Skeleton variant="rectangular" animation="wave" sx={{ aspectRatio: '1 / 1', height: 'auto', borderRadius: '16px' }} />
          <Box sx={{ pt: 1.4, px: 0.5 }}>
            <Skeleton width="35%" height={14} />
            <Skeleton width="90%" />
            <Skeleton width="45%" height={28} />
          </Box>
        </Box>
      ))}
    </Box>
  );
}

/* ───────────────────────── Catalogue ───────────────────────── */

export default function ShopCatalog({
  shop, products, categories, categoryId, onCategoryChange, onAddToCart, onOpenProduct, loading, search,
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

  const featured = useMemo(
    () => products.filter((p) => p.image && productStatus(p) !== 'out').slice(0, 10),
    [products],
  );
  const showFeatured = !loading && !search && categoryId === '' && featured.length >= 4;
  const activeCategory = categories.find((c) => c.id === categoryId)?.name;

  return (
    <Box id="catalogue" sx={{ scrollMarginTop: 90 }}>
      {categories.length > 0 && (
        <Box sx={{ mb: { xs: 3, md: 4 } }}>
          <CategoryRail categories={categories} products={products} categoryId={categoryId} onChange={onCategoryChange} primary={primary} />
        </Box>
      )}

      {showFeatured && <FeaturedStrip products={featured} shop={shop} primary={primary} onOpen={onOpenProduct} />}

      <Stack
        direction="row"
        alignItems="flex-end"
        justifyContent="space-between"
        spacing={2}
        sx={{ mb: { xs: 2, md: 2.5 }, pb: 1.5, borderBottom: '1px solid', borderColor: SHOP.line }}
      >
        <Box sx={{ minWidth: 0 }}>
          <Typography component="h2" noWrap sx={{ fontSize: { xs: '1.25rem', md: '1.5rem' }, fontWeight: 800, color: SHOP.ink, letterSpacing: '-0.025em' }}>
            {search ? `${tr('Résultats pour')} « ${search} »` : activeCategory ? tr(activeCategory) : tr('Tous nos produits')}
          </Typography>
          <Typography sx={{ fontSize: '0.8rem', color: SHOP.muted, fontWeight: 500, mt: 0.25 }}>
            {loading ? '…' : `${products.length} ${products.length > 1 ? tr('articles') : tr('article')}`}
          </Typography>
        </Box>
        <Select
          size="small"
          value={sort}
          onChange={(e) => setSort(e.target.value as SortKey)}
          variant="outlined"
          renderValue={(v) => (
            <Stack direction="row" spacing={0.75} alignItems="center">
              <TuneIcon sx={{ fontSize: 16 }} />
              <span>{{ relevance: tr('Trier'), price_asc: tr('Prix ↑'), price_desc: tr('Prix ↓'), name: tr('A → Z') }[v as SortKey]}</span>
            </Stack>
          )}
          sx={{
            flexShrink: 0, height: 38, borderRadius: '12px', bgcolor: '#fff', fontSize: '0.82rem', fontWeight: 700,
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
          <Box sx={{ width: 72, height: 72, borderRadius: '50%', bgcolor: SHOP.ice, display: 'grid', placeItems: 'center', mx: 'auto', mb: 2 }}>
            <SearchOffIcon sx={{ fontSize: 34, color: alpha(SHOP.ink, 0.35) }} />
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
              sx={{ mt: 2.5, px: 2.5, height: 42, borderRadius: '12px', bgcolor: SHOP.ink, color: '#fff', fontWeight: 700, fontSize: '0.85rem' }}
            >
              {tr('Voir tous les produits')}
            </ButtonBase>
          )}
        </Box>
      ) : (
        <Box sx={GRID_SX}>
          {sorted.map((p, index) => (
            <ProductCard
              key={p.id}
              product={p}
              index={index}
              shop={shop}
              primary={primary}
              onAdd={(prod) => onAddToCart(prod, 1)}
              onOpen={onOpenProduct}
            />
          ))}
        </Box>
      )}
    </Box>
  );
}
