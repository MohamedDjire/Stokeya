import { useEffect, useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Page, { PageHeader } from '../components/ui/Page';
import { Badge, Button, Card, EmptyState, ListItem, LoadingView, Notice, SearchField, SectionHeader, StatTile } from '../components/ui/kit';
import ProductPicker from '../components/ProductPicker';
import { fetchProducts, type Product } from '../api/auth';
import { fetchProductTraceability, type ProductTraceability } from '../api/products';
import { MOVEMENT_LABELS } from '../api/stock';
import { getApiErrorMessage } from '../api/errors';
import { colors, radius, spacing, type } from '../theme/colors';
import { formatDate, formatNumber } from '../utils/format';

/** Où se trouve un produit, dans quels lots, et tout ce qui lui est arrivé. */
export default function TraceabilityScreen() {
  const [products, setProducts] = useState<Product[]>([]);
  const [product, setProduct] = useState<Product | null>(null);
  const [trace, setTrace] = useState<ProductTraceability | null>(null);
  const [loading, setLoading] = useState(false);
  const [picker, setPicker] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState('');

  useEffect(() => { fetchProducts().then(setProducts).catch(() => undefined); }, []);

  const select = async (p: Product) => {
    setProduct(p);
    setLoading(true);
    setTrace(null);
    setError(null);
    try {
      setTrace(await fetchProductTraceability(p.id));
    } catch (err) {
      setError(getApiErrorMessage(err, 'Traçabilité indisponible.'));
    } finally {
      setLoading(false);
    }
  };

  const totalQty = trace?.stock_levels.reduce((s, l) => s + Number(l.quantity || 0), 0) ?? 0;
  const movements = useMemo(() => {
    const q = filter.trim().toLowerCase();
    const list = trace?.movements || [];
    return q ? list.filter((m) => `${m.reference} ${m.warehouse_name} ${m.notes} ${MOVEMENT_LABELS[m.movement_type] || ''}`.toLowerCase().includes(q)) : list;
  }, [trace, filter]);

  return (
    <Page header={<PageHeader title="Traçabilité" subtitle="Emplacements, lots et historique" />}>
      <Card onPress={() => setPicker(true)} accessibilityLabel={product ? `Produit : ${product.name}. Changer` : 'Choisir un produit'}>
        <ListItem
          icon={product ? 'package-variant-closed' : 'magnify'}
          title={product ? product.name : 'Choisir un produit'}
          subtitle={product ? (product.sku || 'Sans référence') : 'Recherche ou scan du code-barres'}
          style={{ paddingHorizontal: 0, paddingVertical: 0, minHeight: 48 }}
          chevron
        />
      </Card>

      {error ? <View style={{ marginTop: spacing.md }}><Notice tone="error" message={error} /></View> : null}
      {loading ? <LoadingView /> : null}

      {!product && !loading ? (
        <EmptyState icon="timeline-text-outline" title="Suivez un produit de bout en bout" message="Stock par entrepôt, numéros de lot, dates d’expiration et chaque mouvement avec son auteur." action="Choisir un produit" onAction={() => setPicker(true)} />
      ) : null}

      {trace ? (
        <>
          <View style={styles.kpis}>
            <StatTile label="Stock total" value={formatNumber(totalQty)} icon="cube-outline" style={styles.kpi} />
            <StatTile label="Emplacements" value={formatNumber(trace.stock_levels.length)} icon="warehouse" color={colors.secondary} style={styles.kpi} />
            <StatTile label="Lots" value={formatNumber(trace.batches.length)} icon="barcode" color={colors.accent} style={styles.kpi} />
          </View>

          <SectionHeader title="Stock par entrepôt" />
          <View style={styles.group}>
            {trace.stock_levels.length ? trace.stock_levels.map((l, i) => (
              <View key={l.warehouse_id}>
                {i > 0 ? <View style={styles.sep} /> : null}
                <ListItem icon="warehouse" iconColor={colors.secondary} title={l.warehouse_name} subtitle={l.branch_name} right={<Text style={styles.qty}>{formatNumber(l.quantity)}</Text>} />
              </View>
            )) : <EmptyState compact icon="warehouse" title="Aucun stock enregistré" />}
          </View>

          {trace.batches.length ? (
            <>
              <SectionHeader title="Lots" />
              <View style={styles.group}>
                {trace.batches.map((b, i) => {
                  const expired = b.expiry_date && new Date(b.expiry_date) < new Date();
                  return (
                    <View key={b.id}>
                      {i > 0 ? <View style={styles.sep} /> : null}
                      <ListItem
                        icon="barcode"
                        iconColor={colors.accent}
                        title={`Lot ${b.batch_number}`}
                        subtitle={`Quantité : ${formatNumber(b.quantity)}`}
                        right={b.expiry_date ? <Badge label={`${expired ? 'Expiré' : 'Exp.'} ${formatDate(b.expiry_date)}`} tone={expired ? 'error' : 'neutral'} /> : undefined}
                      />
                    </View>
                  );
                })}
              </View>
            </>
          ) : null}

          <SectionHeader title={`Mouvements (${trace.movements.length})`} />
          {trace.movements.length > 6 ? <SearchField value={filter} onChangeText={setFilter} placeholder="Filtrer (référence, entrepôt…)" style={{ marginBottom: spacing.sm }} /> : null}
          <View style={styles.timeline}>
            {movements.length ? movements.slice(0, 50).map((m) => {
              const qty = Number(m.quantity);
              const incoming = ['in', 'purchase', 'return'].includes(m.movement_type) || (m.movement_type === 'adjustment' && qty > 0);
              return (
                <View key={m.id} style={styles.event} accessible accessibilityLabel={`${MOVEMENT_LABELS[m.movement_type] || m.movement_type}, ${formatNumber(Math.abs(qty))}, ${m.warehouse_name}, ${formatDate(m.created_at, true)}`}>
                  <View style={[styles.dot, { backgroundColor: incoming ? colors.success : colors.error }]} />
                  <View style={{ flex: 1 }}>
                    <View style={styles.eventHead}>
                      <Text style={styles.eventTitle}>{MOVEMENT_LABELS[m.movement_type] || m.movement_type}</Text>
                      <Text style={[styles.eventQty, { color: incoming ? colors.success : colors.error }]}>{incoming ? '+' : '−'}{formatNumber(Math.abs(qty))}</Text>
                    </View>
                    <Text style={styles.eventMeta}>{[m.warehouse_name, m.reference || m.notes].filter(Boolean).join(' · ')}</Text>
                    <Text style={styles.eventDate}>{formatDate(m.created_at, true)}{m.created_by ? ` · ${m.created_by}` : ''}</Text>
                  </View>
                </View>
              );
            }) : <EmptyState compact icon="swap-vertical" title="Aucun mouvement" />}
          </View>
          <Button label="Changer de produit" icon="swap-horizontal" variant="outline" onPress={() => setPicker(true)} style={{ marginTop: spacing.lg }} />
        </>
      ) : null}

      <ProductPicker visible={picker} products={products} onSelect={(p) => void select(p)} onDismiss={() => setPicker(false)} />
    </Page>
  );
}

const styles = StyleSheet.create({
  kpis: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginTop: spacing.md },
  kpi: { flexBasis: '30%', flexGrow: 1, minWidth: 100 },
  group: { borderRadius: radius.lg, overflow: 'hidden', borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  sep: { height: StyleSheet.hairlineWidth, backgroundColor: colors.border, marginLeft: 72 },
  qty: { fontSize: 17, fontWeight: '800', color: colors.text },
  timeline: { borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, padding: spacing.md },
  event: { flexDirection: 'row', gap: spacing.md, paddingBottom: spacing.md, marginBottom: spacing.sm, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
  dot: { width: 12, height: 12, borderRadius: 6, marginTop: 5 },
  eventHead: { flexDirection: 'row', justifyContent: 'space-between', gap: spacing.sm },
  eventTitle: { ...type.bodyStrong, color: colors.text },
  eventQty: { fontSize: 15, fontWeight: '800' },
  eventMeta: { ...type.small, color: colors.textMuted, marginTop: 2 },
  eventDate: { ...type.caption, color: colors.textSubtle, fontWeight: '500', marginTop: 2 },
});
