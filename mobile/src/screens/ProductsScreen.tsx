import { useCallback, useEffect, useMemo, useState } from 'react';
import { FlatList, Image, Pressable, RefreshControl, StyleSheet, Text, View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import Page, { PageHeader } from '../components/ui/Page';
import { Badge, Chip, ChipRow, EmptyState, Fab, LoadingView, SearchField } from '../components/ui/kit';
import { fetchProducts, type Product } from '../api/auth';
import { cacheInvalidate, cachePeek } from '../api/cache';
import { API_BASE_URL } from '../config/api';
import { colors, radius, spacing, type } from '../theme/colors';
import { formatMoney, formatNumber } from '../utils/format';
import { tap } from '../utils/haptics';
import { wholesaleTiers } from '../utils/pricing';
import { useResponsive } from '../hooks/useResponsive';
import { assertWritable } from '../subscription/lock';
import type { AppStackParamList } from '../navigation/types';

type Filter = 'all' | 'low' | 'out' | 'wholesale';

function imageUrl(image: string | null | undefined) {
  if (!image) return undefined;
  if (/^(https?:|file:|data:|blob:)/.test(image)) return image;
  return `${API_BASE_URL.replace(/\/api\/v1\/?$/, '')}${image.startsWith('/') ? '' : '/'}${image}`;
}

function stockState(p: Product): 'out' | 'low' | 'ok' {
  const qty = Number(p.total_stock || 0);
  if (qty <= 0) return 'out';
  if (qty <= Number(p.min_stock || 0)) return 'low';
  return 'ok';
}

export default function ProductsScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<AppStackParamList>>();
  const { isTablet } = useResponsive();
  const [products, setProducts] = useState<Product[]>(() => cachePeek<Product[]>('products:') ?? []);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  const [category, setCategory] = useState<string | null>(null);
  const [loading, setLoading] = useState(() => !(cachePeek<Product[]>('products:')?.length));
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async (query?: string) => {
    try {
      setProducts(await fetchProducts(query));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    const t = setTimeout(() => { void load(search.trim() || undefined); }, search ? 280 : 0);
    return () => clearTimeout(t);
  }, [search, load]);

  // Retour depuis le formulaire : on rafraîchit la liste.
  useFocusEffect(useCallback(() => { void load(search.trim() || undefined); }, [load, search]));

  const categories = useMemo(() => {
    const names = new Set<string>();
    products.forEach((p) => { if (p.category_name) names.add(p.category_name); });
    return Array.from(names).sort((a, b) => a.localeCompare(b, 'fr'));
  }, [products]);

  const counts = useMemo(() => ({
    low: products.filter((p) => stockState(p) === 'low').length,
    out: products.filter((p) => stockState(p) === 'out').length,
    wholesale: products.filter((p) => wholesaleTiers(p).length > 0).length,
  }), [products]);

  const visible = useMemo(() => products.filter((p) => {
    if (category && p.category_name !== category) return false;
    if (filter === 'low') return stockState(p) === 'low';
    if (filter === 'out') return stockState(p) === 'out';
    if (filter === 'wholesale') return wholesaleTiers(p).length > 0;
    return true;
  }), [products, filter, category]);

  const openCreate = () => { if (assertWritable()) navigation.navigate('ProductCreate'); };
  const openEdit = (id: number) => { if (assertWritable()) navigation.navigate('ProductEdit', { productId: id }); };

  const renderItem = ({ item }: { item: Product }) => {
    const img = imageUrl(item.image);
    const state = stockState(item);
    const tiers = wholesaleTiers(item);
    const best = tiers[tiers.length - 1];
    const stockLabel = state === 'out' ? 'Rupture' : `${formatNumber(item.total_stock)} ${item.unit_name || ''}`.trim();
    return (
      <Pressable
        onPress={() => { tap(); openEdit(item.id); }}
        accessibilityRole="button"
        accessibilityLabel={`${item.name}, ${formatMoney(item.sale_price)}, stock ${stockLabel}`}
        accessibilityHint="Ouvre la fiche pour modifier"
        style={({ pressed }) => [styles.row, isTablet && styles.rowTablet, pressed && styles.pressed]}
      >
        {img ? (
          <Image source={{ uri: img }} style={styles.thumb} accessibilityIgnoresInvertColors />
        ) : (
          <View style={[styles.thumb, styles.thumbEmpty]}>
            <MaterialCommunityIcons name="package-variant" size={24} color={colors.primary} />
          </View>
        )}
        <View style={styles.body}>
          <Text style={styles.name} numberOfLines={2} maxFontSizeMultiplier={1.4}>{item.name}</Text>
          <Text style={styles.meta} numberOfLines={1} maxFontSizeMultiplier={1.4}>
            {[item.category_name, item.sku].filter(Boolean).join(' · ') || 'Sans catégorie'}
          </Text>
          <View style={styles.badges}>
            <Badge
              label={stockLabel}
              tone={state === 'out' ? 'error' : state === 'low' ? 'warning' : 'neutral'}
              icon={state === 'ok' ? 'cube-outline' : 'alert-outline'}
            />
            {best ? (
              <Badge
                label={tiers.length > 1 ? `Gros · ${tiers.length} paliers` : `Gros dès ${best.min_qty}`}
                tone="success"
                icon="tag-multiple-outline"
              />
            ) : null}
          </View>
        </View>
        <View style={styles.priceCol}>
          <Text style={styles.price} maxFontSizeMultiplier={1.3}>{formatMoney(item.sale_price)}</Text>
          {best ? <Text style={styles.priceWholesale}>dès {formatMoney(tiers[0].unit_price)}</Text> : null}
        </View>
      </Pressable>
    );
  };

  return (
    <Page
      scroll={false}
      header={(
        <PageHeader
          back={false}
          title="Produits"
          subtitle={`${formatNumber(products.length)} article${products.length > 1 ? 's' : ''}`}
          actions={[
            { icon: 'barcode-scan', label: 'Scanner un produit', onPress: () => navigation.navigate('Scan') },
            { icon: 'file-import-outline', label: 'Importer des produits', onPress: () => navigation.navigate('ProductImport') },
          ]}
        >
          <SearchField value={search} onChangeText={setSearch} placeholder="Nom, référence ou code-barres" />
          <ChipRow style={{ paddingTop: spacing.sm }}>
            <Chip label="Tous" selected={filter === 'all' && !category} onPress={() => { setFilter('all'); setCategory(null); }} />
            <Chip label="Stock bas" icon="alert-outline" count={counts.low} selected={filter === 'low'} onPress={() => setFilter(filter === 'low' ? 'all' : 'low')} />
            <Chip label="Ruptures" icon="close-octagon-outline" count={counts.out} selected={filter === 'out'} onPress={() => setFilter(filter === 'out' ? 'all' : 'out')} />
            <Chip label="Prix de gros" icon="tag-multiple-outline" count={counts.wholesale} selected={filter === 'wholesale'} onPress={() => setFilter(filter === 'wholesale' ? 'all' : 'wholesale')} />
            {categories.map((c) => (
              <Chip key={c} label={c} selected={category === c} onPress={() => setCategory(category === c ? null : c)} />
            ))}
          </ChipRow>
        </PageHeader>
      )}
    >
      {loading ? (
        <LoadingView label="Chargement du catalogue…" />
      ) : (
        <FlatList
          data={visible}
          key={isTablet ? 'grid' : 'list'}
          numColumns={isTablet ? 2 : 1}
          columnWrapperStyle={isTablet ? { gap: spacing.sm + 2 } : undefined}
          keyExtractor={(item) => String(item.id)}
          renderItem={renderItem}
          contentContainerStyle={styles.list}
          ItemSeparatorComponent={isTablet ? () => <View style={{ height: spacing.sm + 2 }} /> : () => <View style={styles.sep} />}
          refreshControl={(
            <RefreshControl
              refreshing={refreshing}
              tintColor={colors.primary}
              colors={[colors.primary]}
              onRefresh={() => { setRefreshing(true); cacheInvalidate('products:'); void load(search.trim() || undefined); }}
            />
          )}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          initialNumToRender={14}
          windowSize={9}
          removeClippedSubviews
          ListEmptyComponent={(
            search || filter !== 'all' || category ? (
              <EmptyState icon="magnify" title="Aucun résultat" message="Essayez un autre mot ou retirez les filtres." />
            ) : (
              <EmptyState
                icon="package-variant-plus"
                title="Votre catalogue est vide"
                message="Ajoutez votre premier produit en 10 secondes : un nom, un prix, c’est tout."
                action="Ajouter un produit"
                onAction={openCreate}
              />
            )
          )}
        />
      )}
      <Fab label="Nouveau" onPress={openCreate} />
    </Page>
  );
}

const styles = StyleSheet.create({
  list: { padding: spacing.md, paddingBottom: 110, flexGrow: 1 },
  row: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.md - 4, padding: spacing.sm + 4,
    backgroundColor: colors.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border,
  },
  rowTablet: { flex: 1 },
  pressed: { backgroundColor: colors.surfaceAlt, transform: [{ scale: 0.99 }] },
  sep: { height: spacing.sm },
  thumb: { width: 64, height: 64, borderRadius: radius.md, backgroundColor: colors.secondarySoft },
  thumbEmpty: { alignItems: 'center', justifyContent: 'center', backgroundColor: colors.primarySoft },
  body: { flex: 1, minWidth: 0, gap: 2 },
  name: { ...type.bodyStrong, color: colors.text },
  meta: { ...type.small, color: colors.textMuted },
  badges: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 4 },
  priceCol: { alignItems: 'flex-end', maxWidth: 110 },
  price: { fontSize: 16, fontWeight: '800', color: colors.text },
  priceWholesale: { fontSize: 11.5, fontWeight: '700', color: colors.success, marginTop: 2 },
});
