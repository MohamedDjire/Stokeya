import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, RefreshControl, StyleSheet, Text, View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import * as Print from 'expo-print';
import Page, { PageHeader } from '../components/ui/Page';
import Sheet from '../components/ui/Sheet';
import FadeIn from '../components/ui/FadeIn';
import OperatorLogo from '../components/brand/OperatorLogo';
import { Badge, Button, Card, Chip, ChipRow, EmptyState, LoadingView, Notice, SearchField, Segmented } from '../components/ui/kit';
import { fetchSaleReceipt, fetchSalesPage, type Sale, type SalesQuery } from '../api/sales';
import { getApiErrorMessage } from '../api/errors';
import { OPERATORS, type OperatorCode } from '../payments/operators';
import { colors, radius, spacing, type } from '../theme/colors';
import { formatDate, formatMoney, formatNumber } from '../utils/format';

type Period = 'today' | 'week' | 'month' | 'all';
type Channel = '' | 'pos' | 'shop';

const METHOD_LABELS: Record<string, string> = {
  cash: 'Espèces', mobile_money: 'Mobile Money', card: 'Carte', credit: 'Crédit', other: 'Autre',
};

function isoDay(d: Date) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function periodRange(period: Period): Pick<SalesQuery, 'date_from' | 'date_to'> {
  if (period === 'all') return {};
  const from = new Date();
  if (period === 'week') from.setDate(from.getDate() - 6);
  if (period === 'month') from.setDate(from.getDate() - 29);
  return { date_from: isoDay(from), date_to: isoDay(new Date()) };
}

function paymentLabel(sale: Sale) {
  const op = sale.payment_operator as OperatorCode | undefined;
  if (op && OPERATORS[op]) return OPERATORS[op].label;
  return METHOD_LABELS[sale.payment_method || ''] || sale.payment_method || '—';
}

/** Lignes « Remise caisse : … » ajoutées par le serveur dans les notes de la vente. */
function discountNote(sale: Sale) {
  return (sale.notes || '').split('\n').find((l) => l.startsWith('Remise caisse')) || '';
}

/** Historique de toutes les ventes : caisse et commandes de la boutique en ligne. */
export default function SalesHistoryScreen() {
  const [sales, setSales] = useState<Sale[]>([]);
  const [count, setCount] = useState(0);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [period, setPeriod] = useState<Period>('week');
  const [channel, setChannel] = useState<Channel>('');
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState<Sale | null>(null);
  const requestId = useRef(0);

  const query = useMemo<SalesQuery>(() => ({
    ...periodRange(period),
    ...(channel ? { channel } : {}),
    ...(search.trim() ? { search: search.trim() } : {}),
  }), [period, channel, search]);

  const load = useCallback(async (nextPage = 1) => {
    const id = ++requestId.current;
    try {
      const res = await fetchSalesPage({ ...query, page: nextPage });
      if (id !== requestId.current) return;
      setSales((prev) => (nextPage === 1 ? res.results : [...prev, ...res.results]));
      setCount(res.count);
      setHasMore(res.hasMore);
      setPage(nextPage);
      setError(null);
    } catch (err) {
      if (id === requestId.current) setError(getApiErrorMessage(err));
    } finally {
      if (id === requestId.current) {
        setLoading(false);
        setRefreshing(false);
        setLoadingMore(false);
      }
    }
  }, [query]);

  useEffect(() => {
    setLoading(true);
    const t = setTimeout(() => { void load(1); }, search ? 300 : 0);
    return () => clearTimeout(t);
  }, [load, search]);

  const loadedTotal = sales.reduce((s, x) => s + Number(x.total || 0), 0);

  const printReceipt = async (sale: Sale) => {
    try {
      const receipt = await fetchSaleReceipt(sale.id);
      await Print.printAsync({ html: receipt.html });
    } catch {
      // impression annulée
    }
  };

  return (
    <Page
      scroll={false}
      header={(
        <PageHeader
          title="Historique des ventes"
          subtitle={loading ? 'Chargement…' : `${formatNumber(count)} vente(s)${!hasMore && sales.length ? ` · ${formatMoney(loadedTotal)}` : ''}`}
        >
          <SearchField value={search} onChangeText={setSearch} placeholder="Référence de vente…" />
          <Segmented
            value={period}
            onChange={setPeriod}
            options={[
              { value: 'today', label: 'Aujourd’hui' },
              { value: 'week', label: '7 jours' },
              { value: 'month', label: '30 jours' },
              { value: 'all', label: 'Tout' },
            ]}
            style={{ marginTop: spacing.sm }}
          />
          <ChipRow style={{ marginTop: spacing.sm }}>
            <Chip label="Toutes" selected={!channel} onPress={() => setChannel('')} />
            <Chip label="Caisse" selected={channel === 'pos'} onPress={() => setChannel('pos')} />
            <Chip label="Boutique en ligne" selected={channel === 'shop'} onPress={() => setChannel('shop')} />
          </ChipRow>
        </PageHeader>
      )}
    >
      {error ? <View style={styles.pad}><Notice tone="error" message={error} /></View> : null}
      {loading && !sales.length ? <LoadingView label="Chargement des ventes…" /> : (
        <FlatList
          data={sales}
          keyExtractor={(s) => String(s.id)}
          contentContainerStyle={styles.list}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); void load(1); }} tintColor={colors.primary} colors={[colors.primary]} />}
          ItemSeparatorComponent={() => <View style={{ height: spacing.sm }} />}
          onEndReachedThreshold={0.4}
          onEndReached={() => {
            if (hasMore && !loadingMore && !loading) { setLoadingMore(true); void load(page + 1); }
          }}
          ListFooterComponent={loadingMore ? <ActivityIndicator color={colors.primary} style={{ marginVertical: spacing.lg }} /> : undefined}
          ListHeaderComponent={channel !== 'pos' ? (
            <Text style={styles.hint}>Les commandes en ligne apparaissent ici une fois livrées. Celles en cours sont dans « Commandes en ligne ».</Text>
          ) : undefined}
          ListEmptyComponent={<EmptyState icon="receipt-text-outline" title="Aucune vente" message="Aucune vente sur cette période. Changez la période ou le filtre." />}
          renderItem={({ item, index }) => {
            const op = item.payment_operator as OperatorCode | undefined;
            const discount = Number(item.discount_amount || 0);
            return (
              <FadeIn index={index}>
                <Card onPress={() => setSelected(item)} accessibilityLabel={`Vente ${item.reference}, ${formatMoney(item.total)}`}>
                  <View style={styles.row}>
                    <View style={[styles.icon, { backgroundColor: item.channel === 'shop' ? colors.secondarySoft : colors.primarySoft }]}>
                      <MaterialCommunityIcons
                        name={item.channel === 'shop' ? 'storefront-outline' : 'cash-register'}
                        size={20}
                        color={item.channel === 'shop' ? colors.secondary : colors.primaryDark}
                      />
                    </View>
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text style={styles.ref} numberOfLines={1}>{item.reference}</Text>
                      <Text style={styles.meta} numberOfLines={1}>
                        {formatDate(item.created_at, true)}{item.customer_name ? ` · ${item.customer_name}` : ''}
                      </Text>
                    </View>
                    <View style={{ alignItems: 'flex-end' }}>
                      <Text style={styles.total}>{formatMoney(item.total)}</Text>
                      {discount ? <Text style={styles.discount}>Remise − {formatMoney(discount)}</Text> : null}
                    </View>
                  </View>
                  <View style={styles.tags}>
                    <View style={styles.pay}>
                      {op && OPERATORS[op] ? <OperatorLogo code={op} size={18} /> : (
                        <MaterialCommunityIcons name={item.payment_method === 'cash' ? 'cash' : 'credit-card-outline'} size={16} color={colors.textMuted} />
                      )}
                      <Text style={styles.payText}>{paymentLabel(item)}</Text>
                    </View>
                    <Badge label={item.channel === 'shop' ? 'Boutique en ligne' : 'Caisse'} tone={item.channel === 'shop' ? 'info' : 'neutral'} />
                    {item.payment_status && item.payment_status !== 'paid' ? <Badge label="Non payée" tone="warning" /> : null}
                  </View>
                </Card>
              </FadeIn>
            );
          }}
        />
      )}

      <Sheet
        visible={Boolean(selected)}
        title={selected ? `Vente ${selected.reference}` : ''}
        subtitle={selected ? `${formatDate(selected.created_at, true)}${selected.seller_name ? ` · ${selected.seller_name}` : ''}` : undefined}
        onClose={() => setSelected(null)}
        footer={selected ? (
          <Button label="Imprimer le ticket" icon="printer-outline" onPress={() => void printReceipt(selected)} style={{ flex: 1 }} />
        ) : undefined}
      >
        {selected ? (
          <View>
            {(selected.items || []).map((it) => (
              <View key={it.id} style={styles.line}>
                <Text style={styles.lineQty}>{formatNumber(Number(it.quantity))}×</Text>
                <Text style={styles.lineName} numberOfLines={2}>{it.product_name}</Text>
                <Text style={styles.lineTotal}>{formatMoney(it.total)}</Text>
              </View>
            ))}
            <View style={styles.sep} />
            {Number(selected.discount_amount || 0) ? (
              <View style={styles.sumRow}>
                <Text style={styles.sumLabel}>Remise</Text>
                <Text style={[styles.sumValue, { color: colors.success }]}>− {formatMoney(selected.discount_amount)}</Text>
              </View>
            ) : null}
            <View style={styles.sumRow}>
              <Text style={[styles.sumLabel, styles.strong]}>Total</Text>
              <Text style={[styles.sumValue, styles.strong]}>{formatMoney(selected.total)}</Text>
            </View>
            <View style={styles.sumRow}>
              <Text style={styles.sumLabel}>Paiement</Text>
              <Text style={styles.sumValue}>{paymentLabel(selected)}</Text>
            </View>
            {selected.customer_name ? (
              <View style={styles.sumRow}>
                <Text style={styles.sumLabel}>Client</Text>
                <Text style={styles.sumValue}>{selected.customer_name}</Text>
              </View>
            ) : null}
            {discountNote(selected) ? <View style={{ marginTop: spacing.md }}><Notice tone="info" icon="tag-outline" message={discountNote(selected)} /></View> : null}
          </View>
        ) : null}
      </Sheet>
    </Page>
  );
}

const styles = StyleSheet.create({
  pad: { padding: spacing.md, paddingBottom: 0 },
  list: { padding: spacing.md, paddingBottom: spacing.xxl, flexGrow: 1 },
  hint: { ...type.caption, color: colors.textMuted, marginBottom: spacing.sm },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md - 4 },
  icon: { width: 40, height: 40, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center' },
  ref: { ...type.heading, color: colors.text },
  meta: { ...type.caption, color: colors.textMuted, marginTop: 2 },
  total: { fontSize: 16, fontWeight: '800', color: colors.text },
  discount: { fontSize: 11, fontWeight: '700', color: colors.success, marginTop: 2 },
  tags: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: spacing.sm, marginTop: spacing.sm + 2 },
  pay: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  payText: { ...type.caption, color: colors.text, fontWeight: '700' },
  line: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingVertical: 6 },
  lineQty: { width: 34, fontSize: 13, fontWeight: '800', color: colors.textMuted },
  lineName: { flex: 1, fontSize: 14, color: colors.text },
  lineTotal: { fontSize: 14, fontWeight: '700', color: colors.text },
  sep: { height: StyleSheet.hairlineWidth, backgroundColor: colors.border, marginVertical: spacing.sm },
  sumRow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 4 },
  sumLabel: { fontSize: 14, color: colors.textMuted },
  sumValue: { fontSize: 14, color: colors.text, fontWeight: '600' },
  strong: { fontSize: 16, fontWeight: '800', color: colors.text },
});
