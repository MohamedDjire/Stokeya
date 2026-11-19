import { useEffect, useMemo, useState } from 'react';
import { FlatList, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import Page, { PageHeader } from '../components/ui/Page';
import { Button, Chip, ChipRow, EmptyState, LoadingView, SearchField, Segmented } from '../components/ui/kit';
import { fetchProducts, type Product } from '../api/auth';
import { colors, radius, spacing, type } from '../theme/colors';
import { Alert } from '../utils/alert';
import { code128Svg } from '../utils/barcode';
import { formatMoney } from '../utils/format';
import { tap } from '../utils/haptics';

type Size = 'small' | 'medium' | 'large';
const SIZES: Record<Size, { cols: number; h: number; name: number; price: number; bar: number }> = {
  small: { cols: 4, h: 30, name: 8, price: 11, bar: 26 },
  medium: { cols: 3, h: 40, name: 10, price: 14, bar: 34 },
  large: { cols: 2, h: 55, name: 13, price: 20, bar: 44 },
};

const escape = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] as string));

function barcodeOf(p: Product) {
  return p.barcodes?.find((b) => b.is_primary)?.code || p.barcodes?.[0]?.code || p.sku || String(p.id);
}

function buildHtml(items: Array<{ product: Product; copies: number }>, size: Size, showPrice: boolean) {
  const s = SIZES[size];
  const cells = items.flatMap(({ product, copies }) => Array.from({ length: copies }, () => `
    <div class="label">
      <div class="name">${escape(product.name)}</div>
      ${showPrice ? `<div class="price">${escape(formatMoney(product.sale_price))}</div>` : ''}
      <div class="bar">${code128Svg(barcodeOf(product), { height: s.bar })}</div>
      <div class="code">${escape(barcodeOf(product))}</div>
    </div>`)).join('');
  return `<!doctype html><html><head><meta charset="utf-8"><style>
    @page { margin: 8mm; }
    body { font-family: -apple-system, Segoe UI, Roboto, Arial, sans-serif; margin: 0; }
    .grid { display: grid; grid-template-columns: repeat(${s.cols}, 1fr); gap: 3mm; }
    .label { border: 1px dashed #bbb; border-radius: 2mm; padding: 2mm; height: ${s.h}mm; box-sizing: border-box;
      display: flex; flex-direction: column; justify-content: space-between; overflow: hidden; page-break-inside: avoid; }
    .name { font-size: ${s.name}pt; font-weight: 700; line-height: 1.15; max-height: 2.4em; overflow: hidden; }
    .price { font-size: ${s.price}pt; font-weight: 800; }
    .bar svg { display: block; }
    .code { font-size: 7pt; text-align: center; letter-spacing: 1px; color: #333; }
  </style></head><body><div class="grid">${cells}</div></body></html>`;
}

/** Étiquettes prix + code-barres, imprimables ou exportées en PDF. */
export default function LabelsScreen() {
  const [products, setProducts] = useState<Product[]>([]);
  const [search, setSearch] = useState('');
  const [copies, setCopies] = useState<Record<number, number>>({});
  const [size, setSize] = useState<Size>('medium');
  const [showPrice, setShowPrice] = useState(true);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<null | 'print' | 'pdf'>(null);

  useEffect(() => {
    fetchProducts().then(setProducts).finally(() => setLoading(false));
  }, []);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return products;
    return products.filter((p) => p.name.toLowerCase().includes(q) || (p.sku || '').toLowerCase().includes(q) || barcodeOf(p).includes(q));
  }, [products, search]);

  const selection = products.filter((p) => copies[p.id]).map((p) => ({ product: p, copies: copies[p.id] }));
  const total = selection.reduce((s, i) => s + i.copies, 0);

  const setCount = (id: number, n: number) => {
    tap();
    setCopies((prev) => {
      const next = { ...prev };
      if (n <= 0) delete next[id];
      else next[id] = Math.min(n, 200);
      return next;
    });
  };

  const print = async () => {
    setBusy('print');
    try {
      await Print.printAsync({ html: buildHtml(selection, size, showPrice) });
    } catch {
      Alert.alert('Impression', 'Impossible d’ouvrir l’impression sur cet appareil.');
    } finally {
      setBusy(null);
    }
  };

  const exportPdf = async () => {
    setBusy('pdf');
    try {
      const { uri } = await Print.printToFileAsync({ html: buildHtml(selection, size, showPrice) });
      if (await Sharing.isAvailableAsync()) await Sharing.shareAsync(uri, { mimeType: 'application/pdf', dialogTitle: 'Étiquettes Stokeya', UTI: 'com.adobe.pdf' });
      else Alert.alert('PDF créé', uri);
    } catch {
      Alert.alert('PDF', 'Création du PDF impossible.');
    } finally {
      setBusy(null);
    }
  };

  return (
    <Page
      scroll={false}
      header={(
        <PageHeader
          title="Étiquettes"
          subtitle={total ? `${total} étiquette(s) · ${selection.length} produit(s)` : 'Prix et codes-barres à imprimer'}
          actions={total ? [{ icon: 'close-circle-outline', label: 'Tout désélectionner', onPress: () => setCopies({}) }] : []}
        >
          <SearchField value={search} onChangeText={setSearch} placeholder="Rechercher un produit" />
          <ChipRow style={{ paddingTop: spacing.sm }}>
            <Chip label="Tout sélectionner" icon="checkbox-multiple-marked-outline" onPress={() => setCopies(Object.fromEntries(filtered.map((p) => [p.id, Math.max(1, copies[p.id] || 1)])))} />
            <Chip label={showPrice ? 'Avec prix' : 'Sans prix'} icon={showPrice ? 'tag-outline' : 'tag-off-outline'} selected={showPrice} onPress={() => setShowPrice((v) => !v)} />
          </ChipRow>
        </PageHeader>
      )}
    >
      {loading ? <LoadingView /> : (
        <FlatList
          data={filtered}
          keyExtractor={(i) => String(i.id)}
          contentContainerStyle={styles.list}
          ItemSeparatorComponent={() => <View style={{ height: spacing.sm }} />}
          keyboardShouldPersistTaps="handled"
          ListEmptyComponent={<EmptyState icon="label-outline" title="Aucun produit" />}
          renderItem={({ item }) => {
            const n = copies[item.id] || 0;
            return (
              <Pressable
                onPress={() => setCount(item.id, n ? 0 : 1)}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: n > 0 }}
                accessibilityLabel={`${item.name}, ${n} étiquette(s)`}
                style={[styles.row, n > 0 && styles.rowOn]}
              >
                <MaterialCommunityIcons name={n ? 'checkbox-marked' : 'checkbox-blank-outline'} size={24} color={n ? colors.primary : colors.textSubtle} />
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={styles.name} numberOfLines={2}>{item.name}</Text>
                  <Text style={styles.meta} numberOfLines={1}>{formatMoney(item.sale_price)} · {barcodeOf(item)}</Text>
                </View>
                {n > 0 ? (
                  <View style={styles.stepper}>
                    <Pressable onPress={() => setCount(item.id, n - 1)} accessibilityRole="button" accessibilityLabel="Une étiquette de moins" style={styles.step}>
                      <MaterialCommunityIcons name="minus" size={18} color={colors.text} />
                    </Pressable>
                    <Text style={styles.count}>{n}</Text>
                    <Pressable onPress={() => setCount(item.id, n + 1)} accessibilityRole="button" accessibilityLabel="Une étiquette de plus" style={styles.step}>
                      <MaterialCommunityIcons name="plus" size={18} color={colors.text} />
                    </Pressable>
                  </View>
                ) : null}
              </Pressable>
            );
          }}
        />
      )}
      {total > 0 ? (
        <View style={styles.footer}>
          <Segmented
            value={size}
            onChange={setSize}
            options={[{ value: 'small', label: 'Petit' }, { value: 'medium', label: 'Moyen' }, { value: 'large', label: 'Grand' }]}
            style={{ marginBottom: spacing.sm }}
          />
          <View style={{ flexDirection: 'row', gap: spacing.sm }}>
            {Platform.OS !== 'web' ? <Button label="PDF" icon="file-pdf-box" variant="outline" onPress={() => void exportPdf()} loading={busy === 'pdf'} /> : null}
            <Button label={`Imprimer ${total} étiquette${total > 1 ? 's' : ''}`} icon="printer" onPress={() => void print()} loading={busy === 'print'} style={{ flex: 1 }} />
          </View>
        </View>
      ) : null}
    </Page>
  );
}

const styles = StyleSheet.create({
  list: { padding: spacing.md, paddingBottom: 180, flexGrow: 1 },
  row: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.md - 4, minHeight: 64, padding: spacing.sm + 4,
    borderRadius: radius.lg, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border,
  },
  rowOn: { borderColor: colors.primary, backgroundColor: colors.primarySoft },
  name: { ...type.bodyStrong, color: colors.text },
  meta: { ...type.small, color: colors.textMuted },
  stepper: { flexDirection: 'row', alignItems: 'center', borderRadius: radius.pill, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  step: { width: 38, height: 38, alignItems: 'center', justifyContent: 'center' },
  count: { minWidth: 26, textAlign: 'center', fontSize: 15, fontWeight: '800', color: colors.text },
  footer: {
    position: 'absolute', left: 0, right: 0, bottom: 0, padding: spacing.md, paddingBottom: spacing.lg,
    backgroundColor: colors.surface, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border,
  },
});
