import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  Avatar,
  Box,
  Button,
  ButtonBase,
  Chip,
  Fab,
  IconButton,
  InputAdornment,
  Skeleton,
  Stack,
  TextField,
  Typography,
  alpha,
  useMediaQuery,
  useTheme,
} from '@mui/material';
import { DataGrid, type GridColDef } from '@mui/x-data-grid';
import AddIcon from '@mui/icons-material/Add';
import SearchIcon from '@mui/icons-material/Search';
import UploadFileIcon from '@mui/icons-material/UploadFile';
import EditIcon from '@mui/icons-material/EditOutlined';
import Inventory2OutlinedIcon from '@mui/icons-material/Inventory2Outlined';
import PageHeader from '../components/PageHeader';
import ProductFormDialog from '../components/ProductFormDialog';
import { fetchProducts, type Product } from '../api/auth';
import { formatCurrency, formatNumber } from '../utils/format';
import { mediaUrl } from '../utils/media';
import { STOCK_STATUS_COLORS, STOCK_STATUS_HEX, STOCK_STATUS_LABELS, resolveStockStatus, type StockStatus } from '../utils/stock';
import { useLocale } from '../locale/useLocale';
import { assertWritable } from '../subscription/lock';
import { staggerFadeUp } from '../theme/motion';

type Filter = 'all' | StockStatus;

function statusOf(p: Product): StockStatus {
  const qty = Number(p.total_stock || 0);
  const raw = (p.stock_status || resolveStockStatus(qty, p.min_stock)) as StockStatus;
  return raw in STOCK_STATUS_LABELS ? raw : resolveStockStatus(qty, p.min_stock);
}

export default function ProductsPage() {
  const navigate = useNavigate();
  const { tr, version } = useLocale();
  void version;
  const theme = useTheme();
  const isPhone = useMediaQuery(theme.breakpoints.down('sm'));
  const [rows, setRows] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<Product | null>(null);

  const load = useCallback((q?: string) => {
    setLoading(true);
    fetchProducts(q)
      .then((data) => setRows(Array.isArray(data) ? data : []))
      .catch(() => setRows([]))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    const t = setTimeout(() => load(search), 300);
    return () => clearTimeout(t);
  }, [search, load]);

  const counts = useMemo(() => {
    const c = { all: rows.length, ok: 0, low: 0, out_of_stock: 0 };
    rows.forEach((r) => { c[statusOf(r)] += 1; });
    return c;
  }, [rows]);

  const visible = useMemo(
    () => (filter === 'all' ? rows : rows.filter((r) => statusOf(r) === filter)),
    [rows, filter],
  );

  const openNew = () => {
    if (!assertWritable()) return;
    setEditing(null);
    setDialogOpen(true);
  };
  const openEdit = (p: Product) => {
    setEditing(p);
    setDialogOpen(true);
  };

  // Ouverture directe du formulaire via /products?new=1 (assistant, raccourcis)
  const [searchParams, setSearchParams] = useSearchParams();
  useEffect(() => {
    if (searchParams.get('new') !== '1') return;
    setSearchParams((sp) => { sp.delete('new'); return sp; }, { replace: true });
    openNew();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams]);

  const columns: GridColDef<Product>[] = [
    {
      field: 'image',
      headerName: '',
      width: 64,
      sortable: false,
      renderCell: (params) => (
        <Avatar variant="rounded" src={mediaUrl(params.value)} sx={{ width: 40, height: 40, borderRadius: '10px', bgcolor: '#EEF1F5', color: 'text.disabled' }}>
          <Inventory2OutlinedIcon fontSize="small" />
        </Avatar>
      ),
    },
    {
      field: 'name',
      headerName: tr('Produit'),
      flex: 1,
      minWidth: 200,
      renderCell: (params) => (
        <Box sx={{ lineHeight: 1.25, py: 0.75, minWidth: 0 }}>
          <Typography noWrap sx={{ fontWeight: 600, fontSize: '0.88rem' }}>{params.row.name}</Typography>
          <Typography noWrap sx={{ fontSize: '0.75rem', color: 'text.secondary' }}>
            {[params.row.category_name ? tr(params.row.category_name) : null, params.row.sku].filter(Boolean).join(' · ') || '—'}
          </Typography>
        </Box>
      ),
    },
    {
      field: 'sale_price',
      headerName: tr('Prix'),
      width: 170,
      sortable: true,
      valueGetter: (v) => Number(v || 0),
      renderCell: (params) => {
        const wholesale = Number(params.row.wholesale_price || 0);
        const minQty = Number(params.row.wholesale_min_qty || 10);
        return (
          <Stack spacing={0} sx={{ lineHeight: 1.2, py: 0.75 }}>
            <Typography sx={{ fontWeight: 700, fontSize: '0.88rem' }}>{formatCurrency(params.row.sale_price)}</Typography>
            {wholesale > 0 && (
              <Typography variant="caption" color="success.main" fontWeight={700}>
                {formatCurrency(wholesale)} {tr('dès')} {minQty}
                {(params.row.wholesale_tiers?.length ?? 0) > 1 ? ` · +${(params.row.wholesale_tiers?.length ?? 1) - 1} ${tr('paliers')}` : ''}
              </Typography>
            )}
          </Stack>
        );
      },
    },
    {
      field: 'total_stock',
      headerName: tr('Stock'),
      width: 150,
      valueGetter: (v) => Number(v || 0),
      renderCell: (params) => {
        const status = statusOf(params.row);
        return (
          <Chip
            size="small"
            label={`${formatNumber(Number(params.row.total_stock || 0))} · ${tr(STOCK_STATUS_LABELS[status])}`}
            color={STOCK_STATUS_COLORS[status]}
            variant="outlined"
            sx={{ fontWeight: 600 }}
          />
        );
      },
    },
    {
      field: 'actions',
      headerName: '',
      width: 60,
      sortable: false,
      renderCell: (params) => (
        <IconButton size="small" onClick={(e) => { e.stopPropagation(); openEdit(params.row); }} aria-label={tr('Modifier')}>
          <EditIcon fontSize="small" />
        </IconButton>
      ),
    },
  ];

  const filters: Array<{ key: Filter; label: string; color?: string }> = [
    { key: 'all', label: tr('Tous') },
    { key: 'ok', label: tr('En stock'), color: STOCK_STATUS_HEX.ok },
    { key: 'low', label: tr('Stock faible'), color: STOCK_STATUS_HEX.low },
    { key: 'out_of_stock', label: tr('Rupture'), color: STOCK_STATUS_HEX.out_of_stock },
  ];

  return (
    <Box>
      <PageHeader
        title="Produits"
        subtitle={`${rows.length} produit(s)`}
        action={
          <Stack direction="row" spacing={1}>
            <Button
              variant="outlined"
              startIcon={<UploadFileIcon />}
              onClick={() => { if (!assertWritable()) return; navigate('/products/import'); }}
              sx={{ flex: { xs: 1, sm: 'none' } }}
            >
              {tr('Importer')}
            </Button>
            <Button variant="contained" startIcon={<AddIcon />} onClick={openNew} sx={{ flex: { xs: 1, sm: 'none' } }}>
              {tr('Nouveau produit')}
            </Button>
          </Stack>
        }
      />

      <Stack direction={{ xs: 'column', md: 'row' }} spacing={1.5} alignItems={{ md: 'center' }} sx={{ mb: 2 }}>
        <TextField
          placeholder={tr('Rechercher par nom, référence ou code-barres…')}
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          size="small"
          sx={{ maxWidth: { md: 420 }, '& .MuiOutlinedInput-root': { borderRadius: 999, bgcolor: 'background.paper' } }}
          fullWidth
          InputProps={{
            startAdornment: (
              <InputAdornment position="start">
                <SearchIcon />
              </InputAdornment>
            ),
          }}
        />
        <Stack direction="row" spacing={0.75} sx={{ overflowX: 'auto', pb: 0.25, scrollbarWidth: 'none' }}>
          {filters.map((f) => {
            const active = filter === f.key;
            return (
              <Chip
                key={f.key}
                clickable
                onClick={() => setFilter(f.key)}
                label={(
                  <Stack direction="row" spacing={0.75} alignItems="center">
                    {f.color && <Box sx={{ width: 7, height: 7, borderRadius: '50%', bgcolor: f.color }} />}
                    <span>{f.label}</span>
                    <Box component="span" sx={{ opacity: 0.7, fontWeight: 600 }}>{counts[f.key]}</Box>
                  </Stack>
                )}
                sx={{
                  fontWeight: 700,
                  flexShrink: 0,
                  bgcolor: active ? 'text.primary' : 'background.paper',
                  color: active ? 'background.paper' : 'text.primary',
                  border: '1px solid',
                  borderColor: active ? 'text.primary' : 'divider',
                  '&:hover': { bgcolor: active ? 'text.primary' : 'action.hover' },
                }}
              />
            );
          })}
        </Stack>
      </Stack>

      {isPhone ? (
        <Stack spacing={1}>
          {loading && rows.length === 0 && Array.from({ length: 6 }).map((_, i) => (
            <Skeleton key={i} variant="rounded" height={72} sx={{ borderRadius: '14px' }} />
          ))}
          {!loading && visible.length === 0 && (
            <Box sx={{ textAlign: 'center', py: 6, color: 'text.secondary' }}>
              <Inventory2OutlinedIcon sx={{ fontSize: 40, opacity: 0.4, mb: 1 }} />
              <Typography fontWeight={700}>{rows.length ? tr('Aucun produit dans ce filtre') : tr('Aucun produit pour le moment')}</Typography>
              {!rows.length && (
                <Button variant="contained" startIcon={<AddIcon />} onClick={openNew} sx={{ mt: 2, borderRadius: 999 }}>
                  {tr('Ajouter mon premier produit')}
                </Button>
              )}
            </Box>
          )}
          {visible.map((p, index) => {
            const status = statusOf(p);
            return (
              <ButtonBase
                key={p.id}
                onClick={() => openEdit(p)}
                sx={{
                  ...staggerFadeUp(Math.min(index, 12), 30),
                  display: 'flex',
                  justifyContent: 'flex-start',
                  textAlign: 'left',
                  gap: 1.5,
                  p: 1.25,
                  borderRadius: '14px',
                  bgcolor: 'background.paper',
                  border: '1px solid',
                  borderColor: 'divider',
                  borderLeft: `3px solid ${STOCK_STATUS_HEX[status]}`,
                }}
              >
                <Avatar variant="rounded" src={mediaUrl(p.image)} sx={{ width: 52, height: 52, borderRadius: '10px', bgcolor: '#EEF1F5', color: 'text.disabled' }}>
                  <Inventory2OutlinedIcon />
                </Avatar>
                <Box sx={{ flex: 1, minWidth: 0 }}>
                  <Typography noWrap sx={{ fontWeight: 700, fontSize: '0.9rem' }}>{p.name}</Typography>
                  <Typography noWrap sx={{ fontSize: '0.75rem', color: 'text.secondary' }}>
                    {p.category_name ? tr(p.category_name) : tr('Sans catégorie')}
                  </Typography>
                </Box>
                <Box sx={{ textAlign: 'right', flexShrink: 0 }}>
                  <Typography sx={{ fontWeight: 800, fontSize: '0.9rem' }}>{formatCurrency(p.sale_price)}</Typography>
                  <Typography sx={{ fontSize: '0.75rem', fontWeight: 700, color: STOCK_STATUS_HEX[status] }}>
                    {formatNumber(Number(p.total_stock || 0))} {tr('en stock')}
                  </Typography>
                </Box>
              </ButtonBase>
            );
          })}
          <Fab
            color="primary"
            onClick={openNew}
            aria-label={tr('Nouveau produit')}
            sx={{ position: 'fixed', right: 18, bottom: 'calc(20px + env(safe-area-inset-bottom))', zIndex: 1100, boxShadow: `0 10px 26px ${alpha(theme.palette.primary.main, 0.45)}` }}
          >
            <AddIcon />
          </Fab>
        </Stack>
      ) : (
        <Box sx={{ height: 620, bgcolor: 'background.paper', borderRadius: '14px', border: '1px solid', borderColor: 'divider', overflow: 'hidden' }}>
          <DataGrid
            rows={visible}
            columns={columns}
            loading={loading}
            rowHeight={60}
            disableRowSelectionOnClick
            onRowClick={(params) => openEdit(params.row as Product)}
            pageSizeOptions={[10, 25, 50, 100]}
            initialState={{ pagination: { paginationModel: { pageSize: 25 } } }}
            localeText={{ noRowsLabel: rows.length ? tr('Aucun produit dans ce filtre') : tr('Aucun produit — cliquez sur « Nouveau produit »') }}
            sx={{
              border: 'none',
              '& .MuiDataGrid-row': { cursor: 'pointer', transition: 'background-color .15s' },
              '& .MuiDataGrid-cell': { display: 'flex', alignItems: 'center' },
              '& .MuiDataGrid-columnHeaders': { bgcolor: 'action.hover' },
            }}
          />
        </Box>
      )}

      <ProductFormDialog
        open={dialogOpen}
        product={editing}
        onClose={() => setDialogOpen(false)}
        onSaved={(opts) => {
          if (!opts?.keepOpen) setDialogOpen(false);
          load(search);
        }}
      />
    </Box>
  );
}
