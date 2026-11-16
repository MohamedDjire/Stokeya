import { useRef, useState, type DragEvent } from 'react';
import {
  Alert, Box, Button, CircularProgress, Slider, Stack, Typography, alpha,
} from '@mui/material';
import AddPhotoAlternateOutlinedIcon from '@mui/icons-material/AddPhotoAlternateOutlined';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutline';
import BlurOnIcon from '@mui/icons-material/BlurOn';
import BrightnessMediumOutlinedIcon from '@mui/icons-material/BrightnessMediumOutlined';
import { getApiErrorMessage } from '../../api/client';
import { removeOnlineShopCover, uploadOnlineShopCover, type OnlineShop } from '../../api/sites';
import { useLocale } from '../../locale/useLocale';
import { safeAlpha } from './shopTheme';
import { ACCEPTED_IMAGES, MAX_UPLOAD_BYTES, prepareImage } from './imageUpload';

const INK = '#0B1220';

interface Props {
  shop: OnlineShop;
  name: string;
  primary: string;
  blur: number;
  overlay: number;
  onEffectsChange: (blur: number, overlay: number) => void;
  onUpdated: (shop: OnlineShop) => void;
  /** Notification de succès (toast de la page). */
  onNotify?: (message: string) => void;
}

export default function ShopCoverEditor({
  shop, name, primary, blur, overlay, onEffectsChange, onUpdated, onNotify,
}: Props) {
  const { tr } = useLocale();
  const inputRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const cover = shop.cover_image || null;
  const veil = Math.max(overlay, 18) / 100;

  const handleFile = async (file?: File | null) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setError(tr('Choisissez une image (JPG, PNG ou WebP).'));
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const { blob, name: filename } = await prepareImage(file, { maxSide: 2000 });
      if (blob.size > MAX_UPLOAD_BYTES) throw new Error(tr('Image trop lourde (8 Mo maximum).'));
      onUpdated(await uploadOnlineShopCover(blob, filename));
      onNotify?.(tr('Photo de couverture enregistrée.'));
    } catch (err) {
      setError(err instanceof Error && !('isAxiosError' in err) ? err.message : getApiErrorMessage(err));
    } finally {
      setBusy(false);
      if (inputRef.current) inputRef.current.value = '';
    }
  };

  const remove = async () => {
    setBusy(true);
    setError(null);
    try {
      onUpdated(await removeOnlineShopCover());
      onNotify?.(tr('Photo de couverture retirée.'));
    } catch (err) {
      setError(getApiErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const onDrop = (e: DragEvent) => {
    e.preventDefault();
    setDragOver(false);
    void handleFile(e.dataTransfer.files?.[0]);
  };

  return (
    <Box>
      <Typography variant="subtitle2">{tr('Photo de couverture')}</Typography>
      <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 1.25 }}>
        {tr('Une photo de votre boutique (devanture, rayons, produits…) affichée en fond de la bannière d\'accueil. Format paysage conseillé.')}
      </Typography>

      <input
        ref={inputRef}
        type="file"
        accept={ACCEPTED_IMAGES}
        hidden
        onChange={(e) => void handleFile(e.target.files?.[0])}
      />

      {/* Aperçu en direct */}
      <Box
        onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
        onDragLeave={() => setDragOver(false)}
        onDrop={onDrop}
        onClick={!cover && !busy ? () => inputRef.current?.click() : undefined}
        sx={{
          position: 'relative',
          overflow: 'hidden',
          isolation: 'isolate',
          borderRadius: 3,
          aspectRatio: { xs: '16 / 10', sm: '16 / 6' },
          bgcolor: cover ? INK : safeAlpha(primary, 0.06),
          border: cover ? 'none' : '2px dashed',
          borderColor: dragOver ? primary : safeAlpha(primary, 0.35),
          cursor: !cover && !busy ? 'pointer' : 'default',
          outline: dragOver && cover ? `3px solid ${primary}` : 'none',
          transition: 'border-color .2s, background-color .2s',
          '&:hover': !cover ? { bgcolor: safeAlpha(primary, 0.1) } : undefined,
        }}
      >
        {cover ? (
          <>
            <Box
              component="img"
              src={cover}
              alt=""
              sx={{
                position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover', zIndex: -2,
                filter: `blur(${blur * 0.6}px) saturate(${blur ? 1.2 : 1.05})`, transform: 'scale(1.12)',
                transition: 'filter .2s',
              }}
            />
            <Box
              sx={{
                position: 'absolute', inset: 0, zIndex: -1, transition: 'background .2s',
                background: `linear-gradient(90deg, ${alpha(INK, Math.min(veil + 0.22, 0.9))} 0%, ${alpha(INK, veil)} 45%, ${alpha(INK, veil * 0.35)} 100%)`,
              }}
            />
            <Stack direction="row" alignItems="center" justifyContent="space-between" sx={{ height: '100%', px: { xs: 2, sm: 3 }, gap: 2 }}>
              <Box sx={{ minWidth: 0, color: '#fff', textShadow: '0 2px 14px rgba(0,0,0,.35)' }}>
                <Typography sx={{ fontWeight: 800, fontSize: { xs: '1.2rem', sm: '1.6rem' }, letterSpacing: '-0.03em', lineHeight: 1.1 }} noWrap>
                  {name || shop.name || tr('Ma boutique')}
                </Typography>
                <Box sx={{ mt: 1, display: 'inline-flex', px: 1.5, py: 0.6, borderRadius: 1.5, bgcolor: primary, fontSize: '0.75rem', fontWeight: 700, textShadow: 'none' }}>
                  {tr('Voir les produits')}
                </Box>
              </Box>
              {blur >= 2 && (
                <Box sx={{ display: { xs: 'none', sm: 'block' }, width: '34%', flexShrink: 0, p: 0.5, borderRadius: 2.5, bgcolor: alpha('#fff', 0.14), border: `1px solid ${alpha('#fff', 0.28)}`, backdropFilter: 'blur(10px)', transform: 'rotate(2deg)' }}>
                  <Box component="img" src={cover} alt="" sx={{ width: '100%', aspectRatio: '5 / 4', objectFit: 'cover', borderRadius: 2, display: 'block' }} />
                </Box>
              )}
            </Stack>
          </>
        ) : (
          <Stack alignItems="center" justifyContent="center" spacing={0.75} sx={{ height: '100%', color: primary, textAlign: 'center', px: 2 }}>
            <AddPhotoAlternateOutlinedIcon sx={{ fontSize: 40 }} />
            <Typography sx={{ fontWeight: 700 }}>{tr('Ajouter une photo de la boutique')}</Typography>
            <Typography variant="caption" color="text.secondary">{tr('Cliquez ou glissez une image ici')}</Typography>
          </Stack>
        )}

        {busy && (
          <Box sx={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center', bgcolor: alpha('#fff', 0.55), backdropFilter: 'blur(3px)' }}>
            <CircularProgress size={32} />
          </Box>
        )}
      </Box>

      <Stack direction="row" spacing={1} sx={{ mt: 1.25 }} flexWrap="wrap" useFlexGap>
        <Button
          size="small"
          variant="outlined"
          startIcon={<AddPhotoAlternateOutlinedIcon />}
          onClick={() => inputRef.current?.click()}
          disabled={busy}
        >
          {cover ? tr('Changer la photo') : tr('Choisir une photo')}
        </Button>
        {cover && (
          <Button size="small" color="error" startIcon={<DeleteOutlineIcon />} onClick={remove} disabled={busy}>
            {tr('Retirer')}
          </Button>
        )}
      </Stack>

      {error && <Alert severity="error" sx={{ mt: 1.25 }} onClose={() => setError(null)}>{error}</Alert>}

      {cover && (
        <Stack direction={{ xs: 'column', md: 'row' }} spacing={{ xs: 1, md: 4 }} sx={{ mt: 2 }}>
          <Box sx={{ flex: 1 }}>
            <Stack direction="row" spacing={1} alignItems="center">
              <BlurOnIcon fontSize="small" color="action" />
              <Typography variant="body2" sx={{ fontWeight: 600, flex: 1 }}>{tr('Flou du fond')}</Typography>
              <Typography variant="caption" color="text.secondary">{blur === 0 ? tr('Net') : `${blur}px`}</Typography>
            </Stack>
            <Slider
              size="small" min={0} max={24} step={1} value={blur}
              onChange={(_, v) => onEffectsChange(v as number, overlay)}
              marks={[{ value: 0 }, { value: 8 }, { value: 16 }, { value: 24 }]}
              aria-label={tr('Flou du fond')}
            />
          </Box>
          <Box sx={{ flex: 1 }}>
            <Stack direction="row" spacing={1} alignItems="center">
              <BrightnessMediumOutlinedIcon fontSize="small" color="action" />
              <Typography variant="body2" sx={{ fontWeight: 600, flex: 1 }}>{tr('Assombrissement')}</Typography>
              <Typography variant="caption" color="text.secondary">{overlay}%</Typography>
            </Stack>
            <Slider
              size="small" min={0} max={85} step={5} value={overlay}
              onChange={(_, v) => onEffectsChange(blur, v as number)}
              aria-label={tr('Assombrissement')}
            />
          </Box>
        </Stack>
      )}
      {cover && (
        <Typography variant="caption" color="text.secondary">
          {tr('La photo est enregistrée dès que vous la choisissez. Le flou et l’assombrissement s’enregistrent avec le bouton « Enregistrer ».')}
        </Typography>
      )}
    </Box>
  );
}
