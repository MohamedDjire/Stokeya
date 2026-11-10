import { useEffect, useMemo, useRef, useState } from 'react';
import useMediaQuery from '@mui/material/useMediaQuery';
import { useTheme } from '@mui/material/styles';
import {
  Accordion,
  AccordionDetails,
  AccordionSummary,
  Alert,
  Autocomplete,
  Box,
  Button,
  ButtonBase,
  Chip,
  CircularProgress,
  Dialog,
  DialogContent,
  IconButton,
  InputAdornment,
  Stack,
  TextField,
  Tooltip,
  Typography,
  alpha,
  keyframes,
} from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import AddPhotoAlternateOutlinedIcon from '@mui/icons-material/AddPhotoAlternateOutlined';
import AutoFixHighOutlinedIcon from '@mui/icons-material/AutoFixHighOutlined';
import CheckCircleIcon from '@mui/icons-material/CheckCircle';
import CloseIcon from '@mui/icons-material/Close';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutline';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import LocalOfferOutlinedIcon from '@mui/icons-material/LocalOfferOutlined';
import PaletteOutlinedIcon from '@mui/icons-material/PaletteOutlined';
import TuneOutlinedIcon from '@mui/icons-material/TuneOutlined';
import StarIcon from '@mui/icons-material/Star';
import {
  addProductGalleryImage,
  createProduct,
  deleteProduct,
  deleteProductGalleryImage,
  fetchBrands,
  fetchCategories,
  fetchUnits,
  reorderProductGallery,
  updateProduct,
  type OptionItem,
  type Product,
  type ProductAttribute,
} from '../api/auth';
import { mediaUrl } from '../utils/media';
import { fetchWarehouses, type WarehouseItem } from '../api/stock';
import { getApiErrorMessage } from '../api/client';
import { useLocale } from '../locale/useLocale';
import { assertWritable } from '../subscription/lock';
import { formatCurrency } from '../utils/format';
import { previewWholesalePrice, type WholesaleDiscountType } from '../utils/pricing';

interface Props {
  open: boolean;
  product: Product | null;
  onClose: () => void;
  /** keepOpen = « Enregistrer et ajouter un autre » : le parent rafraîchit sans fermer. */
  onSaved: (opts?: { keepOpen?: boolean }) => void;
}

type AttrDraft = { name: string; values: string[]; input: string };

const empty = {
  name: '',
  sku: '',
  description: '',
  purchase_price: '',
  sale_price: '',
  wholesale_min_qty: '10',
  wholesale_discount_type: 'price' as WholesaleDiscountType,
  wholesale_discount_value: '',
  wholesale_price: '',
  min_stock: '0',
  stock_quantity: '0',
  warehouse: '' as number | '',
  barcode: '',
};

type ImageSlot = {
  key: string;
  id?: number;
  url?: string;
  file?: File;
  preview: string;
};

const MAX_PRODUCT_IMAGES = 5;
const LAST_UNIT_KEY = 'stokeya_last_unit_name';
const LAST_BRAND_KEY = 'stokeya_last_brand_name';
const LAST_CATEGORY_KEY = 'stokeya_last_category_name';
const DEFAULT_UNIT_NAME = 'Pièce';

const VARIANT_PRESETS: Array<{ name: string; values: string[] }> = [
  { name: 'Tailles', values: ['S', 'M', 'L', 'XL'] },
  { name: 'Couleurs', values: [] },
  { name: 'Pointures', values: ['39', '40', '41', '42', '43'] },
  { name: 'Contenance', values: [] },
];

const savedPulse = keyframes`
  0% { transform: translateY(8px); opacity: 0; }
  100% { transform: translateY(0); opacity: 1; }
`;

function readStored(key: string, fallback = '') {
  try {
    return (localStorage.getItem(key) || '').trim() || fallback;
  } catch {
    return fallback;
  }
}

function remember(key: string, name: string) {
  const value = name.trim();
  try {
    if (value) localStorage.setItem(key, value);
  } catch {
    /* ignore */
  }
  return value;
}

function slotsFromProduct(product: Product | null): ImageSlot[] {
  const images = (product?.images || []).filter((item) => item.url);
  if (images.length) {
    return images.map((item, index) => ({
      key: `id-${item.id ?? index}`,
      id: item.id ?? undefined,
      url: item.url,
      preview: mediaUrl(item.url) || item.url,
    }));
  }
  if (product?.image) {
    return [{ key: 'legacy', url: product.image, preview: mediaUrl(product.image) || product.image }];
  }
  return [];
}

function attrsToDraft(attrs?: ProductAttribute[] | null): AttrDraft[] {
  return (attrs || []).map((a) => ({ name: a.name || '', values: [...(a.values || [])], input: '' }));
}

function splitValues(text: string) {
  return text.split(/[,;|]/).map((v) => v.trim()).filter(Boolean);
}

function draftToAttrs(drafts: AttrDraft[]): ProductAttribute[] {
  return drafts
    .map((d) => ({
      name: d.name.trim(),
      values: Array.from(new Set([...d.values, ...splitValues(d.input)])),
    }))
    .filter((a) => a.name && a.values.length > 0);
}

/** Code-barres interne EAN-13 (préfixe 200 = usage magasin), avec clé de contrôle valide. */
function generateEan13() {
  let digits = '200';
  for (let i = 0; i < 9; i += 1) digits += Math.floor(Math.random() * 10);
  const sum = digits.split('').reduce((acc, d, i) => acc + Number(d) * (i % 2 ? 3 : 1), 0);
  return digits + ((10 - (sum % 10)) % 10);
}

function findByName(list: OptionItem[], name: string) {
  const wanted = name.trim().toLowerCase();
  return wanted ? list.find((item) => item.name.toLowerCase() === wanted) : undefined;
}

function NameField({
  label, value, onChange, options, placeholder, helper,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  options: OptionItem[];
  placeholder?: string;
  helper?: string;
}) {
  return (
    <Autocomplete
      freeSolo
      options={options.map((o) => o.name)}
      inputValue={value}
      onInputChange={(_, v) => onChange(v)}
      fullWidth
      renderInput={(params) => (
        <TextField {...params} label={label} placeholder={placeholder} helperText={helper} />
      )}
    />
  );
}

export default function ProductFormDialog({ open, product, onClose, onSaved }: Props) {
  const { tr, version } = useLocale();
  void version;
  const theme = useTheme();
  const isPhone = useMediaQuery(theme.breakpoints.down('sm'));
  const [form, setForm] = useState(empty);
  const [units, setUnits] = useState<OptionItem[]>([]);
  const [unitName, setUnitName] = useState(DEFAULT_UNIT_NAME);
  const [brandName, setBrandName] = useState('');
  const [categoryName, setCategoryName] = useState('');
  const [categories, setCategories] = useState<OptionItem[]>([]);
  const [brands, setBrands] = useState<OptionItem[]>([]);
  const [warehouses, setWarehouses] = useState<WarehouseItem[]>([]);
  const [imageSlots, setImageSlots] = useState<ImageSlot[]>([]);
  const [attributes, setAttributes] = useState<AttrDraft[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState<false | 'close' | 'next'>(false);
  const [savedCount, setSavedCount] = useState(0);
  const [lastSaved, setLastSaved] = useState<string | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const [expanded, setExpanded] = useState<string | false>(false);
  const nameRef = useRef<HTMLInputElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    if (!assertWritable()) {
      onClose();
      return;
    }
    Promise.all([fetchUnits(), fetchCategories(), fetchBrands(), fetchWarehouses()])
      .then(([u, c, b, w]) => {
        setUnits(u);
        setCategories(c);
        setBrands(b);
        setWarehouses(w);
      })
      .catch(() => setUnits([]));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const resetForNew = (keepContext: boolean) => {
    setForm((prev) => ({ ...empty, warehouse: keepContext ? prev.warehouse : '' }));
    if (!keepContext) {
      setUnitName(readStored(LAST_UNIT_KEY, DEFAULT_UNIT_NAME));
      setBrandName(readStored(LAST_BRAND_KEY));
      setCategoryName(readStored(LAST_CATEGORY_KEY));
    }
    setAttributes([]);
    setImageSlots([]);
    setError(null);
  };

  useEffect(() => {
    if (!open) return;
    if (product) {
      setForm({
        name: product.name,
        sku: product.sku || '',
        description: product.description || '',
        purchase_price: product.purchase_price,
        sale_price: product.sale_price,
        wholesale_min_qty: String(product.wholesale_min_qty ?? '10'),
        wholesale_discount_type: (product.wholesale_discount_type || 'price') as WholesaleDiscountType,
        wholesale_discount_value: product.wholesale_discount_value || '',
        wholesale_price: product.wholesale_price || '',
        min_stock: product.min_stock,
        stock_quantity: String(product.total_stock ?? '0'),
        warehouse: '',
        barcode: product.barcodes?.[0]?.code || '',
      });
      setUnitName(product.unit_name || DEFAULT_UNIT_NAME);
      setBrandName(product.brand_name || '');
      setCategoryName(product.category_name || '');
      setAttributes(attrsToDraft(product.attributes));
      setImageSlots(slotsFromProduct(product));
      setError(null);
    } else {
      resetForNew(false);
    }
    setSavedCount(0);
    setLastSaved(null);
    setExpanded(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [product, open]);

  useEffect(() => {
    if (!open || form.warehouse || warehouses.length === 0) return;
    const preferred = warehouses.find((w) => w.is_default) || warehouses[0];
    if (preferred) setForm((prev) => ({ ...prev, warehouse: preferred.id }));
  }, [open, warehouses, form.warehouse]);

  const set = (key: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
    setForm((prev) => ({ ...prev, [key]: e.target.value }));

  const margin = useMemo(() => {
    const buy = Number(form.purchase_price || 0);
    const sell = Number(form.sale_price || 0);
    if (!buy || !sell) return null;
    return { amount: sell - buy, pct: ((sell - buy) / sell) * 100 };
  }, [form.purchase_price, form.sale_price]);

  const wholesalePreview = previewWholesalePrice(
    form.sale_price,
    form.wholesale_discount_type,
    form.wholesale_discount_value,
    form.wholesale_price,
  );

  const addFiles = (files: File[]) => {
    const images = files.filter((f) => f.type.startsWith('image/'));
    if (!images.length) return;
    setImageSlots((prev) => {
      const next = [...prev];
      for (const file of images) {
        if (next.length >= MAX_PRODUCT_IMAGES) break;
        next.push({
          key: `file-${file.name}-${file.size}-${file.lastModified}-${next.length}`,
          file,
          preview: URL.createObjectURL(file),
        });
      }
      return next;
    });
  };

  const save = async (mode: 'close' | 'next') => {
    setError(null);
    if (!form.name.trim() || !form.sale_price) {
      setError(tr('Indiquez au minimum le nom et le prix de vente.'));
      if (!form.name.trim()) nameRef.current?.focus();
      return;
    }
    setSaving(mode);
    try {
      const category = findByName(categories, categoryName);
      const brand = findByName(brands, brandName);
      const unit = findByName(units, unitName);
      const payload: Record<string, unknown> = {
        name: form.name.trim(),
        sku: form.sku || undefined,
        description: form.description,
        attributes: draftToAttrs(attributes),
        category: category?.id ?? null,
        category_name: remember(LAST_CATEGORY_KEY, categoryName) || undefined,
        brand: brand?.id ?? null,
        brand_name: remember(LAST_BRAND_KEY, brandName) || undefined,
        unit: unit?.id ?? undefined,
        unit_name: remember(LAST_UNIT_KEY, unitName) || DEFAULT_UNIT_NAME,
        purchase_price: form.purchase_price || '0',
        sale_price: form.sale_price,
        wholesale_min_qty: form.wholesale_min_qty || '10',
        wholesale_discount_type: form.wholesale_discount_type,
        wholesale_discount_value: form.wholesale_discount_value || null,
        wholesale_price: form.wholesale_discount_type === 'price' ? (form.wholesale_price || null) : null,
        min_stock: form.min_stock || '0',
      };
      if (form.warehouse) payload.warehouse = form.warehouse;
      if (form.barcode) payload.barcodes = [{ code: form.barcode, is_primary: true }];
      let saved: Product;
      if (product) {
        payload.stock_quantity = form.stock_quantity === '' ? '0' : form.stock_quantity;
        saved = await updateProduct(product.id, payload);
      } else {
        payload.initial_stock = form.stock_quantity === '' ? '0' : form.stock_quantity;
        saved = await createProduct(payload);
      }

      // Galerie : suppressions, ajouts puis ordre final.
      const originalIds = (product?.images || [])
        .map((item) => item.id)
        .filter((id): id is number => typeof id === 'number');
      const keptIds = imageSlots.map((slot) => slot.id).filter((id): id is number => typeof id === 'number');
      for (const id of originalIds) {
        if (!keptIds.includes(id)) await deleteProductGalleryImage(saved.id, id);
      }
      const finalIds: number[] = [];
      const known = new Set(keptIds);
      for (const slot of imageSlots.slice(0, MAX_PRODUCT_IMAGES)) {
        if (slot.file) {
          const updated = await addProductGalleryImage(saved.id, slot.file);
          const created = (updated.images || []).find((item) => (
            typeof item.id === 'number' && !known.has(item.id) && !finalIds.includes(item.id)
          ));
          if (created?.id) {
            known.add(created.id);
            finalIds.push(created.id);
          }
        } else if (slot.id) {
          finalIds.push(slot.id);
        }
      }
      if (finalIds.length) await reorderProductGallery(saved.id, finalIds);

      if (mode === 'next' && !product) {
        setSavedCount((n) => n + 1);
        setLastSaved(saved.name || form.name);
        // On garde catégorie / marque / unité / entrepôt : on enchaîne les saisies d'une même famille.
        resetForNew(true);
        if (category == null && categoryName.trim()) {
          fetchCategories().then(setCategories).catch(() => undefined);
        }
        onSaved({ keepOpen: true });
        window.setTimeout(() => nameRef.current?.focus(), 50);
      } else {
        onSaved();
      }
    } catch (err) {
      setError(getApiErrorMessage(err, tr('Enregistrement impossible.')));
    } finally {
      setSaving(false);
    }
  };

  const remove = async () => {
    if (!product || !confirm(tr('Supprimer ce produit ?'))) return;
    setSaving('close');
    try {
      await deleteProduct(product.id);
      onSaved();
    } catch (err) {
      setError(getApiErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const updateAttr = (index: number, patch: Partial<AttrDraft>) => {
    setAttributes((prev) => prev.map((a, i) => (i === index ? { ...a, ...patch } : a)));
  };

  const commitAttrInput = (index: number) => {
    setAttributes((prev) => prev.map((a, i) => {
      if (i !== index) return a;
      const extra = splitValues(a.input);
      if (!extra.length) return a;
      return { ...a, values: Array.from(new Set([...a.values, ...extra])), input: '' };
    }));
  };

  const accordionSx = {
    border: '1px solid',
    borderColor: 'divider',
    borderRadius: '14px !important',
    boxShadow: 'none',
    '&:before': { display: 'none' },
    '&.Mui-expanded': { my: 0 },
    overflow: 'hidden',
  } as const;

  const sectionHeader = (icon: React.ReactNode, title: string, hint: string) => (
    <Stack direction="row" spacing={1.5} alignItems="center" sx={{ minWidth: 0 }}>
      <Box sx={{ width: 34, height: 34, borderRadius: '10px', display: 'grid', placeItems: 'center', bgcolor: alpha(theme.palette.primary.main, 0.08), color: 'primary.main', flexShrink: 0 }}>
        {icon}
      </Box>
      <Box sx={{ minWidth: 0 }}>
        <Typography sx={{ fontWeight: 700, fontSize: '0.92rem' }}>{title}</Typography>
        <Typography noWrap sx={{ fontSize: '0.75rem', color: 'text.secondary' }}>{hint}</Typography>
      </Box>
    </Stack>
  );

  const variantsSummary = draftToAttrs(attributes).map((a) => `${a.name} (${a.values.length})`).join(', ');
  const wholesaleSummary = wholesalePreview && form.sale_price
    ? `${formatCurrency(wholesalePreview)} ${tr('dès')} ${form.wholesale_min_qty || 10}`
    : tr('Facultatif');
  const detailsSummary = [
    form.purchase_price && `${tr('Achat')} ${formatCurrency(form.purchase_price)}`,
    brandName,
    form.barcode && tr('Code-barres'),
  ].filter(Boolean).join(' · ') || tr('Prix d’achat, marque, code-barres, description…');

  return (
    <Dialog
      open={open}
      onClose={saving ? undefined : onClose}
      maxWidth="sm"
      fullWidth
      fullScreen={isPhone}
      scroll="paper"
      PaperProps={{ sx: { borderRadius: isPhone ? 0 : '18px', maxHeight: isPhone ? '100%' : '94vh' } }}
    >
      <Stack direction="row" alignItems="center" justifyContent="space-between" sx={{ px: { xs: 2, sm: 3 }, py: 1.75, borderBottom: '1px solid', borderColor: 'divider' }}>
        <Box>
          <Typography sx={{ fontWeight: 800, fontSize: '1.15rem' }}>
            {product ? tr('Modifier le produit') : tr('Nouveau produit')}
          </Typography>
          {!product && savedCount > 0 && (
            <Typography sx={{ fontSize: '0.78rem', color: 'success.main', fontWeight: 600 }}>
              {savedCount} {savedCount > 1 ? tr('produits ajoutés') : tr('produit ajouté')}
            </Typography>
          )}
        </Box>
        <IconButton onClick={onClose} disabled={Boolean(saving)} aria-label={tr('Fermer')}><CloseIcon /></IconButton>
      </Stack>

      <DialogContent
        sx={{ px: { xs: 2, sm: 3 }, py: 2.5 }}
        onKeyDown={(e) => {
          if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
            e.preventDefault();
            void save(product ? 'close' : 'next');
          }
        }}
      >
        <Stack spacing={2.25}>
          {lastSaved && !product && (
            <Alert
              icon={<CheckCircleIcon fontSize="inherit" />}
              severity="success"
              onClose={() => setLastSaved(null)}
              sx={{ borderRadius: '12px', animation: `${savedPulse} .35s ease-out` }}
            >
              « {lastSaved} » {tr('enregistré. Saisissez le suivant.')}
            </Alert>
          )}
          {error && <Alert severity="error" sx={{ borderRadius: '12px' }}>{error}</Alert>}

          {/* Photos */}
          <Box
            onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
            onDragLeave={() => setDragOver(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragOver(false);
              addFiles(Array.from(e.dataTransfer.files || []));
            }}
          >
            <input
              ref={fileRef}
              type="file"
              hidden
              accept="image/*"
              multiple
              onChange={(e) => {
                addFiles(Array.from(e.target.files || []));
                e.target.value = '';
              }}
            />
            {imageSlots.length === 0 ? (
              <ButtonBase
                onClick={() => fileRef.current?.click()}
                sx={{
                  width: '100%',
                  py: 3,
                  borderRadius: '14px',
                  border: '2px dashed',
                  borderColor: dragOver ? 'primary.main' : 'divider',
                  bgcolor: dragOver ? alpha(theme.palette.primary.main, 0.06) : 'action.hover',
                  flexDirection: 'column',
                  gap: 0.75,
                  transition: 'all .2s',
                  '&:hover': { borderColor: 'primary.main' },
                }}
              >
                <AddPhotoAlternateOutlinedIcon sx={{ fontSize: 34, color: 'primary.main' }} />
                <Typography sx={{ fontWeight: 700, fontSize: '0.9rem' }}>
                  {isPhone ? tr('Prendre ou choisir une photo') : tr('Ajouter des photos')}
                </Typography>
                <Typography sx={{ fontSize: '0.75rem', color: 'text.secondary' }}>
                  {isPhone ? tr('Jusqu’à 5 photos') : tr('Cliquez ou glissez-déposez · jusqu’à 5 photos')}
                </Typography>
              </ButtonBase>
            ) : (
              <Stack direction="row" spacing={1.25} useFlexGap flexWrap="wrap" alignItems="flex-start">
                {imageSlots.map((slot, index) => (
                  <Box key={slot.key} sx={{ position: 'relative', width: index === 0 ? 108 : 76 }}>
                    <Tooltip title={index === 0 ? tr('Photo principale') : tr('Définir comme principale')}>
                      <ButtonBase
                        onClick={() => {
                          if (index === 0) return;
                          setImageSlots((prev) => {
                            const next = [...prev];
                            const [item] = next.splice(index, 1);
                            next.unshift(item);
                            return next;
                          });
                        }}
                        sx={{
                          width: '100%',
                          height: index === 0 ? 108 : 76,
                          borderRadius: '12px',
                          overflow: 'hidden',
                          border: '2px solid',
                          borderColor: index === 0 ? 'primary.main' : 'divider',
                          bgcolor: '#F3F6F8',
                        }}
                      >
                        <Box component="img" src={slot.preview} alt="" sx={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                      </ButtonBase>
                    </Tooltip>
                    {index === 0 && (
                      <Box sx={{ position: 'absolute', left: 6, bottom: 6, px: 0.75, py: 0.2, borderRadius: '6px', bgcolor: 'primary.main', color: '#fff', fontSize: '0.62rem', fontWeight: 800, display: 'flex', alignItems: 'center', gap: 0.3 }}>
                        <StarIcon sx={{ fontSize: 11 }} /> {tr('Principale')}
                      </Box>
                    )}
                    <IconButton
                      size="small"
                      onClick={() => {
                        if (slot.file) URL.revokeObjectURL(slot.preview);
                        setImageSlots((prev) => prev.filter((item) => item.key !== slot.key));
                      }}
                      sx={{ position: 'absolute', top: -8, right: -8, bgcolor: '#fff', boxShadow: 2, width: 24, height: 24, '&:hover': { bgcolor: '#fff', color: 'error.main' } }}
                      aria-label={tr('Supprimer')}
                    >
                      <CloseIcon sx={{ fontSize: 14 }} />
                    </IconButton>
                  </Box>
                ))}
                {imageSlots.length < MAX_PRODUCT_IMAGES && (
                  <ButtonBase
                    onClick={() => fileRef.current?.click()}
                    sx={{
                      width: 76, height: 76, borderRadius: '12px', border: '2px dashed',
                      borderColor: dragOver ? 'primary.main' : 'divider', color: 'text.secondary',
                      flexDirection: 'column', gap: 0.25, fontSize: '0.7rem', fontWeight: 700,
                      '&:hover': { borderColor: 'primary.main', color: 'primary.main' },
                    }}
                  >
                    <AddIcon />
                    {tr('Ajouter')}
                  </ButtonBase>
                )}
              </Stack>
            )}
          </Box>

          {/* L'essentiel */}
          <TextField
            inputRef={nameRef}
            label={tr('Nom du produit')}
            value={form.name}
            onChange={set('name')}
            fullWidth
            required
            autoFocus={!isPhone}
            placeholder={tr('Ex. Basket Nike Air blanche')}
          />
          <Stack direction="row" spacing={1.5}>
            <TextField
              label={tr('Prix de vente')}
              type="number"
              value={form.sale_price}
              onChange={set('sale_price')}
              fullWidth
              required
              inputProps={{ min: 0, inputMode: 'decimal' }}
              InputProps={{ endAdornment: <InputAdornment position="end">F</InputAdornment> }}
            />
            <TextField
              label={product ? tr('Stock actuel') : tr('Quantité en stock')}
              type="number"
              value={form.stock_quantity}
              onChange={set('stock_quantity')}
              onFocus={(e) => { if (e.target.value === '0') e.target.select(); }}
              fullWidth
              inputProps={{ min: 0, step: 'any', inputMode: 'decimal' }}
            />
          </Stack>
          <NameField
            label={tr('Catégorie')}
            value={categoryName}
            onChange={setCategoryName}
            options={categories}
            placeholder={tr('Choisissez ou tapez une nouvelle catégorie')}
            helper={categoryName && !findByName(categories, categoryName) ? tr('Nouvelle catégorie : elle sera créée automatiquement.') : undefined}
          />

          {/* Options avancées, repliées */}
          <Stack spacing={1.25}>
            <Accordion
              disableGutters
              expanded={expanded === 'details'}
              onChange={(_, v) => setExpanded(v ? 'details' : false)}
              sx={accordionSx}
            >
              <AccordionSummary expandIcon={<ExpandMoreIcon />}>
                {sectionHeader(<TuneOutlinedIcon sx={{ fontSize: 19 }} />, tr('Plus de détails'), detailsSummary)}
              </AccordionSummary>
              <AccordionDetails>
                <Stack spacing={2}>
                  <TextField
                    label={tr("Prix d'achat")}
                    type="number"
                    value={form.purchase_price}
                    onChange={set('purchase_price')}
                    fullWidth
                    inputProps={{ min: 0, inputMode: 'decimal' }}
                    InputProps={{ endAdornment: <InputAdornment position="end">F</InputAdornment> }}
                    helperText={margin
                      ? `${tr('Marge')} : ${formatCurrency(margin.amount)} (${margin.pct.toFixed(0)} %)`
                      : tr('Pour calculer votre marge et vos bénéfices.')}
                    FormHelperTextProps={{ sx: { color: margin ? (margin.amount >= 0 ? 'success.main' : 'error.main') : undefined, fontWeight: margin ? 700 : undefined } }}
                  />
                  <TextField
                    label={tr('Description')}
                    value={form.description}
                    onChange={set('description')}
                    fullWidth
                    multiline
                    minRows={2}
                    placeholder={tr('Visible par vos clients sur la boutique en ligne…')}
                  />
                  <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5}>
                    <NameField label={tr('Marque')} value={brandName} onChange={setBrandName} options={brands} placeholder={tr('Ex. Nike, Samsung…')} />
                    <NameField label={tr('Unité')} value={unitName} onChange={setUnitName} options={units} placeholder={tr('Pièce, carton, kg…')} />
                  </Stack>
                  <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5}>
                    <TextField
                      label={tr('Code-barres')}
                      value={form.barcode}
                      onChange={set('barcode')}
                      fullWidth
                      InputProps={{
                        endAdornment: (
                          <InputAdornment position="end">
                            <Tooltip title={tr('Générer un code-barres')}>
                              <IconButton edge="end" size="small" onClick={() => setForm((p) => ({ ...p, barcode: generateEan13() }))}>
                                <AutoFixHighOutlinedIcon fontSize="small" />
                              </IconButton>
                            </Tooltip>
                          </InputAdornment>
                        ),
                      }}
                    />
                    <TextField label={tr('Référence (SKU)')} value={form.sku} onChange={set('sku')} fullWidth />
                  </Stack>
                  <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5}>
                    <TextField
                      label={tr('Alerte stock bas')}
                      type="number"
                      value={form.min_stock}
                      onChange={set('min_stock')}
                      fullWidth
                      inputProps={{ min: 0, inputMode: 'decimal' }}
                      helperText={tr('Prévenu quand le stock descend à ce niveau')}
                    />
                    {warehouses.length > 1 && (
                      <TextField
                        select
                        label={tr('Entrepôt')}
                        value={form.warehouse === '' ? '' : String(form.warehouse)}
                        onChange={(e) => setForm({ ...form, warehouse: e.target.value ? Number(e.target.value) : '' })}
                        SelectProps={{ native: true }}
                        InputLabelProps={{ shrink: true }}
                        fullWidth
                      >
                        {warehouses.map((w) => (
                          <option key={w.id} value={w.id}>
                            {w.name}{w.branch_name ? ` (${w.branch_name})` : ''}
                          </option>
                        ))}
                      </TextField>
                    )}
                  </Stack>
                </Stack>
              </AccordionDetails>
            </Accordion>

            <Accordion
              disableGutters
              expanded={expanded === 'variants'}
              onChange={(_, v) => setExpanded(v ? 'variants' : false)}
              sx={accordionSx}
            >
              <AccordionSummary expandIcon={<ExpandMoreIcon />}>
                {sectionHeader(<PaletteOutlinedIcon sx={{ fontSize: 19 }} />, tr('Variantes'), variantsSummary || tr('Tailles, couleurs, pointures…'))}
              </AccordionSummary>
              <AccordionDetails>
                <Stack spacing={1.75}>
                  {attributes.map((attr, index) => (
                    <Box key={index} sx={{ p: 1.5, borderRadius: '12px', bgcolor: 'action.hover' }}>
                      <Stack direction="row" spacing={1} alignItems="center" sx={{ mb: 1 }}>
                        <TextField
                          size="small"
                          label={tr('Nom')}
                          value={attr.name}
                          onChange={(e) => updateAttr(index, { name: e.target.value })}
                          sx={{ flex: 1, bgcolor: 'background.paper' }}
                        />
                        <IconButton aria-label={tr('Supprimer')} onClick={() => setAttributes((prev) => prev.filter((_, i) => i !== index))}>
                          <DeleteOutlineIcon fontSize="small" />
                        </IconButton>
                      </Stack>
                      <Stack direction="row" spacing={0.75} useFlexGap flexWrap="wrap" sx={{ mb: attr.values.length ? 1 : 0 }}>
                        {attr.values.map((value) => (
                          <Chip
                            key={value}
                            label={value}
                            size="small"
                            onDelete={() => updateAttr(index, { values: attr.values.filter((v) => v !== value) })}
                            sx={{ bgcolor: 'background.paper', fontWeight: 600 }}
                          />
                        ))}
                      </Stack>
                      <TextField
                        size="small"
                        fullWidth
                        value={attr.input}
                        placeholder={tr('Tapez une valeur puis Entrée (ex. Rouge)')}
                        onChange={(e) => {
                          const v = e.target.value;
                          if (/[,;]$/.test(v)) {
                            updateAttr(index, { input: v });
                            window.setTimeout(() => commitAttrInput(index), 0);
                          } else {
                            updateAttr(index, { input: v });
                          }
                        }}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            commitAttrInput(index);
                          }
                        }}
                        onBlur={() => commitAttrInput(index)}
                        sx={{ bgcolor: 'background.paper' }}
                      />
                    </Box>
                  ))}
                  <Stack direction="row" spacing={0.75} useFlexGap flexWrap="wrap" alignItems="center">
                    <Typography sx={{ fontSize: '0.78rem', color: 'text.secondary', mr: 0.5 }}>{tr('Ajouter')} :</Typography>
                    {VARIANT_PRESETS.filter((p) => !attributes.some((a) => a.name.toLowerCase() === p.name.toLowerCase())).map((preset) => (
                      <Chip
                        key={preset.name}
                        label={tr(preset.name)}
                        icon={<AddIcon />}
                        variant="outlined"
                        clickable
                        onClick={() => setAttributes((prev) => [...prev, { name: tr(preset.name), values: preset.values, input: '' }])}
                      />
                    ))}
                    <Chip
                      label={tr('Autre')}
                      icon={<AddIcon />}
                      variant="outlined"
                      clickable
                      onClick={() => setAttributes((prev) => [...prev, { name: '', values: [], input: '' }])}
                    />
                  </Stack>
                </Stack>
              </AccordionDetails>
            </Accordion>

            <Accordion
              disableGutters
              expanded={expanded === 'wholesale'}
              onChange={(_, v) => setExpanded(v ? 'wholesale' : false)}
              sx={accordionSx}
            >
              <AccordionSummary expandIcon={<ExpandMoreIcon />}>
                {sectionHeader(<LocalOfferOutlinedIcon sx={{ fontSize: 19 }} />, tr('Prix de gros'), wholesaleSummary)}
              </AccordionSummary>
              <AccordionDetails>
                <Stack spacing={2}>
                  <Stack direction="row" spacing={0.75}>
                    {([
                      ['price', tr('Nouveau prix')],
                      ['percent', tr('Remise %')],
                      ['amount', tr('Remise F')],
                    ] as Array<[WholesaleDiscountType, string]>).map(([value, label]) => (
                      <Chip
                        key={value}
                        label={label}
                        clickable
                        color={form.wholesale_discount_type === value ? 'primary' : 'default'}
                        variant={form.wholesale_discount_type === value ? 'filled' : 'outlined'}
                        onClick={() => setForm({ ...form, wholesale_discount_type: value })}
                        sx={{ fontWeight: 700 }}
                      />
                    ))}
                  </Stack>
                  <Stack direction="row" spacing={1.5}>
                    <TextField
                      label={tr('À partir de')}
                      type="number"
                      value={form.wholesale_min_qty}
                      onChange={set('wholesale_min_qty')}
                      inputProps={{ min: 1, inputMode: 'numeric' }}
                      InputProps={{ endAdornment: <InputAdornment position="end">{tr('pcs')}</InputAdornment> }}
                      fullWidth
                    />
                    {form.wholesale_discount_type === 'price' ? (
                      <TextField
                        label={tr('Prix unitaire de gros')}
                        type="number"
                        value={form.wholesale_price}
                        onChange={set('wholesale_price')}
                        fullWidth
                        InputProps={{ endAdornment: <InputAdornment position="end">F</InputAdornment> }}
                      />
                    ) : (
                      <TextField
                        label={form.wholesale_discount_type === 'percent' ? tr('Remise') : tr('Remise par unité')}
                        type="number"
                        value={form.wholesale_discount_value}
                        onChange={set('wholesale_discount_value')}
                        fullWidth
                        InputProps={{ endAdornment: <InputAdornment position="end">{form.wholesale_discount_type === 'percent' ? '%' : 'F'}</InputAdornment> }}
                      />
                    )}
                  </Stack>
                  {wholesalePreview && form.sale_price ? (
                    <Alert severity="success" sx={{ py: 0.25, borderRadius: '12px' }}>
                      {tr('Détail')} {formatCurrency(form.sale_price)} → {tr('Gros dès')} {form.wholesale_min_qty || 10} : <strong>{formatCurrency(wholesalePreview)}</strong>
                    </Alert>
                  ) : (
                    <Typography sx={{ fontSize: '0.78rem', color: 'text.secondary' }}>
                      {tr('Exemple : 10 000 F l’unité, dès 10 pièces → 9 300 F.')}
                    </Typography>
                  )}
                </Stack>
              </AccordionDetails>
            </Accordion>
          </Stack>
        </Stack>
      </DialogContent>

      <Stack
        direction="row"
        spacing={1}
        alignItems="center"
        sx={{ px: { xs: 2, sm: 3 }, py: 1.75, pb: isPhone ? 'calc(14px + env(safe-area-inset-bottom))' : 1.75, borderTop: '1px solid', borderColor: 'divider' }}
      >
        {product ? (
          <Button color="error" onClick={remove} disabled={Boolean(saving)} startIcon={<DeleteOutlineIcon />}>
            {isPhone ? '' : tr('Supprimer')}
          </Button>
        ) : (
          !isPhone && <Typography sx={{ fontSize: '0.72rem', color: 'text.disabled' }}>Ctrl + Entrée</Typography>
        )}
        <Box sx={{ flex: 1 }} />
        {!product && (
          <Button
            variant="outlined"
            onClick={() => void save('next')}
            disabled={Boolean(saving)}
            sx={{ fontWeight: 700, borderRadius: 999, whiteSpace: 'nowrap' }}
          >
            {saving === 'next' ? <CircularProgress size={20} /> : isPhone ? tr('+ Autre') : tr('Enregistrer et ajouter')}
          </Button>
        )}
        <Button
          variant="contained"
          disableElevation
          onClick={() => void save('close')}
          disabled={Boolean(saving)}
          sx={{ fontWeight: 800, borderRadius: 999, px: 3, minWidth: 130 }}
        >
          {saving === 'close' ? <CircularProgress size={20} sx={{ color: '#fff' }} /> : tr('Enregistrer')}
        </Button>
      </Stack>
    </Dialog>
  );
}
