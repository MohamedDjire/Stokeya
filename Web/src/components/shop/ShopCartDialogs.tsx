import {
  Alert, Avatar, Badge, Box, Button, ButtonBase, CircularProgress, Collapse, Dialog, DialogContent, Drawer,
  Fab, IconButton, Slide, Stack, TextField, Typography, alpha, keyframes, useMediaQuery, useTheme, Zoom,
} from '@mui/material';
import CloseIcon from '@mui/icons-material/Close';
import AddIcon from '@mui/icons-material/Add';
import RemoveIcon from '@mui/icons-material/Remove';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutline';
import CheckIcon from '@mui/icons-material/Check';
import ShoppingBagOutlinedIcon from '@mui/icons-material/ShoppingBagOutlined';
import LocalShippingOutlinedIcon from '@mui/icons-material/LocalShippingOutlined';
import StorefrontOutlinedIcon from '@mui/icons-material/StorefrontOutlined';
import ContentCopyIcon from '@mui/icons-material/ContentCopy';
import ArrowForwardIcon from '@mui/icons-material/ArrowForward';
import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import LockOutlinedIcon from '@mui/icons-material/LockOutlined';
import { useState } from 'react';
import { formatItemOptions, type ShopInfo, type ShopOrderResult } from '../../api/shop';
import { formatCurrency, formatNumber } from '../../utils/format';
import { availablePaymentMethods, maxOrderQty, shopImageUrl, unitPrice, type ShopPaymentChoice } from './utils';
import type { CartLine } from './ShopQuickOrder';
import { SHOP, SHOP_EASE, safeAlpha, shopPrimary } from './shopTheme';
import QtyInput from '../QtyInput';
import { useLocale } from '../../locale/useLocale';
import { SlideUp } from './transitions';

const scaleIn = keyframes`
  0% { transform: scale(.4); opacity: 0; }
  60% { transform: scale(1.08); opacity: 1; }
  100% { transform: scale(1); }
`;

export interface CheckoutForm {
  customer_name: string;
  customer_phone: string;
  customer_address: string;
  city: string;
  delivery_method: 'delivery' | 'pickup';
  payment_method: ShopPaymentChoice;
  payment_reference: string;
  notes: string;
}

interface CartProps {
  open: boolean;
  lines: CartLine[];
  cartOptions?: Record<number, Record<string, string>>;
  subtotalHt: number;
  taxTotal: number;
  grandTotal: number;
  totalQty: number;
  primary: string;
  onClose: () => void;
  onSetQty: (productId: number, qty: number) => void;
  onCheckout: () => void;
}

function Row({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <Stack direction="row" justifyContent="space-between" alignItems="baseline">
      <Typography sx={{ fontSize: strong ? '0.95rem' : '0.85rem', fontWeight: strong ? 800 : 500, color: strong ? SHOP.ink : SHOP.muted }}>
        {label}
      </Typography>
      <Typography sx={{ fontSize: strong ? '1.15rem' : '0.88rem', fontWeight: strong ? 800 : 600, color: SHOP.ink }}>
        {value}
      </Typography>
    </Stack>
  );
}

/** Panier : tiroir à droite (ordinateur) ou feuille du bas (mobile). */
export function ShopCartDialog({
  open, lines, cartOptions, subtotalHt, taxTotal, grandTotal, totalQty, primary, onClose, onSetQty, onCheckout,
}: CartProps) {
  const { tr, version } = useLocale();
  void version;
  const theme = useTheme();
  const isPhone = useMediaQuery(theme.breakpoints.down('sm'));

  return (
    <Drawer
      anchor={isPhone ? 'bottom' : 'right'}
      open={open}
      onClose={onClose}
      PaperProps={{
        sx: {
          width: { xs: '100%', sm: 420 },
          maxHeight: { xs: '88vh', sm: '100%' },
          borderTopLeftRadius: { xs: 20, sm: 0 },
          borderTopRightRadius: { xs: 20, sm: 0 },
          display: 'flex',
          flexDirection: 'column',
        },
      }}
      slotProps={{ backdrop: { sx: { bgcolor: alpha(SHOP.ink, 0.45), backdropFilter: 'blur(2px)' } } }}
    >
      {isPhone && <Box sx={{ width: 40, height: 4, borderRadius: '10px', bgcolor: SHOP.line, mx: 'auto', mt: 1.25 }} />}
      <Stack direction="row" alignItems="center" justifyContent="space-between" sx={{ px: 2.5, pt: isPhone ? 1.25 : 2.5, pb: 1.5 }}>
        <Typography sx={{ fontWeight: 800, fontSize: '1.15rem', color: SHOP.ink }}>
          {tr('Mon panier')}
          {totalQty > 0 && (
            <Box component="span" sx={{ ml: 1, fontSize: '0.85rem', fontWeight: 600, color: SHOP.muted }}>
              ({formatNumber(totalQty)})
            </Box>
          )}
        </Typography>
        <IconButton onClick={onClose} aria-label={tr('Fermer')}><CloseIcon /></IconButton>
      </Stack>

      <Box sx={{ flex: 1, overflowY: 'auto', px: 2.5 }}>
        {lines.length === 0 ? (
          <Box sx={{ py: 7, textAlign: 'center' }}>
            <Box sx={{ width: 72, height: 72, mx: 'auto', mb: 2, borderRadius: '50%', bgcolor: SHOP.ice, display: 'grid', placeItems: 'center' }}>
              <ShoppingBagOutlinedIcon sx={{ fontSize: 32, color: SHOP.muted }} />
            </Box>
            <Typography sx={{ fontWeight: 700, color: SHOP.ink }}>{tr('Votre panier est vide')}</Typography>
            <Typography sx={{ fontSize: '0.85rem', color: SHOP.muted, mt: 0.5 }}>{tr('Ajoutez des articles pour commander.')}</Typography>
          </Box>
        ) : (
          <Stack divider={<Box sx={{ borderTop: '1px solid', borderColor: SHOP.line }} />}>
            {lines.map((l) => {
              const opts = formatItemOptions(cartOptions?.[l.product.id]);
              const unit = unitPrice(l.product, l.qty);
              const max = maxOrderQty(l.product);
              const atMax = l.qty >= max;
              return (
                <Stack key={l.product.id} direction="row" spacing={1.5} sx={{ py: 1.75 }}>
                  <Avatar
                    src={shopImageUrl(l.product.image)}
                    variant="rounded"
                    sx={{ width: 64, height: 64, borderRadius: '10px', bgcolor: SHOP.ice, color: SHOP.muted }}
                  >
                    <ShoppingBagOutlinedIcon />
                  </Avatar>
                  <Box sx={{ flex: 1, minWidth: 0 }}>
                    <Stack direction="row" spacing={1} justifyContent="space-between">
                      <Typography sx={{ fontSize: '0.88rem', fontWeight: 700, color: SHOP.ink, lineHeight: 1.3 }} noWrap>
                        {l.product.name}
                      </Typography>
                      <IconButton
                        size="small"
                        onClick={() => onSetQty(l.product.id, 0)}
                        aria-label={tr('Retirer')}
                        sx={{ mt: -0.5, mr: -0.75, color: SHOP.muted, '&:hover': { color: '#DC2626' } }}
                      >
                        <DeleteOutlineIcon sx={{ fontSize: 18 }} />
                      </IconButton>
                    </Stack>
                    <Typography sx={{ fontSize: '0.75rem', color: SHOP.muted }} noWrap>
                      {opts ? `${opts} · ` : ''}{formatCurrency(unit)}
                    </Typography>
                    <Stack direction="row" alignItems="center" justifyContent="space-between" sx={{ mt: 0.75 }}>
                      <Stack direction="row" alignItems="center" sx={{ border: '1px solid', borderColor: SHOP.line, borderRadius: 999, height: 32 }}>
                        <IconButton size="small" onClick={() => onSetQty(l.product.id, l.qty - 1)} aria-label={tr('Moins')}>
                          <RemoveIcon sx={{ fontSize: 15 }} />
                        </IconButton>
                        <QtyInput value={l.qty} onChange={(q) => onSetQty(l.product.id, q)} max={Number.isFinite(max) ? Math.max(1, max) : undefined} ariaLabel={`${tr('Quantité')} ${l.product.name}`} sx={{ fontSize: '0.85rem' }} />
                        <IconButton size="small" disabled={atMax} onClick={() => onSetQty(l.product.id, l.qty + 1)} aria-label={tr('Plus')}>
                          <AddIcon sx={{ fontSize: 15 }} />
                        </IconButton>
                      </Stack>
                      <Typography sx={{ fontWeight: 800, fontSize: '0.92rem', color: SHOP.ink }}>
                        {formatCurrency(unit * l.qty)}
                      </Typography>
                    </Stack>
                    {atMax && Number.isFinite(max) && (
                      <Typography sx={{ mt: 0.5, fontSize: '0.72rem', fontWeight: 600, color: '#B45309' }}>
                        {max === 1 ? tr('Dernier article disponible') : `${tr('Maximum disponible')} : ${formatNumber(max)}`}
                      </Typography>
                    )}
                  </Box>
                </Stack>
              );
            })}
          </Stack>
        )}
      </Box>

      {lines.length > 0 && (
        <Box sx={{ px: 2.5, pt: 2, pb: 'calc(16px + env(safe-area-inset-bottom))', borderTop: '1px solid', borderColor: SHOP.line, bgcolor: SHOP.mist }}>
          <Stack spacing={0.6} sx={{ mb: 2 }}>
            {taxTotal > 0 && <Row label={tr('Sous-total HT')} value={formatCurrency(subtotalHt)} />}
            {taxTotal > 0 && <Row label={tr('TVA')} value={formatCurrency(taxTotal)} />}
            <Row label={tr('Total')} value={formatCurrency(grandTotal)} strong />
          </Stack>
          <Button
            fullWidth
            variant="contained"
            disableElevation
            onClick={onCheckout}
            endIcon={<ArrowForwardIcon />}
            sx={{ height: 50, borderRadius: 999, fontWeight: 800, textTransform: 'none', fontSize: '0.95rem', background: primary, boxShadow: 'none', '&:hover': { background: primary, boxShadow: 'none', filter: 'brightness(.93)' } }}
          >
            {tr('Commander')}
          </Button>
          <Button fullWidth onClick={onClose} sx={{ mt: 0.75, textTransform: 'none', fontWeight: 700, color: SHOP.muted }}>
            {tr('Continuer mes achats')}
          </Button>
        </Box>
      )}
    </Drawer>
  );
}

interface CheckoutProps {
  open: boolean;
  shop: ShopInfo;
  form: CheckoutForm;
  lines?: CartLine[];
  cartOptions?: Record<number, Record<string, string>>;
  grandTotal: number;
  submitting: boolean;
  submitError: string | null;
  onClose: () => void;
  onChange: (form: CheckoutForm) => void;
  onSubmit: () => void;
}

function ChoiceCard({
  selected, onClick, icon, title, hint, primary,
}: { selected: boolean; onClick: () => void; icon?: React.ReactNode; title: string; hint?: string; primary: string }) {
  return (
    <ButtonBase
      onClick={onClick}
      sx={{
        flex: 1,
        minWidth: 0,
        justifyContent: 'flex-start',
        textAlign: 'left',
        gap: 1.25,
        px: 1.5,
        py: 1.25,
        borderRadius: '12px',
        border: '1.5px solid',
        borderColor: selected ? primary : SHOP.line,
        bgcolor: selected ? safeAlpha(primary, 0.06) : '#fff',
        transition: 'border-color .2s, background-color .2s',
        '&:hover': { borderColor: selected ? primary : alpha(SHOP.ink, 0.3) },
      }}
    >
      {icon && <Box sx={{ color: selected ? primary : SHOP.muted, display: 'flex' }}>{icon}</Box>}
      <Box sx={{ minWidth: 0, flex: 1 }}>
        <Typography sx={{ fontSize: '0.86rem', fontWeight: 700, color: SHOP.ink, lineHeight: 1.3 }}>{title}</Typography>
        {hint && <Typography noWrap sx={{ fontSize: '0.72rem', color: SHOP.muted }}>{hint}</Typography>}
      </Box>
      <Box
        sx={{
          width: 18, height: 18, borderRadius: '50%', flexShrink: 0,
          border: '2px solid', borderColor: selected ? primary : SHOP.line,
          bgcolor: selected ? primary : 'transparent', display: 'grid', placeItems: 'center',
        }}
      >
        {selected && <CheckIcon sx={{ fontSize: 12, color: '#fff' }} />}
      </Box>
    </ButtonBase>
  );
}

function SectionTitle({ n, children }: { n: number; children: React.ReactNode }) {
  return (
    <Stack direction="row" spacing={1} alignItems="center" sx={{ mb: 1.25 }}>
      <Box sx={{ width: 22, height: 22, borderRadius: '50%', bgcolor: SHOP.ink, color: '#fff', fontSize: '0.72rem', fontWeight: 800, display: 'grid', placeItems: 'center' }}>
        {n}
      </Box>
      <Typography sx={{ fontWeight: 800, fontSize: '0.92rem', color: SHOP.ink }}>{children}</Typography>
    </Stack>
  );
}

export function ShopCheckoutDialog({
  open, shop, form, lines = [], cartOptions, grandTotal, submitting, submitError, onClose, onChange, onSubmit,
}: CheckoutProps) {
  const { tr, version } = useLocale();
  void version;
  const theme = useTheme();
  const isPhone = useMediaQuery(theme.breakpoints.down('sm'));
  const primary = shopPrimary(shop.primary_color);
  const paymentOptions = availablePaymentMethods(shop);
  const payNumber = form.payment_method === 'wave'
    ? shop.wave_number
    : form.payment_method === 'orange_money' ? shop.orange_money_number : null;
  const [copied, setCopied] = useState(false);
  const [recapOpen, setRecapOpen] = useState(false);
  const itemCount = lines.reduce((n, l) => n + l.qty, 0);

  const fieldSx = { '& .MuiOutlinedInput-root': { borderRadius: '12px', bgcolor: '#fff' } };

  return (
    <Dialog
      open={open}
      onClose={submitting ? undefined : onClose}
      fullScreen={isPhone}
      maxWidth="sm"
      fullWidth
      TransitionComponent={isPhone ? SlideUp : undefined}
      PaperProps={{ sx: { borderRadius: isPhone ? 0 : '18px', bgcolor: SHOP.mist } }}
    >
      <Stack direction="row" alignItems="center" justifyContent="space-between" sx={{ px: 2.5, py: 1.75, bgcolor: '#fff', borderBottom: '1px solid', borderColor: SHOP.line }}>
        <Stack direction="row" alignItems="center" spacing={0.5}>
          <IconButton onClick={onClose} disabled={submitting} aria-label={tr('Retour au panier')} sx={{ ml: -1 }}>
            <ArrowBackIcon />
          </IconButton>
          <Box>
            <Typography sx={{ fontWeight: 800, fontSize: '1.1rem', color: SHOP.ink, lineHeight: 1.2 }}>{tr('Finaliser la commande')}</Typography>
            <Stack direction="row" alignItems="center" spacing={0.5} sx={{ color: SHOP.muted }}>
              <LockOutlinedIcon sx={{ fontSize: 12 }} />
              <Typography sx={{ fontSize: '0.72rem', fontWeight: 600 }}>{tr('Votre panier est gardé si vous revenez en arrière')}</Typography>
            </Stack>
          </Box>
        </Stack>
        <IconButton onClick={onClose} disabled={submitting} aria-label={tr('Fermer')}><CloseIcon /></IconButton>
      </Stack>
      <DialogContent sx={{ px: 2.5, py: 2.5 }}>
        <Stack spacing={3}>
          {submitError && <Alert severity="error" sx={{ borderRadius: '12px' }}>{submitError}</Alert>}

          {lines.length > 0 && (
            <Box sx={{ bgcolor: '#fff', borderRadius: '14px', border: '1px solid', borderColor: SHOP.line, overflow: 'hidden' }}>
              <ButtonBase
                onClick={() => setRecapOpen((v) => !v)}
                aria-expanded={recapOpen}
                sx={{ width: '100%', px: 1.75, py: 1.5, justifyContent: 'flex-start', gap: 1.25, textAlign: 'left' }}
              >
                <Stack direction="row" sx={{ flexShrink: 0 }}>
                  {lines.slice(0, 3).map((l, i) => (
                    <Avatar
                      key={l.product.id}
                      src={shopImageUrl(l.product.image)}
                      variant="rounded"
                      sx={{ width: 36, height: 36, borderRadius: '9px', ml: i ? -1.25 : 0, border: '2px solid #fff', bgcolor: SHOP.ice, color: SHOP.muted }}
                    >
                      <ShoppingBagOutlinedIcon sx={{ fontSize: 18 }} />
                    </Avatar>
                  ))}
                </Stack>
                <Box sx={{ flex: 1, minWidth: 0 }}>
                  <Typography sx={{ fontWeight: 800, fontSize: '0.9rem', color: SHOP.ink }}>
                    {tr('Votre commande')} · {formatNumber(itemCount)} {itemCount > 1 ? tr('articles') : tr('article')}
                  </Typography>
                  <Typography sx={{ fontSize: '0.75rem', color: SHOP.muted }}>
                    {recapOpen ? tr('Masquer le détail') : tr('Voir le détail')}
                  </Typography>
                </Box>
                <Typography sx={{ fontWeight: 800, fontSize: '0.95rem', color: primary }}>{formatCurrency(grandTotal)}</Typography>
                <ExpandMoreIcon sx={{ color: SHOP.muted, transition: `transform .25s ${SHOP_EASE}`, transform: recapOpen ? 'rotate(180deg)' : 'none' }} />
              </ButtonBase>
              <Collapse in={recapOpen} unmountOnExit>
                <Stack spacing={1} sx={{ px: 1.75, pb: 1.5, pt: 0.25, borderTop: '1px dashed', borderColor: SHOP.line }}>
                  {lines.map((l) => {
                    const opts = formatItemOptions(cartOptions?.[l.product.id]);
                    const unit = unitPrice(l.product, l.qty);
                    return (
                      <Stack key={l.product.id} direction="row" spacing={1} alignItems="center" sx={{ pt: 1 }}>
                        <Typography sx={{ fontSize: '0.8rem', fontWeight: 800, color: SHOP.muted, minWidth: 28 }}>{formatNumber(l.qty)}×</Typography>
                        <Box sx={{ flex: 1, minWidth: 0 }}>
                          <Typography noWrap sx={{ fontSize: '0.84rem', fontWeight: 600, color: SHOP.ink }}>{l.product.name}</Typography>
                          {opts && <Typography noWrap sx={{ fontSize: '0.72rem', color: SHOP.muted }}>{opts}</Typography>}
                        </Box>
                        <Typography sx={{ fontSize: '0.84rem', fontWeight: 700, color: SHOP.ink }}>{formatCurrency(unit * l.qty)}</Typography>
                      </Stack>
                    );
                  })}
                </Stack>
              </Collapse>
            </Box>
          )}

          <Box>
            <SectionTitle n={1}>{tr('Vos coordonnées')}</SectionTitle>
            <Stack spacing={1.5}>
              <TextField
                label={tr('Nom complet')}
                value={form.customer_name}
                required
                fullWidth
                autoComplete="name"
                sx={fieldSx}
                onChange={(e) => onChange({ ...form, customer_name: e.target.value })}
              />
              <TextField
                label={tr('Téléphone')}
                value={form.customer_phone}
                required
                fullWidth
                type="tel"
                autoComplete="tel"
                inputProps={{ inputMode: 'tel' }}
                sx={fieldSx}
                onChange={(e) => onChange({ ...form, customer_phone: e.target.value })}
              />
            </Stack>
          </Box>

          <Box>
            <SectionTitle n={2}>{tr('Livraison')}</SectionTitle>
            <Stack direction="row" spacing={1}>
              <ChoiceCard
                primary={primary}
                selected={form.delivery_method === 'delivery'}
                onClick={() => onChange({ ...form, delivery_method: 'delivery' })}
                icon={<LocalShippingOutlinedIcon />}
                title={tr('Livraison')}
                hint={tr('À votre adresse')}
              />
              <ChoiceCard
                primary={primary}
                selected={form.delivery_method === 'pickup'}
                onClick={() => onChange({ ...form, delivery_method: 'pickup' })}
                icon={<StorefrontOutlinedIcon />}
                title={tr('Retrait')}
                hint={tr('En boutique')}
              />
            </Stack>
            {form.delivery_method === 'delivery' && (
              <Stack spacing={1.5} sx={{ mt: 1.5 }}>
                <TextField
                  label={tr('Ville / commune')}
                  value={form.city}
                  fullWidth
                  autoComplete="address-level2"
                  sx={fieldSx}
                  onChange={(e) => onChange({ ...form, city: e.target.value })}
                />
                <TextField
                  label={tr('Adresse de livraison')}
                  value={form.customer_address}
                  required
                  fullWidth
                  multiline
                  minRows={2}
                  autoComplete="street-address"
                  placeholder={tr('Quartier, rue, repère…')}
                  sx={fieldSx}
                  onChange={(e) => onChange({ ...form, customer_address: e.target.value })}
                />
              </Stack>
            )}
          </Box>

          <Box>
            <SectionTitle n={3}>{tr('Paiement')}</SectionTitle>
            <Stack spacing={1}>
              {paymentOptions.map((opt) => (
                <ChoiceCard
                  key={opt.value}
                  primary={primary}
                  selected={form.payment_method === opt.value}
                  onClick={() => onChange({ ...form, payment_method: opt.value })}
                  title={tr(opt.label)}
                  hint={opt.value === 'cod' ? tr(opt.hint || '') : undefined}
                />
              ))}
            </Stack>
            {payNumber && (
              <Box sx={{ mt: 1.5, p: 1.75, borderRadius: '12px', bgcolor: '#fff', border: '1px dashed', borderColor: safeAlpha(primary, 0.4) }}>
                <Typography sx={{ fontSize: '0.82rem', color: SHOP.muted }}>
                  {tr('Envoyez')} <strong style={{ color: SHOP.ink }}>{formatCurrency(grandTotal)}</strong> {tr('au numéro')}
                </Typography>
                <Stack direction="row" alignItems="center" spacing={1} sx={{ mt: 0.5 }}>
                  <Typography sx={{ fontWeight: 800, fontSize: '1.15rem', letterSpacing: '0.04em', color: SHOP.ink }}>{payNumber}</Typography>
                  <IconButton
                    size="small"
                    aria-label={tr('Copier')}
                    onClick={() => {
                      void navigator.clipboard?.writeText(payNumber).then(() => {
                        setCopied(true);
                        window.setTimeout(() => setCopied(false), 1500);
                      });
                    }}
                  >
                    {copied ? <CheckIcon sx={{ fontSize: 17, color: '#16A34A' }} /> : <ContentCopyIcon sx={{ fontSize: 16 }} />}
                  </IconButton>
                </Stack>
                <TextField
                  label={tr('Référence de transaction')}
                  value={form.payment_reference}
                  fullWidth
                  size="small"
                  required={shop.payment_timing === 'before_delivery'}
                  helperText={tr('Numéro reçu par SMS après le paiement')}
                  sx={{ ...fieldSx, mt: 1.5 }}
                  onChange={(e) => onChange({ ...form, payment_reference: e.target.value })}
                />
              </Box>
            )}
          </Box>

          <TextField
            label={tr('Instructions (optionnel)')}
            value={form.notes}
            fullWidth
            multiline
            minRows={2}
            sx={fieldSx}
            placeholder={tr("Ex. Livraison le matin, appeler avant d'arriver…")}
            onChange={(e) => onChange({ ...form, notes: e.target.value })}
          />
        </Stack>
      </DialogContent>
      <Box sx={{ px: 2.5, py: 2, pb: 'calc(16px + env(safe-area-inset-bottom))', bgcolor: '#fff', borderTop: '1px solid', borderColor: SHOP.line }}>
        <Stack direction="row" alignItems="center" spacing={2}>
          <Box sx={{ flex: 1 }}>
            <Typography sx={{ fontSize: '0.75rem', color: SHOP.muted }}>{tr('Total à payer')}</Typography>
            <Typography sx={{ fontWeight: 800, fontSize: '1.2rem', color: SHOP.ink }}>{formatCurrency(grandTotal)}</Typography>
          </Box>
          <Button
            variant="contained"
            disableElevation
            disabled={submitting}
            onClick={onSubmit}
            sx={{ height: 50, minWidth: 180, borderRadius: 999, fontWeight: 800, textTransform: 'none', fontSize: '0.95rem', background: primary, boxShadow: 'none', '&:hover': { background: primary, boxShadow: 'none', filter: 'brightness(.93)' } }}
          >
            {submitting ? <CircularProgress size={22} sx={{ color: '#fff' }} /> : tr('Confirmer la commande')}
          </Button>
        </Stack>
      </Box>
    </Dialog>
  );
}

interface SuccessProps {
  order: ShopOrderResult | null;
  primary: string;
  onClose: () => void;
  onTrack: (ref: string) => void;
}

export function ShopOrderSuccessDialog({ order, primary, onClose, onTrack }: SuccessProps) {
  const { tr, version } = useLocale();
  void version;
  return (
    <Dialog open={!!order} onClose={onClose} maxWidth="xs" fullWidth PaperProps={{ sx: { borderRadius: '18px' } }}>
      <DialogContent sx={{ textAlign: 'center', pt: 4.5, pb: 3, px: 3 }}>
        <Box
          sx={{
            width: 76, height: 76, borderRadius: '50%', bgcolor: '#16A34A', mx: 'auto', mb: 2.5,
            display: 'grid', placeItems: 'center', boxShadow: `0 0 0 10px ${alpha('#16A34A', 0.12)}`,
            animation: `${scaleIn} .55s ${SHOP_EASE}`,
          }}
        >
          <CheckIcon sx={{ fontSize: 40, color: '#fff' }} />
        </Box>
        <Typography sx={{ fontWeight: 800, fontSize: '1.35rem', color: SHOP.ink }}>{tr('Commande envoyée !')}</Typography>
        <Typography sx={{ fontSize: '0.88rem', color: SHOP.muted, mt: 0.75, mb: 2.5 }}>
          {tr('Le vendeur a reçu votre commande et vous contactera rapidement.')}
        </Typography>
        {order && (
          <Box sx={{ p: 2, borderRadius: '14px', bgcolor: SHOP.mist, border: '1px solid', borderColor: SHOP.line }}>
            <Typography sx={{ fontSize: '0.72rem', fontWeight: 700, letterSpacing: '0.06em', textTransform: 'uppercase', color: SHOP.muted }}>
              {tr('Numéro de commande')}
            </Typography>
            <Typography sx={{ fontWeight: 800, fontSize: '1.25rem', color: primary, mt: 0.25 }}>{order.reference}</Typography>
            <Typography sx={{ fontSize: '0.85rem', color: SHOP.muted, mt: 0.25 }}>
              {tr('Total')} : {formatCurrency(order.total)}
            </Typography>
          </Box>
        )}
        <Stack spacing={1} sx={{ mt: 2.5 }}>
          <Button
            variant="contained"
            disableElevation
            onClick={onClose}
            sx={{ height: 46, borderRadius: 999, fontWeight: 800, textTransform: 'none', background: primary, boxShadow: 'none', '&:hover': { background: primary, boxShadow: 'none', filter: 'brightness(.93)' } }}
          >
            {tr('Continuer mes achats')}
          </Button>
          {order && (
            <Button onClick={() => { onTrack(order.reference); onClose(); }} sx={{ textTransform: 'none', fontWeight: 700, color: SHOP.ink }}>
              {tr('Suivre ma commande')}
            </Button>
          )}
        </Stack>
      </DialogContent>
    </Dialog>
  );
}

interface StickyBarProps {
  visible: boolean;
  cartCount: number;
  grandTotal: number;
  primary: string;
  onOpenCart: () => void;
}

/** Barre panier mobile — glisse depuis le bas dès le premier article. */
export function ShopMobileCartBar({ visible, cartCount, grandTotal, primary, onOpenCart }: StickyBarProps) {
  const { tr, version } = useLocale();
  void version;
  return (
    <Slide direction="up" in={visible} mountOnEnter unmountOnExit>
      <Box
        sx={{
          display: { xs: 'block', md: 'none' },
          position: 'fixed', bottom: 0, left: 0, right: 0, zIndex: 1200,
          px: 1.5, pt: 1, pb: 'calc(10px + env(safe-area-inset-bottom))',
          background: `linear-gradient(180deg, ${alpha(SHOP.page, 0)} 0%, ${SHOP.page} 35%)`,
        }}
      >
        <ButtonBase
          onClick={onOpenCart}
          sx={{
            width: '100%', height: 54, borderRadius: 999, bgcolor: primary, color: '#fff', px: 2.25,
            justifyContent: 'space-between', boxShadow: `0 10px 28px ${safeAlpha(primary, 0.4)}`,
          }}
        >
          <Stack direction="row" spacing={1.25} alignItems="center">
            <Box sx={{ minWidth: 26, height: 26, px: 0.75, borderRadius: 999, bgcolor: alpha('#fff', 0.22), display: 'grid', placeItems: 'center', fontWeight: 800, fontSize: '0.8rem' }}>
              {cartCount}
            </Box>
            <Typography sx={{ fontWeight: 800, fontSize: '0.92rem' }}>{tr('Voir le panier')}</Typography>
          </Stack>
          <Typography sx={{ fontWeight: 800, fontSize: '0.95rem' }}>{formatCurrency(grandTotal)}</Typography>
        </ButtonBase>
      </Box>
    </Slide>
  );
}

interface FabProps {
  visible: boolean;
  cartCount: number;
  grandTotal: number;
  primary: string;
  onOpenCart: () => void;
}

/** Bouton panier flottant — ordinateur uniquement (le mobile a sa barre). */
export function ShopFloatingCartFab({ visible, cartCount, grandTotal, primary, onOpenCart }: FabProps) {
  const { tr, version } = useLocale();
  void version;
  return (
    <Zoom in={visible}>
      <Fab
        variant="extended"
        aria-label={tr('Ouvrir le panier')}
        onClick={onOpenCart}
        sx={{
          display: { xs: 'none', md: 'inline-flex' },
          position: 'fixed',
          bottom: 28,
          right: 28,
          zIndex: 1300,
          height: 54,
          px: 2.5,
          gap: 1.25,
          borderRadius: 999,
          textTransform: 'none',
          fontWeight: 800,
          bgcolor: primary,
          color: '#fff',
          boxShadow: `0 12px 32px ${safeAlpha(primary, 0.42)}`,
          '&:hover': { bgcolor: primary, filter: 'brightness(0.93)' },
        }}
      >
        <Badge badgeContent={cartCount} max={99} sx={{ '& .MuiBadge-badge': { bgcolor: '#fff', color: primary, fontWeight: 800 } }}>
          <ShoppingBagOutlinedIcon />
        </Badge>
        <Box component="span" sx={{ ml: 0.5 }}>{formatCurrency(grandTotal)}</Box>
      </Fab>
    </Zoom>
  );
}
