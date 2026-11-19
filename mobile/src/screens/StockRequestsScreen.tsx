import { useCallback, useEffect, useState } from 'react';
import { FlatList, Pressable, RefreshControl, StyleSheet, Text, TextInput, View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import Page, { PageHeader } from '../components/ui/Page';
import PickerField from '../components/ui/PickerField';
import Sheet from '../components/ui/Sheet';
import ProductPicker from '../components/ProductPicker';
import { Badge, Button, Card, EmptyState, Fab, LoadingView, Notice, SearchField } from '../components/ui/kit';
import { Field } from '../components/ui/forms';
import { fetchProducts, type Product } from '../api/auth';
import { fetchWarehousesList, type Warehouse } from '../api/sites';
import {
  approveStockRequest,
  cancelStockRequest,
  createStockRequest,
  fetchStockRequests,
  fulfillStockRequest,
  rejectStockRequest,
  type StockRequest,
} from '../api/stockRequests';
import { getApiErrorMessage } from '../api/errors';
import { colors, radius, spacing, type } from '../theme/colors';
import { formatDate, formatNumber } from '../utils/format';
import { success as hapticSuccess, tap } from '../utils/haptics';
import { assertWritable } from '../subscription/lock';

const TONE: Record<string, 'neutral' | 'warning' | 'info' | 'error' | 'success'> = {
  draft: 'neutral', pending: 'warning', approved: 'info', rejected: 'error', fulfilled: 'success', cancelled: 'neutral',
};

type Action = 'approve' | 'reject' | 'fulfill' | 'cancel';
type Line = { product: Product; quantity: string };

export default function StockRequestsScreen() {
  const [requests, setRequests] = useState<StockRequest[]>([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [busy, setBusy] = useState<{ id: number; action: Action } | null>(null);
  const [warehouses, setWarehouses] = useState<Warehouse[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [open, setOpen] = useState(false);
  const [toWh, setToWh] = useState<number | null>(null);
  const [fromWh, setFromWh] = useState<number | null>(null);
  const [lines, setLines] = useState<Line[]>([]);
  const [notes, setNotes] = useState('');
  const [picker, setPicker] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (q?: string) => {
    try {
      setRequests(await fetchStockRequests(q));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    Promise.all([fetchWarehousesList(), fetchProducts()]).then(([w, p]) => { setWarehouses(w); setProducts(p); }).catch(() => undefined);
  }, []);

  useEffect(() => {
    const t = setTimeout(() => { void load(search.trim() || undefined); }, search ? 280 : 0);
    return () => clearTimeout(t);
  }, [search, load]);

  const start = () => {
    if (!assertWritable()) return;
    setToWh(warehouses[0]?.id ?? null);
    setFromWh(warehouses.find((w) => w.is_default)?.id ?? null);
    setLines([]);
    setNotes('');
    setError(null);
    setOpen(true);
  };

  const create = async () => {
    if (!toWh) return setError('Choisissez l’entrepôt qui reçoit.');
    const valid = lines.filter((l) => Number(l.quantity) > 0);
    if (!valid.length) return setError('Ajoutez au moins un produit.');
    setSaving(true);
    setError(null);
    try {
      await createStockRequest({
        to_warehouse: toWh,
        from_warehouse: fromWh,
        notes: notes.trim() || undefined,
        items: valid.map((l) => ({ product: l.product.id, quantity: l.quantity })),
      });
      hapticSuccess();
      setOpen(false);
      await load(search.trim() || undefined);
    } catch (err) {
      setError(getApiErrorMessage(err, 'Création impossible.'));
    } finally {
      setSaving(false);
    }
  };

  const run = async (id: number, action: Action) => {
    if (!assertWritable()) return;
    setBusy({ id, action });
    try {
      await { approve: approveStockRequest, reject: rejectStockRequest, fulfill: fulfillStockRequest, cancel: cancelStockRequest }[action](id);
      hapticSuccess();
      await load(search.trim() || undefined);
    } catch (err) {
      setError(getApiErrorMessage(err, 'Action impossible.'));
    } finally {
      setBusy(null);
    }
  };

  const whOptions = warehouses.map((w) => ({ value: w.id, label: w.name, subtitle: w.branch_name }));

  return (
    <Page
      scroll={false}
      header={(
        <PageHeader title="Demandes de stock" subtitle="Réapprovisionnement entre entrepôts">
          <SearchField value={search} onChangeText={setSearch} placeholder="Référence ou produit" />
        </PageHeader>
      )}
    >
      {error && !open ? <View style={{ padding: spacing.md, paddingBottom: 0 }}><Notice tone="error" message={error} action="OK" onAction={() => setError(null)} /></View> : null}
      {loading ? <LoadingView /> : (
        <FlatList
          data={requests}
          keyExtractor={(i) => String(i.id)}
          contentContainerStyle={styles.list}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); void load(search.trim() || undefined); }} tintColor={colors.primary} />}
          ItemSeparatorComponent={() => <View style={{ height: spacing.sm }} />}
          ListEmptyComponent={<EmptyState icon="swap-horizontal" title="Aucune demande" message="Un magasin manque de stock ? Demandez-le à l’entrepôt en deux touches." action="Nouvelle demande" onAction={start} />}
          renderItem={({ item }) => {
            const open_ = !['fulfilled', 'cancelled', 'rejected'].includes(item.status);
            const isBusy = (a: Action) => busy?.id === item.id && busy.action === a;
            return (
              <Card>
                <View style={styles.head}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.ref}>{item.reference} · {formatDate(item.created_at)}</Text>
                    <Text style={styles.route} numberOfLines={2}>{item.from_warehouse_name || 'Tout entrepôt'} → {item.to_warehouse_name}</Text>
                  </View>
                  <Badge label={item.status_display} tone={TONE[item.status] || 'neutral'} />
                </View>
                {item.items.map((l) => (
                  <Text key={l.id} style={styles.line}>
                    • {l.product_name} × {formatNumber(l.quantity)}{Number(l.quantity_fulfilled) > 0 ? ` (servi ${formatNumber(l.quantity_fulfilled)})` : ''}
                  </Text>
                ))}
                {item.requested_by_name ? <Text style={styles.by}>Demandé par {item.requested_by_name}</Text> : null}
                {item.notes ? <Text style={styles.by}>« {item.notes} »</Text> : null}
                {open_ ? (
                  <View style={styles.actions}>
                    {['pending', 'draft'].includes(item.status) ? <Button size="sm" variant="secondary" icon="check" label="Approuver" loading={isBusy('approve')} onPress={() => void run(item.id, 'approve')} /> : null}
                    {['approved', 'pending'].includes(item.status) ? <Button size="sm" icon="truck-fast-outline" label="Servir" loading={isBusy('fulfill')} onPress={() => void run(item.id, 'fulfill')} /> : null}
                    {['pending', 'draft'].includes(item.status) ? <Button size="sm" variant="danger" label="Rejeter" loading={isBusy('reject')} onPress={() => void run(item.id, 'reject')} /> : null}
                    <Button size="sm" variant="ghost" label="Annuler" loading={isBusy('cancel')} onPress={() => void run(item.id, 'cancel')} />
                  </View>
                ) : null}
              </Card>
            );
          }}
        />
      )}
      <Fab label="Demande" onPress={start} />

      <Sheet
        visible={open && !picker}
        title="Nouvelle demande"
        onClose={() => setOpen(false)}
        footer={<Button label="Envoyer la demande" icon="send" onPress={() => void create()} loading={saving} style={{ flex: 1 }} />}
      >
        {error ? <View style={{ marginBottom: spacing.md }}><Notice tone="error" message={error} /></View> : null}
        <PickerField label="Pour (reçoit le stock)" icon="map-marker-outline" value={toWh} onChange={(v) => setToWh(v as number | null)} options={whOptions} />
        <PickerField label="Depuis (facultatif)" icon="warehouse" allowClear placeholder="N’importe quel entrepôt" value={fromWh} onChange={(v) => setFromWh(v as number | null)} options={whOptions.filter((o) => o.value !== toWh)} />
        <View style={styles.linesHead}>
          <Text style={styles.label}>Produits ({lines.length})</Text>
          <Button size="sm" variant="secondary" icon="plus" label="Ajouter" onPress={() => setPicker(true)} />
        </View>
        {lines.map((l) => (
          <View key={l.product.id} style={styles.row}>
            <Text style={styles.rowName} numberOfLines={2}>{l.product.name}</Text>
            <TextInput
              value={l.quantity}
              onChangeText={(v) => setLines((prev) => prev.map((x) => (x.product.id === l.product.id ? { ...x, quantity: v.replace(/[^0-9.]/g, '') } : x)))}
              keyboardType="decimal-pad"
              accessibilityLabel={`Quantité de ${l.product.name}`}
              style={styles.qty}
            />
            <Pressable onPress={() => { tap(); setLines((prev) => prev.filter((x) => x.product.id !== l.product.id)); }} accessibilityRole="button" accessibilityLabel={`Retirer ${l.product.name}`} style={styles.remove}>
              <MaterialCommunityIcons name="trash-can-outline" size={20} color={colors.textMuted} />
            </Pressable>
          </View>
        ))}
        {!lines.length ? <EmptyState compact icon="package-variant" title="Aucun produit" /> : null}
        <View style={{ height: spacing.sm }} />
        <Field label="Note" value={notes} onChangeText={setNotes} multiline placeholder="Ex. urgent pour samedi" />
      </Sheet>
      <ProductPicker
        visible={picker}
        products={products}
        onSelect={(p) => setLines((prev) => (prev.some((l) => l.product.id === p.id) ? prev : [...prev, { product: p, quantity: '1' }]))}
        onDismiss={() => setPicker(false)}
      />
    </Page>
  );
}

const styles = StyleSheet.create({
  list: { padding: spacing.md, paddingBottom: 110, flexGrow: 1 },
  head: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm, marginBottom: spacing.sm },
  ref: { ...type.caption, color: colors.textMuted },
  route: { ...type.heading, color: colors.text, marginTop: 2 },
  line: { ...type.small, color: colors.text, marginTop: 2 },
  by: { ...type.small, color: colors.textMuted, marginTop: spacing.xs },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginTop: spacing.md },
  label: { ...type.caption, color: colors.textMuted },
  linesHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginVertical: spacing.sm },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingVertical: spacing.sm, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
  rowName: { flex: 1, ...type.bodyStrong, color: colors.text },
  qty: { width: 76, height: 44, borderRadius: radius.sm + 2, borderWidth: 1, borderColor: colors.borderStrong, textAlign: 'center', fontSize: 16, fontWeight: '800', color: colors.text },
  remove: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
});
