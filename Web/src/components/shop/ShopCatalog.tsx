import { memo, useMemo, useState } from 'react';
import {
  Box, ButtonBase, IconButton, MenuItem, Select, Skeleton, Stack, Typography, alpha, keyframes,
} from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import CheckIcon from '@mui/icons-material/Check';
import ImageOutlinedIcon from '@mui/icons-material/ImageOutlined';
import SearchOffIcon from '@mui/icons-material/SearchOff';
import type { ShopInfo, ShopProduct } from '../../api/shop';
import { formatCurrency } from '../../utils/format';
import { shopImageUrl, unitPrice } from './utils';
import { SHOP, SHOP_EASE, safeAlpha, shopPlaceholderBg, shopPrimary } from './shopTheme';
import { useLocale } from '../../locale/useLocale';

const cardIn = keyframes`
  from { opacity: 0; transform: translateY(14px) scale(.985); }
  to { opacity: 1; transform: translateY(0) scale(1); }
`;

const pop = keyframes`
  0% { transform: scale(.6); opacity: 0; }
  60% { transform: scale(1.15); opacity: 1; }
  100% { transform: scale(1); }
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

export function productStatus(p: ShopProduct): 'out' | 'low' | 'ok' {
  if (p.in_stock === false || p.stock_status === 'out_of_stock') return 'out';
  if (p.stock_available != null && p.stock_available <= 0 && !p.stock_status) return 'out';
  if (p.stock_status === 'low') return 'low';
  if (
    !p.stock_status
    && p.stock_available != null
    && p.min_stock != null
    && p.min_stock > 0
    && p.stock_available <= p.min_stock
  ) return 'low';
  return 'ok';
}

const GRID_SX = {
  display: 'grid',
  gridTemplateColumns: {
    xs: 'repeat(2, minmax(0, 1fr))',
    sm: 'repeat(3, minmax(0, 1fr))',
    md: 'repeat(5, minmax(0, 1fr))',
    lg: 'repeat(6, minmax(0, 1fr))',
  },
  gap: { xs: 1.25, sm: 1.75, md: 2 },
} as const;

const ProductCard = memo(function ProductCard({
  product, index, showPrices, primary, onAdd, onOpen,
}: {
  product: ShopProduct;
  index: number;
  showPrices: boolean;
  primary: string;
  onAdd: (p: ShopProduct) => void;
  onOpen?: (p: ShopProduct) => void;
}) {
  const { tr } = useLocale();
  const [added, setAdded] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState(false);
  const status = productStatus(product);
  const out = status === 'out';
  const price = unitPrice(product, 1);
  const wholesale = Number(product.wholesale_price || 0);
  const img = failed ? undefined : shopImageUrl(product.image);
  const hasVariants = (product.attributes || []).some((a) => a.values.length > 1);

  const handleAdd = (event: React.MouseEvent) => {
    event.stopPropagation();
    if (out) return;
    // Un produit avec variantes demande un choix (taille, couleur…) : on ouvre la fiche.
    if (hasVariants && onOpen) {
      onOpen(product);
      return;
    }
    onAdd(product);
    setAdded(true);
    window.setTimeout(() => setAdded(false), 1200);
  };

  return (
    <Box
      sx={{
        opacity: 0,
        animation: `${cardIn} .5s ${SHOP_EASE} forwards`,
        animationDelay: `${Math.min(index, 14) * 35}ms`,
      }}
    >
      <ButtonBase
        component="div"
        onClick={() => onOpen?.(product)}
        sx={{
          width: '100%',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'stretch',
          textAlign: 'left',
          borderRadius: '14px',
          bgcolor: '#fff',
          overflow: 'hidden',
          border: '1px solid',
          borderColor: SHOP.line,
          transition: `transform .3s ${SHOP_EASE}, box-shadow .3s ${SHOP_EASE}, border-color .3s`,
          '@media (hover: hover)': {
            '&:hover': {
              transform: 'translateY(-3px)',
              borderColor: safeAlpha(primary, 0.3),
              boxShadow: `0 14px 30px ${alpha(SHOP.ink, 0.09)}`,
            },
            '&:hover .shop-card-img': { transform: 'scale(1.045)' },
          },
        }}
      >
        <Box
          sx={{
            position: 'relative',
            aspectRatio: '1 / 1',
            overflow: 'hidden',
            background: img ? '#F1F4F6' : shopPlaceholderBg(primary),
          }}
        >
          {img ? (
            <>
              {!loaded && (
                <Skeleton variant="rectangular" animation="wave" sx={{ position: 'absolute', inset: 0, height: '100%', transform: 'none' }} />
              )}
              <Box
                component="img"
                className="shop-card-img"
                src={img}
                alt={product.name}
                loading="lazy"
                decoding="async"
                onLoad={() => setLoaded(true)}
                onError={() => setFailed(true)}
                sx={{
                  width: '100%',
                  height: '100%',
                  objectFit: 'cover',
                  display: 'block',
                  opacity: loaded ? 1 : 0,
                  transition: `opacity .4s, transform .6s ${SHOP_EASE}`,
                  filter: out ? 'grayscale(.7)' : 'none',
                }}
              />
            </>
          ) : (
            <Box sx={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center', color: safeAlpha(primary, 0.45) }}>
              <ImageOutlinedIcon sx={{ fontSize: 34 }} />
            </Box>
          )}

          {(out || status === 'low' || wholesale > 0) && (
            <Box
              sx={{
                position: 'absolute',
                top: 8,
                left: 8,
                px: 0.9,
                py: 0.3,
                borderRadius: '6px',
                fontSize: '0.66rem',
                fontWeight: 800,
                letterSpacing: '0.02em',
                lineHeight: 1.4,
                ...(out
                  ? { bgcolor: alpha(SHOP.ink, 0.82), color: '#fff' }
                  : status === 'low'
                    ? { bgcolor: '#FFF4E5', color: '#B45309' }
                    : { bgcolor: '#FFF7CC', color: '#6B5900' }),
              }}
            >
              {out ? tr('Épuisé') : status === 'low' ? tr('Derniers articles') : tr('Prix de gros')}
            </Box>
          )}

          {!out && (
            <IconButton
              onClick={handleAdd}
              aria-label={tr('Ajouter au panier')}
              sx={{
                position: 'absolute',
                right: 8,
                bottom: 8,
                width: 36,
                height: 36,
                bgcolor: added ? '#16A34A' : '#fff',
                color: added ? '#fff' : SHOP.ink,
                boxShadow: `0 4px 14px ${alpha(SHOP.ink, 0.18)}`,
                transition: `background-color .25s, color .25s, transform .2s ${SHOP_EASE}`,
                '&:hover': { bgcolor: added ? '#16A34A' : primary, color: '#fff', transform: 'scale(1.08)' },
                '&:active': { transform: 'scale(.92)' },
              }}
            >
              {added
                ? <CheckIcon sx={{ fontSize: 19, animation: `${pop} .35s ${SHOP_EASE}` }} />
                : <AddIcon sx={{ fontSize: 21 }} />}
            </IconButton>
          )}
        </Box>

        <Box sx={{ px: { xs: 1.25, sm: 1.5 }, pt: 1.1, pb: 1.4 }}>
          <Typography
            title={product.name}
            sx={{
              fontSize: { xs: '0.8rem', sm: '0.85rem' },
              fontWeight: 600,
              lineHeight: 1.35,
              color: SHOP.ink,
              display: '-webkit-box',
              WebkitLineClamp: 2,
              WebkitBoxOrient: 'vertical',
              overflow: 'hidden',
              minHeight: '2.7em',
            }}
          >
            {product.name}
          </Typography>
          {showPrices && (
            <Stack direction="row" alignItems="baseline" spacing={0.75} sx={{ mt: 0.5, minWidth: 0 }}>
              <Typography sx={{ fontSize: { xs: '0.92rem', sm: '1rem' }, fontWeight: 800, color: SHOP.ink, letterSpacing: '-0.01em', whiteSpace: 'nowrap' }}>
                {formatCurrency(price)}
              </Typography>
              {wholesale > 0 && (
                <Typography noWrap sx={{ fontSize: '0.7rem', color: SHOP.muted, fontWeight: 600 }}>
                  {formatCurrency(wholesale)} {tr('dès')} {Number(product.wholesale_min_qty || 10)}
                </Typography>
              )}
            </Stack>
          )}
        </Box>
      </ButtonBase>
    </Box>
  );
});

export function ShopCatalogSkeleton() {
  return (
    <Box sx={GRID_SX}>
      {Array.from({ length: 12 }).map((_, i) => (
        <Box key={i} sx={{ borderRadius: '14px', overflow: 'hidden', bgcolor: '#fff', border: '1px solid', borderColor: SHOP.line }}>
          <Skeleton variant="rectangular" animation="wave" sx={{ aspectRatio: '1 / 1', height: 'auto' }} />
          <Box sx={{ p: 1.5 }}>
            <Skeleton width="90%" />
            <Skeleton width="55%" />
            <Skeleton width="40%" height={26} />
          </Box>
        </Box>
      ))}
    </Box>
  );
}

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
    // Les produits épuisés passent en fin de liste.
    return list.sort((a, b) => Number(productStatus(a) === 'out') - Number(productStatus(b) === 'out'));
  }, [products, sort]);

  const pill = (active: boolean) => ({
    flexShrink: 0,
    height: 34,
    px: 1.75,
    borderRadius: 999,
    fontSize: '0.8rem',
    fontWeight: 700,
    whiteSpace: 'nowrap',
    border: '1px solid',
    transition: 'background-color .2s, color .2s, border-color .2s',
    ...(active
      ? { bgcolor: SHOP.ink, color: '#fff', borderColor: SHOP.ink }
      : { bgcolor: '#fff', color: SHOP.ink, borderColor: SHOP.line, '&:hover': { borderColor: alpha(SHOP.ink, 0.35) } }),
  });

  return (
    <>
      <Stack
        direction={{ xs: 'column', sm: 'row' }}
        spacing={1.25}
        alignItems={{ sm: 'center' }}
        justifyContent="space-between"
        sx={{ mb: 2 }}
      >
        {categories.length > 0 ? (
          <Box
            sx={{
              display: 'flex',
              gap: 0.75,
              overflowX: 'auto',
              pb: 0.25,
              scrollbarWidth: 'none',
              '&::-webkit-scrollbar': { display: 'none' },
              maskImage: { sm: 'linear-gradient(90deg, #000 92%, transparent)' },
              minWidth: 0,
            }}
          >
            <ButtonBase onClick={() => onCategoryChange('')} sx={pill(categoryId === '')}>
              {tr('Tout')}
            </ButtonBase>
            {categories.map((c) => (
              <ButtonBase key={c.id} onClick={() => onCategoryChange(c.id)} sx={pill(categoryId === c.id)}>
                {tr(c.name)}
              </ButtonBase>
            ))}
          </Box>
        ) : <Box />}

        <Stack direction="row" spacing={1} alignItems="center" justifyContent="space-between" sx={{ flexShrink: 0 }}>
          <Typography sx={{ fontSize: '0.78rem', color: SHOP.muted, fontWeight: 600 }}>
            {loading ? '…' : `${products.length} ${products.length > 1 ? tr('produits') : tr('produit')}`}
          </Typography>
          <Select
            size="small"
            value={sort}
            onChange={(e) => setSort(e.target.value as SortKey)}
            variant="outlined"
            sx={{
              height: 34,
              borderRadius: 999,
              bgcolor: '#fff',
              fontSize: '0.8rem',
              fontWeight: 600,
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
      </Stack>

      {loading ? (
        <ShopCatalogSkeleton />
      ) : sorted.length === 0 ? (
        <Box sx={{ textAlign: 'center', py: 8, px: 2, bgcolor: '#fff', borderRadius: '14px', border: '1px dashed', borderColor: SHOP.line }}>
          <SearchOffIcon sx={{ fontSize: 44, color: alpha(SHOP.ink, 0.25), mb: 1 }} />
          <Typography sx={{ fontWeight: 700, color: SHOP.ink }}>
            {search ? tr('Aucun résultat') : tr('Aucun produit pour le moment')}
          </Typography>
          <Typography sx={{ fontSize: '0.85rem', color: SHOP.muted, mt: 0.5 }}>
            {search
              ? tr('Essayez un autre mot-clé ou parcourez toutes les catégories.')
              : tr('Revenez bientôt, le vendeur ajoute ses articles.')}
          </Typography>
          {categoryId !== '' && (
            <ButtonBase onClick={() => onCategoryChange('')} sx={{ ...pill(true), mt: 2 }}>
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
              showPrices={shop.show_prices}
              primary={primary}
              onAdd={(prod) => onAddToCart(prod, 1)}
              onOpen={onOpenProduct}
            />
          ))}
        </Box>
      )}
    </>
  );
}
