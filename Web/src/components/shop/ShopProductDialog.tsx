import { useEffect, useRef, useState } from 'react';
import {
  Box,
  Button,
  ButtonBase,
  Dialog,
  IconButton,
  Stack,
  Tooltip,
  Typography,
  alpha,
  useMediaQuery,
  useTheme,
} from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import CloseIcon from '@mui/icons-material/Close';
import ShareIcon from '@mui/icons-material/IosShare';
import RemoveIcon from '@mui/icons-material/Remove';
import ChevronLeftIcon from '@mui/icons-material/ChevronLeft';
import ChevronRightIcon from '@mui/icons-material/ChevronRight';
import LocalOfferOutlinedIcon from '@mui/icons-material/LocalOfferOutlined';
import ShoppingBagOutlinedIcon from '@mui/icons-material/ShoppingBagOutlined';
import type { ShopInfo, ShopProduct } from '../../api/shop';
import { formatCurrency, formatNumber } from '../../utils/format';
import QtyInput from '../QtyInput';
import { useLocale } from '../../locale/useLocale';
import {
  GALLERY_AUTOPLAY_MS, maxOrderQty, shareShopProduct, shopImageUrl, shopTiers, unitPrice,
} from './utils';
import { tierProgress } from '../../utils/pricing';
import {
  BRAND, SHOP, SHOP_EASE, initials, productTint, shopPrimary,
} from './shopTheme';
import { productStatus, scarcity } from './ShopCatalog';
import { SlideUp } from './transitions';


interface Props {
  open: boolean;
  shop: ShopInfo;
  product: ShopProduct | null;
  qty: number;
  /** Quantité de ce produit déjà au panier (limite ce qu'on peut encore ajouter). */
  inCart?: number;
  onQtyChange: (qty: number) => void;
  onAddToCart: (selections?: Record<string, string>) => void;
  onClose: () => void;
}

export default function ShopProductDialog({
  open, shop, product, qty, inCart = 0, onQtyChange, onAddToCart, onClose,
}: Props) {
  const { tr, version } = useLocale();
  void version;
  const theme = useTheme();
  const isPhone = useMediaQuery(theme.breakpoints.down('md'));
  const [shareHint, setShareHint] = useState<'idle' | 'shared' | 'copied'>('idle');
  const [selections, setSelections] = useState<Record<string, string>>({});
  const [activeImage, setActiveImage] = useState(0);
  const [expanded, setExpanded] = useState(false);
  const [brokenImgs, setBrokenImgs] = useState<Record<string, true>>({});
  const [dragX, setDragX] = useState(0);
  const [dragging, setDragging] = useState(false);
  const swipe = useRef<{ x: number; y: number; axis: 'x' | 'y' | null; width: number } | null>(null);
  const primary = shopPrimary(shop.primary_color);
  const galleryCount = product
    ? (product.images && product.images.length ? product.images.length : (product.image ? 1 : 0))
    : 0;

  /* Défilement automatique toutes les 3 s ; repart de zéro après chaque action du client. */
  useEffect(() => {
    if (!open || galleryCount < 2 || dragging) return undefined;
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return undefined;
    const id = window.setTimeout(() => setActiveImage((i) => (i + 1) % galleryCount), GALLERY_AUTOPLAY_MS);
    return () => window.clearTimeout(id);
  }, [open, galleryCount, dragging, activeImage]);

  useEffect(() => {
    if (!product) {
      setSelections({});
      setActiveImage(0);
      return;
    }
    const initial: Record<string, string> = {};
    (product.attributes || []).forEach((attr) => {
      if (attr.values[0]) initial[attr.name] = attr.values[0];
    });
    setSelections(initial);
    setShareHint('idle');
    setActiveImage(0);
    setExpanded(false);
  }, [product?.id, open]);

  if (!product) return null;

  const out = productStatus(product) === 'out';
  const gallery = (product.images && product.images.length
    ? product.images
    : (product.image ? [product.image] : [])
  );
  const safeIndex = Math.min(activeImage, Math.max(gallery.length - 1, 0));
  const tint = productTint(product.category_name || product.name);
  const price = unitPrice(product, qty);
  const retail = Number(product.price || 0);
  const tiers = shopTiers(product);
  const { activeIndex, next: nextTier } = tierProgress(tiers, qty);
  const wholesaleActive = activeIndex >= 0;
  const attributes = product.attributes || [];
  const meta = [product.brand, product.sku].filter(Boolean);
  const description = (product.description || '').trim();
  const longDescription = description.length > 220;
  const stockMax = maxOrderQty(product);
  /** Ce qu'on peut encore ajouter : stock restant moins ce qui est déjà au panier. */
  const maxQty = Math.max(0, stockMax - inCart);
  const full = !out && maxQty <= 0;

  const share = async () => {
    const result = await shareShopProduct(shop, product);
    if (result === 'cancelled') return;
    setShareHint(result);
    window.setTimeout(() => setShareHint('idle'), 1800);
  };

  const step = (delta: number) => onQtyChange(Math.min(maxQty, Math.max(1, qty + delta)));
  const go = (delta: number) => setActiveImage((i) => (i + delta + gallery.length) % gallery.length);

  /* Glisser gauche / droite (doigt ou souris) ; le défilement vertical de la page reste libre. */
  const onSwipeStart = (e: React.PointerEvent<HTMLDivElement>) => {
    if (gallery.length < 2 || (e.pointerType === 'mouse' && e.button !== 0)) return;
    swipe.current = { x: e.clientX, y: e.clientY, axis: null, width: e.currentTarget.clientWidth || 1 };
  };
  const onSwipeMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const sw = swipe.current;
    if (!sw) return;
    const dx = e.clientX - sw.x;
    const dy = e.clientY - sw.y;
    if (!sw.axis) {
      if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
      sw.axis = Math.abs(dx) > Math.abs(dy) ? 'x' : 'y';
      if (sw.axis === 'y') { swipe.current = null; return; }
      e.currentTarget.setPointerCapture(e.pointerId);
      setDragging(true);
    }
    // Résistance aux extrémités pour un rendu naturel
    const atEdge = (safeIndex === 0 && dx > 0) || (safeIndex === gallery.length - 1 && dx < 0);
    setDragX(atEdge ? dx * 0.35 : dx);
  };
  const onSwipeEnd = () => {
    const sw = swipe.current;
    swipe.current = null;
    if (sw?.axis === 'x') {
      const threshold = Math.min(80, sw.width * 0.18);
      if (dragX <= -threshold && safeIndex < gallery.length - 1) setActiveImage(safeIndex + 1);
      else if (dragX >= threshold && safeIndex > 0) setActiveImage(safeIndex - 1);
    }
    setDragX(0);
    setDragging(false);
  };

  return (
    <Dialog
      open={open}
      onClose={onClose}
      fullScreen={isPhone}
      maxWidth="md"
      fullWidth
      TransitionComponent={isPhone ? SlideUp : undefined}
      PaperProps={{
        sx: {
          borderRadius: isPhone ? 0 : '18px',
          overflow: 'hidden',
          boxShadow: `0 30px 80px ${alpha(SHOP.ink, 0.28)}`,
        },
      }}
      slotProps={{ backdrop: { sx: { bgcolor: alpha(SHOP.ink, 0.5), backdropFilter: 'blur(3px)' } } }}
    >
      <IconButton
        onClick={onClose}
        aria-label={tr('Fermer')}
        sx={{
          position: 'absolute',
          top: 12,
          right: 12,
          zIndex: 3,
          width: 38,
          height: 38,
          bgcolor: alpha('#fff', 0.92),
          backdropFilter: 'blur(6px)',
          boxShadow: `0 2px 10px ${alpha(SHOP.ink, 0.15)}`,
          '&:hover': { bgcolor: '#fff' },
        }}
      >
        <CloseIcon sx={{ fontSize: 20 }} />
      </IconButton>

      <Box sx={{ display: 'flex', flexDirection: { xs: 'column', md: 'row' }, height: { xs: '100%', md: 'auto' }, minHeight: 0 }}>
        {/* Visuel */}
        <Box sx={{ flex: { md: '0 0 50%' }, bgcolor: '#F1F4F6', position: 'relative', flexShrink: 0 }}>
          <Box
            sx={{
              position: 'relative',
              aspectRatio: '1 / 1',
              maxHeight: { xs: '52vh', md: 'none' },
              mx: 'auto',
              width: '100%',
              background: gallery.length ? undefined : `radial-gradient(circle at 78% 18%, ${tint.accent} 0, transparent 40%), radial-gradient(circle at 12% 92%, ${tint.accent} 0, transparent 36%), ${tint.bg}`,
              overflow: 'hidden',
            }}
          >
            {gallery.length > 0 ? (
              <Box
                onPointerDown={onSwipeStart}
                onPointerMove={onSwipeMove}
                onPointerUp={onSwipeEnd}
                onPointerCancel={onSwipeEnd}
                onDragStart={(e) => e.preventDefault()}
                sx={{
                  position: 'absolute',
                  inset: 0,
                  display: 'flex',
                  touchAction: 'pan-y',
                  userSelect: 'none',
                  cursor: gallery.length > 1 ? (dragging ? 'grabbing' : 'grab') : 'default',
                  transform: `translate3d(calc(${-safeIndex * 100}% + ${dragX}px), 0, 0)`,
                  transition: dragging ? 'none' : `transform .5s ${SHOP_EASE}`,
                }}
              >
                {gallery.map((src, index) => {
                  const url = shopImageUrl(src);
                  const ok = url && !brokenImgs[url];
                  const near = Math.abs(index - safeIndex) <= 1;
                  return (
                    <Box
                      key={`${src}-${index}`}
                      sx={{
                        flex: '0 0 100%',
                        height: '100%',
                        position: 'relative',
                        background: ok ? undefined : `radial-gradient(circle at 78% 18%, ${tint.accent} 0, transparent 40%), ${tint.bg}`,
                      }}
                    >
                      {ok && (
                        <Box
                          component="img"
                          src={url}
                          alt={index === 0 ? product.name : ''}
                          draggable={false}
                          loading={near ? 'eager' : 'lazy'}
                          onError={() => setBrokenImgs((b) => ({ ...b, [url]: true }))}
                          sx={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block', pointerEvents: 'none' }}
                        />
                      )}
                    </Box>
                  );
                })}
              </Box>
            ) : (
              <Box sx={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center' }}>
                <Box sx={{ width: '42%', aspectRatio: '1', borderRadius: '50%', display: 'grid', placeItems: 'center', bgcolor: 'rgba(255,255,255,.72)', boxShadow: '0 16px 40px rgba(15,27,36,.12)' }}>
                  <Typography sx={{ fontWeight: 800, fontSize: { xs: '2.4rem', md: '3.2rem' }, color: tint.ink, letterSpacing: '-0.03em' }}>{initials(product.name)}</Typography>
                </Box>
              </Box>
            )}
            {gallery.length > 1 && (
              <>
                {[-1, 1].map((d) => (
                  <IconButton
                    key={d}
                    onClick={() => go(d)}
                    aria-label={d < 0 ? tr('Image précédente') : tr('Image suivante')}
                    sx={{
                      position: 'absolute',
                      top: '50%',
                      [d < 0 ? 'left' : 'right']: 10,
                      transform: 'translateY(-50%)',
                      width: 34,
                      height: 34,
                      bgcolor: alpha('#fff', 0.88),
                      '&:hover': { bgcolor: '#fff' },
                    }}
                  >
                    {d < 0 ? <ChevronLeftIcon /> : <ChevronRightIcon />}
                  </IconButton>
                ))}
                <Stack direction="row" spacing={0.6} sx={{ position: 'absolute', bottom: 12, left: 0, right: 0, justifyContent: 'center', pointerEvents: 'none' }}>
                  {gallery.map((_, i) => (
                    <Box
                      key={i}
                      sx={{
                        width: i === safeIndex ? 18 : 6,
                        height: 6,
                        borderRadius: '14px',
                        bgcolor: i === safeIndex ? '#fff' : alpha('#fff', 0.6),
                        transition: `width .3s ${SHOP_EASE}`,
                        boxShadow: '0 1px 3px rgba(0,0,0,.25)',
                      }}
                    />
                  ))}
                </Stack>
              </>
            )}
          </Box>
          {gallery.length > 1 && !isPhone && (
            <Stack direction="row" spacing={1} sx={{ p: 1.5, overflowX: 'auto' }}>
              {gallery.map((src, index) => {
                const thumb = shopImageUrl(src);
                const selected = index === safeIndex;
                return (
                  <ButtonBase
                    key={`${src}-${index}`}
                    onClick={() => setActiveImage(index)}
                    aria-label={tr('Voir l’image')}
                    sx={{
                      width: 58,
                      height: 58,
                      flexShrink: 0,
                      borderRadius: '10px',
                      overflow: 'hidden',
                      outline: `2px solid ${selected ? primary : 'transparent'}`,
                      outlineOffset: 2,
                      opacity: selected ? 1 : 0.7,
                      transition: 'opacity .2s, outline-color .2s',
                      '&:hover': { opacity: 1 },
                    }}
                  >
                    {thumb && <Box component="img" src={thumb} alt="" sx={{ width: '100%', height: '100%', objectFit: 'cover' }} />}
                  </ButtonBase>
                );
              })}
            </Stack>
          )}
        </Box>

        {/* Informations */}
        <Box sx={{ flex: 1, display: 'flex', flexDirection: 'column', minHeight: 0, minWidth: 0 }}>
          <Box sx={{ flex: 1, overflowY: 'auto', px: { xs: 2.25, md: 3.5 }, pt: { xs: 2.25, md: 4 }, pb: 2 }}>
            {(product.category_name || meta.length > 0) && (
              <Typography sx={{ fontSize: '0.72rem', fontWeight: 700, letterSpacing: '0.06em', textTransform: 'uppercase', color: SHOP.muted, mb: 0.75 }}>
                {[product.category_name ? tr(product.category_name) : null, ...meta].filter(Boolean).join(' · ')}
              </Typography>
            )}
            <Typography
              component="h2"
              sx={{ fontWeight: 800, letterSpacing: '-0.02em', lineHeight: 1.25, fontSize: { xs: '1.2rem', md: '1.45rem' }, color: SHOP.ink, pr: { md: 4 } }}
            >
              {product.name}
            </Typography>

            {shop.show_prices && (
              <Stack direction="row" spacing={1} alignItems="baseline" sx={{ mt: 1.25 }}>
                <Typography sx={{ fontSize: { xs: '1.35rem', md: '1.6rem' }, fontWeight: 800, letterSpacing: '-0.02em', color: SHOP.ink }}>
                  {formatCurrency(price)}
                </Typography>
                {wholesaleActive && retail > price && (
                  <Typography sx={{ fontSize: '0.95rem', color: SHOP.muted, textDecoration: 'line-through' }}>
                    {formatCurrency(retail)}
                  </Typography>
                )}
              </Stack>
            )}

            {shop.show_prices && tiers.length > 0 && (
              <Box
                sx={{
                  mt: 1.5,
                  p: 1.25,
                  borderRadius: '14px',
                  border: '1px solid',
                  borderColor: wholesaleActive ? alpha('#16A34A', 0.3) : SHOP.line,
                  bgcolor: wholesaleActive ? alpha('#16A34A', 0.05) : '#FAFBFC',
                  transition: 'all .3s',
                }}
              >
                <Stack direction="row" spacing={0.75} alignItems="center" sx={{ mb: 1, color: wholesaleActive ? '#15803D' : SHOP.ink }}>
                  <LocalOfferOutlinedIcon sx={{ fontSize: 17 }} />
                  <Typography sx={{ fontSize: '0.8rem', fontWeight: 800 }}>
                    {tiers.length > 1 ? tr('Prix dégressifs : plus vous prenez, moins c’est cher') : tr('Prix de gros')}
                  </Typography>
                </Stack>
                <Box
                  sx={{
                    display: 'grid',
                    gridTemplateColumns: `repeat(${Math.min(tiers.length + 1, 3)}, minmax(0, 1fr))`,
                    '@media (min-width: 420px)': { gridTemplateColumns: `repeat(${tiers.length + 1}, minmax(0, 1fr))` },
                    gap: 0.75,
                  }}
                >
                  {[{ min_qty: 1, unit_price: retail }, ...tiers].map((tier, i) => {
                    const current = i === activeIndex + 1;
                    const pct = i > 0 && retail > 0 ? Math.round((1 - tier.unit_price / retail) * 100) : 0;
                    return (
                      <ButtonBase
                        key={tier.min_qty}
                        disabled={out}
                        onClick={() => onQtyChange(Math.min(maxQty, Math.max(tier.min_qty, 1)))}
                        aria-label={`${tr('Choisir')} ${tier.min_qty}`}
                        sx={{
                          flexDirection: 'column',
                          py: 0.75,
                          px: 0.5,
                          borderRadius: '10px',
                          border: '1.5px solid',
                          borderColor: current ? (i === 0 ? SHOP.ink : '#16A34A') : 'transparent',
                          bgcolor: current ? '#fff' : alpha(SHOP.ink, 0.03),
                          boxShadow: current ? `0 4px 12px ${alpha(SHOP.ink, 0.08)}` : 'none',
                          transition: 'all .2s',
                          '&:hover': { bgcolor: '#fff' },
                        }}
                      >
                        <Typography sx={{ fontSize: '0.66rem', fontWeight: 700, color: SHOP.muted, lineHeight: 1.2 }}>
                          {i === 0 ? `1 ${tr('pièce')}` : `${tr('Dès')} ${formatNumber(tier.min_qty)}`}
                        </Typography>
                        <Typography sx={{ fontSize: '0.84rem', fontWeight: 800, color: i === 0 ? SHOP.ink : '#15803D', lineHeight: 1.3, whiteSpace: 'nowrap' }}>
                          {formatCurrency(tier.unit_price)}
                        </Typography>
                        {pct > 0 && (
                          <Typography sx={{ fontSize: '0.62rem', fontWeight: 800, color: '#16A34A' }}>-{pct}%</Typography>
                        )}
                      </ButtonBase>
                    );
                  })}
                </Box>
                {!out && (
                  <Typography sx={{ mt: 1, fontSize: '0.76rem', fontWeight: 600, color: nextTier ? '#92400E' : '#15803D' }}>
                    {nextTier
                      ? `${tr('Ajoutez encore')} ${formatNumber(nextTier.min_qty - qty)} ${tr('pour payer')} ${formatCurrency(nextTier.unit_price)} ${tr('l’unité')}`
                      : `${tr('Meilleur prix appliqué')} · ${tr('vous économisez')} ${formatCurrency((retail - price) * qty)}`}
                  </Typography>
                )}
              </Box>
            )}

            {attributes.map((attr) => (
              <Box key={attr.name} sx={{ mt: 2.25 }}>
                <Typography sx={{ fontSize: '0.82rem', fontWeight: 700, color: SHOP.ink, mb: 0.9 }}>
                  {tr(attr.name)}
                  {selections[attr.name] && (
                    <Box component="span" sx={{ color: SHOP.muted, fontWeight: 500 }}> : {selections[attr.name]}</Box>
                  )}
                </Typography>
                <Stack direction="row" spacing={0.75} useFlexGap flexWrap="wrap">
                  {attr.values.map((value) => {
                    const selected = selections[attr.name] === value;
                    return (
                      <ButtonBase
                        key={`${attr.name}-${value}`}
                        onClick={() => setSelections((prev) => ({ ...prev, [attr.name]: value }))}
                        sx={{
                          minWidth: 44,
                          height: 38,
                          px: 1.5,
                          borderRadius: '10px',
                          fontSize: '0.82rem',
                          fontWeight: 600,
                          border: '1.5px solid',
                          borderColor: selected ? BRAND : SHOP.line,
                          bgcolor: selected ? BRAND : '#fff',
                          color: selected ? '#fff' : SHOP.ink,
                          transition: 'all .18s',
                          '&:hover': { borderColor: BRAND },
                        }}
                      >
                        {value}
                      </ButtonBase>
                    );
                  })}
                </Stack>
              </Box>
            ))}

            {description && (
              <Box sx={{ mt: 2.5 }}>
                <Typography
                  sx={{
                    fontSize: '0.88rem',
                    lineHeight: 1.65,
                    color: alpha(SHOP.ink, 0.78),
                    whiteSpace: 'pre-line',
                    ...(longDescription && !expanded
                      ? { display: '-webkit-box', WebkitLineClamp: 4, WebkitBoxOrient: 'vertical', overflow: 'hidden' }
                      : {}),
                  }}
                >
                  {description}
                </Typography>
                {longDescription && (
                  <ButtonBase onClick={() => setExpanded((v) => !v)} sx={{ mt: 0.5, fontSize: '0.82rem', fontWeight: 700, color: primary }}>
                    {expanded ? tr('Voir moins') : tr('Voir plus')}
                  </ButtonBase>
                )}
              </Box>
            )}

            {(() => {
              const left = scarcity(product, shop.show_stock);
              const color = out ? '#DC2626' : left != null ? '#EA580C' : '#16A34A';
              const label = out
                ? tr('Épuisé')
                : left != null
                  ? (left === 1 ? tr('Dernier article disponible') : `${tr('Plus que')} ${left} ${tr('en stock')}`)
                  : shop.show_stock && product.stock_available != null
                    ? `${tr('En stock')} · ${formatNumber(product.stock_available)}`
                    : tr('En stock');
              return (
                <Stack direction="row" spacing={0.75} alignItems="center" sx={{ mt: 2 }}>
                  <Box sx={{ width: 8, height: 8, borderRadius: '50%', bgcolor: color, boxShadow: `0 0 0 3px ${color}22` }} />
                  <Typography sx={{ fontSize: '0.82rem', color: out ? '#B91C1C' : left != null ? '#C2410C' : '#15803D', fontWeight: 700 }}>
                    {label}
                  </Typography>
                </Stack>
              );
            })()}
          </Box>

          {/* Barre d'action */}
          <Box
            sx={{
              borderTop: '1px solid',
              borderColor: SHOP.line,
              px: { xs: 2.25, md: 3.5 },
              py: 1.75,
              pb: { xs: 'calc(14px + env(safe-area-inset-bottom))', md: 2.5 },
              bgcolor: '#fff',
            }}
          >
            <Stack direction="row" spacing={1.25} alignItems="center">
              <Stack
                direction="row"
                alignItems="center"
                sx={{ height: 48, borderRadius: 999, border: '1.5px solid', borderColor: SHOP.line, flexShrink: 0 }}
              >
                <IconButton disabled={out || qty <= 1} onClick={() => step(-1)} aria-label={tr('Moins')} sx={{ width: 44, height: 44 }}>
                  <RemoveIcon sx={{ fontSize: 18 }} />
                </IconButton>
                <QtyInput
                  value={qty}
                  onChange={onQtyChange}
                  max={Number.isFinite(maxQty) ? Math.max(1, maxQty) : undefined}
                  disabled={out || full}
                  ariaLabel={tr('Quantité')}
                  sx={{ fontWeight: 800, fontSize: '0.95rem' }}
                />
                <IconButton disabled={out || full || qty >= maxQty} onClick={() => step(1)} aria-label={tr('Plus')} sx={{ width: 44, height: 44 }}>
                  <AddIcon sx={{ fontSize: 18 }} />
                </IconButton>
              </Stack>
              <Button
                variant="contained"
                disableElevation
                disabled={out || full}
                onClick={() => onAddToCart(selections)}
                startIcon={<ShoppingBagOutlinedIcon />}
                sx={{
                  flex: 1,
                  height: 48,
                  borderRadius: 999,
                  textTransform: 'none',
                  fontWeight: 800,
                  fontSize: '0.92rem',
                  whiteSpace: 'nowrap',
                  background: primary,
                  boxShadow: 'none',
                  transition: `transform .15s ${SHOP_EASE}, filter .2s`,
                  '&:hover': { background: primary, boxShadow: 'none', filter: 'brightness(0.93)' },
                  '&:active': { transform: 'scale(.98)' },
                }}
              >
                {out
                  ? tr('Épuisé')
                  : full
                    ? tr('Stock maximum au panier')
                  : shop.show_prices && !isPhone
                    ? `${tr('Ajouter')} · ${formatCurrency(price * qty)}`
                    : tr('Ajouter au panier')}
              </Button>
              <Tooltip title={shareHint === 'copied' ? tr('Lien copié') : tr('Partager')}>
                <IconButton
                  onClick={() => void share()}
                  aria-label={tr('Partager')}
                  sx={{
                    width: 48,
                    height: 48,
                    border: '1.5px solid',
                    borderColor: shareHint !== 'idle' ? '#16A34A' : SHOP.line,
                    color: shareHint !== 'idle' ? '#16A34A' : SHOP.ink,
                    flexShrink: 0,
                  }}
                >
                  <ShareIcon sx={{ fontSize: 19 }} />
                </IconButton>
              </Tooltip>
            </Stack>
          </Box>
        </Box>
      </Box>
    </Dialog>
  );
}
