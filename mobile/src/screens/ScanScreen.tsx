import { useState } from 'react';
import { Image, Modal, StyleSheet, Text, View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Page, { PageHeader } from '../components/ui/Page';
import { Badge, Button, Card, KeyValue, Notice, SearchField } from '../components/ui/kit';
import BarcodeScanner from '../components/BarcodeScanner';
import { fetchProductByBarcode } from '../api/products';
import type { Product } from '../api/auth';
import { API_BASE_URL } from '../config/api';
import { colors, radius, spacing, type } from '../theme/colors';
import { formatMoney, formatNumber } from '../utils/format';
import { wholesaleTiers } from '../utils/pricing';
import { error as hapticError } from '../utils/haptics';
import type { AppStackParamList } from '../navigation/types';

function imageUrl(image: string | null | undefined) {
  if (!image) return undefined;
  if (/^(https?:|file:|data:|blob:)/.test(image)) return image;
  return `${API_BASE_URL.replace(/\/api\/v1\/?$/, '')}${image.startsWith('/') ? '' : '/'}${image}`;
}

/** Recherche d'un produit par code-barres : caméra, douchette USB / Bluetooth ou saisie. */
export default function ScanScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<AppStackParamList>>();
  const insets = useSafeAreaInsets();
  const [code, setCode] = useState('');
  const [product, setProduct] = useState<Product | null>(null);
  const [notFound, setNotFound] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [scanner, setScanner] = useState(false);

  const lookup = async (barcode: string) => {
    const trimmed = barcode.trim();
    if (!trimmed) return;
    setLoading(true);
    setProduct(null);
    setNotFound(null);
    try {
      setProduct(await fetchProductByBarcode(trimmed));
      setCode(trimmed);
    } catch {
      hapticError();
      setNotFound(trimmed);
    } finally {
      setLoading(false);
    }
  };

  const tiers = product ? wholesaleTiers(product) : [];
  const img = imageUrl(product?.image);
  const stock = Number(product?.total_stock || 0);

  return (
    <Page header={<PageHeader title="Scanner" subtitle="Retrouver un produit par son code" />}>
      <View style={styles.hero}>
        <View style={styles.heroIcon}><MaterialCommunityIcons name="barcode-scan" size={40} color={colors.primary} /></View>
        <Button label="Scanner avec la caméra" icon="camera" size="lg" onPress={() => setScanner(true)} fullWidth />
        <Text style={styles.or}>ou saisissez / douchette</Text>
        <SearchField value={code} onChangeText={setCode} onSubmit={() => void lookup(code)} placeholder="Code-barres ou référence" style={{ alignSelf: 'stretch' }} />
        <Button label="Rechercher" variant="outline" icon="magnify" onPress={() => void lookup(code)} loading={loading} disabled={!code.trim()} style={{ alignSelf: 'stretch', marginTop: spacing.sm }} />
      </View>

      {notFound ? (
        <Notice
          tone="warning"
          title="Produit inconnu"
          message={`Aucun produit n’a le code ${notFound}. Voulez-vous le créer ?`}
          action="Créer"
          onAction={() => navigation.navigate('ProductCreate')}
        />
      ) : null}

      {product ? (
        <Card style={{ marginTop: spacing.md }}>
          <View style={styles.productHead}>
            {img ? <Image source={{ uri: img }} style={styles.image} /> : (
              <View style={[styles.image, styles.imageEmpty]}><MaterialCommunityIcons name="package-variant" size={30} color={colors.primary} /></View>
            )}
            <View style={{ flex: 1 }}>
              <Text style={styles.name}>{product.name}</Text>
              <Text style={styles.price}>{formatMoney(product.sale_price)}</Text>
              <Badge label={stock <= 0 ? 'Rupture' : `${formatNumber(stock)} en stock`} tone={stock <= 0 ? 'error' : stock <= Number(product.min_stock || 0) ? 'warning' : 'success'} style={{ marginTop: 6 }} />
            </View>
          </View>
          <View style={styles.divider} />
          <KeyValue label="Code-barres" value={product.barcodes?.find((b) => b.is_primary)?.code || product.barcodes?.[0]?.code || code} />
          <KeyValue label="Référence" value={product.sku || '—'} />
          <KeyValue label="Catégorie" value={product.category_name || '—'} />
          {tiers.map((t) => <KeyValue key={t.min_qty} label={`Prix de gros dès ${t.min_qty}`} value={formatMoney(t.unit_price)} color={colors.success} />)}
          {product.track_batches ? <KeyValue label="Suivi" value="Par lots" /> : null}
          <Button label="Modifier le produit" icon="pencil-outline" variant="secondary" onPress={() => navigation.navigate('ProductEdit', { productId: product.id })} style={{ marginTop: spacing.md }} />
        </Card>
      ) : null}

      <Modal visible={scanner} animationType="slide" onRequestClose={() => setScanner(false)}>
        <View style={{ flex: 1, paddingTop: insets.top, backgroundColor: '#000' }}>
          <BarcodeScanner onScan={(c) => { setScanner(false); setCode(c); void lookup(c); }} onClose={() => setScanner(false)} />
        </View>
      </Modal>
    </Page>
  );
}

const styles = StyleSheet.create({
  hero: {
    alignItems: 'center', gap: spacing.sm, padding: spacing.lg, borderRadius: radius.xl,
    backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, marginBottom: spacing.md,
  },
  heroIcon: { width: 80, height: 80, borderRadius: 40, backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center', marginBottom: spacing.sm },
  or: { ...type.small, color: colors.textMuted, marginVertical: spacing.xs },
  productHead: { flexDirection: 'row', gap: spacing.md, alignItems: 'center' },
  image: { width: 84, height: 84, borderRadius: radius.md, backgroundColor: colors.secondarySoft },
  imageEmpty: { alignItems: 'center', justifyContent: 'center', backgroundColor: colors.primarySoft },
  name: { ...type.heading, color: colors.text },
  price: { fontSize: 20, fontWeight: '800', color: colors.primaryDark, marginTop: 2 },
  divider: { height: StyleSheet.hairlineWidth, backgroundColor: colors.border, marginVertical: spacing.md },
});
