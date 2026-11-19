import { useCallback, useEffect, useState } from 'react';
import { FlatList, Pressable, RefreshControl, StyleSheet, Text, TextInput, View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import Page, { PageHeader } from '../components/ui/Page';
import PickerField from '../components/ui/PickerField';
import Sheet from '../components/ui/Sheet';
import ProductPicker from '../components/ProductPicker';
import { Badge, Button, Card, Chip, ChipRow, EmptyState, Fab, LoadingView, Notice } from '../components/ui/kit';
import { fetchProducts, type Product } from '../api/auth';
import { createPurchaseOrder, fetchPurchaseOrders, receivePurchaseOrder, type PurchaseOrder } from '../api/purchases';
import { fetchSuppliers, type Supplier } from '../api/suppliers';
import { fetchWarehouses, type WarehouseItem } from '../api/stock';
import { getApiErrorMessage } from '../api/errors';
import { colors, radius, spacing, type } from '../theme/colors';
import { formatDate, formatMoney, formatNumber } from '../utils/format';
import { confirmAsync } from '../utils/alert';
import { success as hapticSuccess, tap } from '../utils/haptics';
import { assertWritable } from '../subscription/lock';

const STATUS: Record<string, { label: string; tone: 'neutral' | 'info' | 'warning' | 'success' | 'error' }> = {
  draft: { label: 'Brouillon', tone: 'neutral' },
  pending: { label: 'En attente', tone: 'warning' },
  validated: { label: 'Validée', tone: 'info' },
  ordered: { label: 'Commandée', tone: 'info' },
  partial: { label: 'Partielle', tone: 'warning' },
  received: { label: 'Reçue', tone: 'success' },
  cancelled: { label: 'Annulée', tone: 'error' },
};

type Line = { product: Product; quantity: string; unit_price: string };

export default function PurchasesScreen() {
  const [orders, setOrders] = useState<PurchaseOrder[]>([]);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [warehouses, setWarehouses] = useState<WarehouseItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [filter, setFilter] = useState<'open' | 'all'>('open');
  const [creating, setCreating] = useState(false);
  const [supplierId, setSupplierId] = useState<number | null>(null);
  const [lines, setLines] = useState<Line[]>([]);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const [o, s, p, w] = await Promise.all([fetchPurchaseOrders(), fetchSuppliers(), fetchProducts(), fetchWarehouses()]);
      setOrders(o);
      setSuppliers(s);
      setProducts(p);
      setWarehouses(w);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  const visible = orders.filter((o) => filter === 'all' || !['received', 'cancelled'].includes(o.status));
  const total = lines.reduce((s, l) => s + Number(l.quantity || 0) * Number(l.unit_price || 0), 0);

  const startCreate = () => {
    if (!assertWritable()) return;
    setSupplierId(suppliers[0]?.id ?? null);
    setLines([]);
    setError(null);
    setCreating(true);
  };

  const addLine = (p: Product) => setLines((prev) => (prev.some((l) => l.product.id === p.id)
    ? prev
    : [...prev, { product: p, quantity: '1', unit_price: String(Number(p.purchase_price || 0) || '') }]));

  const create = async () => {
    if (!supplierId) return setError('Choisissez un fournisseur.');
    const valid = lines.filter((l) => Number(l.quantity) > 0);
    if (!valid.length) return setError('Ajoutez au moins un produit.');
    setSaving(true);
    setError(null);
    try {
      await createPurchaseOrder({
        supplier_id: supplierId,
        items: valid.map((l) => ({ product_id: l.product.id, quantity: l.quantity, unit_price: l.unit_price || undefined })),
      });
      hapticSuccess();
      setCreating(false);
      setNotice('Commande fournisseur créée.');
      await load();
    } catch (err) {
      setError(getApiErrorMessage(err, 'Commande impossible.'));
    } finally {
      setSaving(false);
    }
  };

  const receive = async (order: PurchaseOrder) => {
    if (!assertWritable()) return;
    const wh = warehouses.find((w) => w.is_default) || warehouses[0];
    if (!wh) return;
    const ok = await confirmAsync('Réceptionner la commande ?', `Tout le reste à recevoir entrera dans « ${wh.name} ».`, 'Réceptionner');
    if (!ok) return;
    setBusyId(order.id);
    try {
      await receivePurchaseOrder(order.id, {
        warehouse_id: wh.id,
        items: order.items
          .map((i) => ({ order_item_id: i.id, quantity_received: String(Number(i.quantity) - Number(i.quantity_received)) }))
          .filter((i) => Number(i.quantity_received) > 0),
      });
      hapticSuccess();
      setNotice('Marchandises réceptionnées, stock mis à jour.');
      await load();
    } catch (err) {
      setNotice(getApiErrorMessage(err, 'Réception impossible.'));
    } finally {
      setBusyId(null);
    }
  };

  return (
    <Page
      scroll={false}
      header={(
        <PageHeader title="Achats" subtitle="Commandes fournisseurs et réceptions">
          <ChipRow>
            <Chip label="En cours" selected={filter === 'open'} onPress={() => setFilter('open')} count={orders.filter((o) => !['received', 'cancelled'].includes(o.status)).length} />
            <Chip label="Toutes" selected={filter === 'all'} onPress={() => setFilter('all')} count={orders.length} />
          </ChipRow>
        </PageHeader>
      )}
    >
      {notice ? <View style={{ padding: spacing.md, paddingBottom: 0 }}><Notice tone="success" message={notice} action="OK" onAction={() => setNotice(null)} /></View> : null}
      {loading ? <LoadingView /> : (
        <FlatList
          data={visible}
          keyExtractor={(i) => String(i.id)}
          contentContainerStyle={styles.list}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); void load(); }} tintColor={colors.primary} />}
          ItemSeparatorComponent={() => <View style={{ height: spacing.sm }} />}
          ListEmptyComponent={<EmptyState icon="cart-arrow-down" title={filter === 'open' ? 'Aucune commande en cours' : 'Aucune commande'} message="Commandez chez vos fournisseurs puis réceptionnez : le stock se met à jour tout seul." action="Nouvelle commande" onAction={startCreate} />}
          renderItem={({ item }) => {
            const st = STATUS[item.status] || { label: item.status, tone: 'neutral' as const };
            const open = !['received', 'cancelled'].includes(item.status);
            return (
              <Card>
                <View style={styles.head}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.ref}>{item.reference}</Text>
                    <Text style={styles.supplier} numberOfLines={1}>{item.supplier_name}</Text>
                  </View>
                  <Badge label={st.label} tone={st.tone} />
                </View>
                <Text style={styles.items} numberOfLines={2}>
                  {item.items.map((i) => `${i.product_name} × ${formatNumber(i.quantity)}`).join(', ')}
                </Text>
                <View style={styles.foot}>
                  <Text style={styles.date}>{formatDate(item.created_at)}</Text>
                  <Text style={styles.total}>{formatMoney(item.total)}</Text>
                </View>
                {open ? (
                  <Button label="Réceptionner" icon="truck-check-outline" size="sm" onPress={() => void receive(item)} loading={busyId === item.id} style={{ marginTop: spacing.md, alignSelf: 'flex-start' }} />
                ) : null}
              </Card>
            );
          }}
        />
      )}
      <Fab label="Commande" onPress={startCreate} />

      <Sheet
        visible={creating && !pickerOpen}
        title="Nouvelle commande"
        subtitle={lines.length ? `${lines.length} produit(s) · ${formatMoney(total)}` : 'Choisissez le fournisseur et les produits'}
        onClose={() => setCreating(false)}
        footer={<Button label="Créer la commande" icon="check" onPress={() => void create()} loading={saving} style={{ flex: 1 }} />}
      >
        {error ? <View style={{ marginBottom: spacing.md }}><Notice tone="error" message={error} /></View> : null}
        {suppliers.length ? (
          <PickerField label="Fournisseur" icon="truck-outline" value={supplierId} onChange={(v) => setSupplierId(v as number | null)} options={suppliers.map((s) => ({ value: s.id, label: s.name, subtitle: s.phone }))} />
        ) : (
          <Notice tone="warning" message="Ajoutez d’abord un fournisseur (Plus › Fournisseurs)." />
        )}
        <View style={styles.linesHead}>
          <Text style={styles.label}>Produits</Text>
          <Button size="sm" variant="secondary" icon="plus" label="Ajouter" onPress={() => setPickerOpen(true)} />
        </View>
        {lines.map((l) => (
          <View key={l.product.id} style={styles.line}>
            <Text style={styles.lineName} numberOfLines={2}>{l.product.name}</Text>
            <View style={styles.lineInputs}>
              <TextInput
                value={l.quantity}
                onChangeText={(v) => setLines((prev) => prev.map((x) => (x.product.id === l.product.id ? { ...x, quantity: v.replace(/[^0-9.]/g, '') } : x)))}
                keyboardType="decimal-pad"
                placeholder="Qté"
                accessibilityLabel={`Quantité de ${l.product.name}`}
                style={[styles.input, { width: 64 }]}
              />
              <Text style={styles.times}>×</Text>
              <TextInput
                value={l.unit_price}
                onChangeText={(v) => setLines((prev) => prev.map((x) => (x.product.id === l.product.id ? { ...x, unit_price: v.replace(/[^0-9.]/g, '') } : x)))}
                keyboardType="decimal-pad"
                placeholder="Prix"
                accessibilityLabel={`Prix d’achat de ${l.product.name}`}
                style={[styles.input, { flex: 1 }]}
              />
              <Pressable onPress={() => { tap(); setLines((prev) => prev.filter((x) => x.product.id !== l.product.id)); }} accessibilityRole="button" accessibilityLabel={`Retirer ${l.product.name}`} style={styles.remove}>
                <MaterialCommunityIcons name="trash-can-outline" size={20} color={colors.textMuted} />
              </Pressable>
            </View>
          </View>
        ))}
        {!lines.length ? <EmptyState compact icon="package-variant" title="Aucun produit" /> : null}
      </Sheet>
      <ProductPicker visible={pickerOpen} products={products} onSelect={addLine} onDismiss={() => setPickerOpen(false)} title="Produit à commander" />
    </Page>
  );
}

const styles = StyleSheet.create({
  list: { padding: spacing.md, paddingBottom: 110, flexGrow: 1 },
  head: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm },
  ref: { ...type.caption, color: colors.textMuted },
  supplier: { ...type.heading, color: colors.text },
  items: { ...type.small, color: colors.textMuted, marginTop: spacing.sm },
  foot: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: spacing.sm },
  date: { ...type.caption, color: colors.textSubtle, fontWeight: '500' },
  total: { fontSize: 17, fontWeight: '800', color: colors.text },
  label: { ...type.caption, color: colors.textMuted },
  linesHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginVertical: spacing.sm },
  line: { paddingVertical: spacing.sm, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
  lineName: { ...type.bodyStrong, color: colors.text, marginBottom: 6 },
  lineInputs: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  input: {
    height: 44, borderRadius: radius.sm + 2, borderWidth: 1, borderColor: colors.borderStrong,
    paddingHorizontal: spacing.sm + 2, fontSize: 15, color: colors.text, textAlign: 'center',
  },
  times: { color: colors.textMuted, fontWeight: '700' },
  remove: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
});
