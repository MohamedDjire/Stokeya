import { Box, ButtonBase, Stack } from '@mui/material';
import GridViewOutlinedIcon from '@mui/icons-material/GridViewOutlined';
import QrCodeScannerOutlinedIcon from '@mui/icons-material/QrCodeScannerOutlined';
import LocalShippingOutlinedIcon from '@mui/icons-material/LocalShippingOutlined';
import { useLocale } from '../../locale/useLocale';
import { SHOP, SHOP_EASE } from './shopTheme';

interface Props {
  value: number;
  onChange: (v: number) => void;
  primary: string;
}

/** Sélecteur segmenté compact : Catalogue · Commande rapide · Suivi */
export default function ShopNavTabs({ value, onChange, primary }: Props) {
  const { tr, version } = useLocale();
  void version;
  const items = [
    { icon: <GridViewOutlinedIcon sx={{ fontSize: 17 }} />, label: tr('Catalogue') },
    { icon: <QrCodeScannerOutlinedIcon sx={{ fontSize: 17 }} />, label: tr('Commande rapide') },
    { icon: <LocalShippingOutlinedIcon sx={{ fontSize: 17 }} />, label: tr('Suivi') },
  ];

  return (
    <Box
      role="tablist"
      sx={{
        position: 'relative',
        display: 'inline-flex',
        width: { xs: '100%', sm: 'auto' },
        p: 0.5,
        borderRadius: 999,
        bgcolor: '#fff',
        border: '1px solid',
        borderColor: SHOP.line,
      }}
    >
      {/* Pastille animée */}
      <Box
        aria-hidden
        sx={{
          position: 'absolute',
          top: 4,
          bottom: 4,
          left: 4,
          width: 'calc((100% - 8px) / 3)',
          borderRadius: 999,
          bgcolor: primary,
          transform: `translateX(${value * 100}%)`,
          transition: `transform .35s ${SHOP_EASE}`,
          boxShadow: '0 4px 12px rgba(0,0,0,.12)',
        }}
      />
      <Stack direction="row" sx={{ position: 'relative', width: '100%' }}>
        {items.map((item, index) => {
          const active = index === value;
          return (
            <ButtonBase
              key={item.label}
              role="tab"
              aria-selected={active}
              onClick={() => onChange(index)}
              sx={{
                flex: 1,
                minWidth: { sm: 150 },
                height: 36,
                px: { xs: 1, sm: 2 },
                gap: 0.75,
                borderRadius: 999,
                fontSize: { xs: '0.78rem', sm: '0.84rem' },
                fontWeight: 700,
                whiteSpace: 'nowrap',
                color: active ? '#fff' : SHOP.muted,
                transition: 'color .25s',
                '&:hover': { color: active ? '#fff' : SHOP.ink },
                '& svg': { display: { xs: index === 1 ? 'none' : 'inline-block', sm: 'inline-block' } },
              }}
            >
              {item.icon}
              {item.label}
            </ButtonBase>
          );
        })}
      </Stack>
    </Box>
  );
}
