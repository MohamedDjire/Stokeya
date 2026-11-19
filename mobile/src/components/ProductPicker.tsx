import { useMemo, useState } from 'react';
import { FlatList, Modal, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { Product } from '../api/auth';
import { API_BASE_URL } from '../config/api';
import { PageHeader } from './ui/Page';
import { EmptyState, ListItem, SearchField } from './ui/kit';
import BarcodeScanner from './BarcodeScanner';
import { colors, spacing } from '../theme/colors';
import { formatMoney, formatNumber } from '../utils/format';

function imageUrl(image: string | null | undefined) {
  if (!image) return undefined;
  if (/^(https?:|file:|data:|blob:)/.test(image)) return image;
  return `${API_BASE_URL.replace(/\/api\/v1\/?$/, '')}${image.startsWith('/') ? '' : '/'}${image}`;
}

/** Sélecteur de produit plein écran : recherche (nom, référence, code-barres) ou scan. */
export default function ProductPicker({
  visible, products, onSelect, onDismiss, title = 'Choisir un produit',
}: {
  visible: boolean;
  products: Product[];
  onSelect: (product: Product) => void;
  onDismiss: () => void;
  title?: string;
}) {
  const insets = useSafeAreaInsets();
  const [query, setQuery] = useState('');
  const [scan, setScan] = useState(false);

  const options = useMemo(() => {
    const q = query.trim().toLowerCase();
    const sorted = [...products].sort((a, b) => a.name.localeCompare(b.name, 'fr'));
    if (!q) return sorted;
    return sorted.filter((p) => p.name.toLowerCase().includes(q)
      || (p.sku || '').toLowerCase().includes(q)
      || (p.barcodes || []).some((b) => (b.code || '').toLowerCase().includes(q)));
  }, [products, query]);

  const pick = (p: Product) => {
    onSelect(p);
    setQuery('');
    onDismiss();
  };

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onDismiss} presentationStyle="fullScreen">
      {scan ? (
        <View style={{ flex: 1, paddingTop: insets.top, backgroundColor: '#000' }}>
          <BarcodeScanner
            onClose={() => setScan(false)}
            onScan={(code) => {
              setScan(false);
              const found = products.find((p) => p.barcodes?.some((b) => b.code === code) || p.sku === code);
              if (found) pick(found);
              else setQuery(code);
            }}
          />
        </View>
      ) : (
        <View style={styles.page}>
          <PageHeader
            title={title}
            subtitle={`${formatNumber(products.length)} produits`}
            back
            onBack={onDismiss}
            actions={[{ icon: 'barcode-scan', label: 'Scanner le code-barres', onPress: () => setScan(true) }]}
          >
            <SearchField value={query} onChangeText={setQuery} placeholder="Nom, référence ou code-barres" autoFocus />
          </PageHeader>
          <FlatList
            data={options}
            keyExtractor={(item) => String(item.id)}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={{ paddingBottom: insets.bottom + spacing.xl, flexGrow: 1 }}
            ItemSeparatorComponent={() => <View style={styles.sep} />}
            ListEmptyComponent={<EmptyState icon="magnify" title="Aucun produit" message="Vérifiez l’orthographe ou scannez le code-barres." />}
            renderItem={({ item }) => (
              <ListItem
                image={imageUrl(item.image)}
                icon={item.image ? undefined : 'package-variant'}
                title={item.name}
                subtitle={[item.sku, formatMoney(item.sale_price)].filter(Boolean).join(' · ')}
                meta={item.total_stock != null ? `Stock : ${formatNumber(item.total_stock)}` : undefined}
                onPress={() => pick(item)}
              />
            )}
          />
        </View>
      )}
    </Modal>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.surface },
  sep: { height: StyleSheet.hairlineWidth, backgroundColor: colors.border, marginLeft: 80 },
});
