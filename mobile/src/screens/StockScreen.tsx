import { useCallback, useEffect, useState } from 'react';
import { FlatList, Image, Pressable, RefreshControl, StyleSheet, Text, View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import Page, { PageHeader } from '../components/ui/Page';
import PickerField from '../components/ui/PickerField';
import { Badge, Button, Card, Chip, ChipRow, EmptyState, ListItem, LoadingView, Notice, SearchField, StatTile, type IconName } from '../components/ui/kit';
import { fetchProducts, type Product } from '../api/auth';
import { getApiErrorMessage } from '../api/errors';
import {
  cancelTransfer,
  fetchInventorySessions,
  fetchStockAlerts,
  fetchStockDashboard,
  fetchStockListItems,
  fetchStockMovements,
  fetchStockTransfers,
  fetchWarehouses,
  INVENTORY_STATUS_LABELS,
  MOVEMENT_LABELS,
  receiveTransfer,
  shipTransfer,
  TRANSFER_STATUS_LABELS,
  type InventorySession,
  type StockAlert,
  type StockDashboardData,
  type StockListItem,
  type StockMovementItem,
  type StockTransfer,
  type WarehouseItem,
} from '../api/stock';
import { cacheInvalidate } from '../api/cache';
import { API_BASE_URL } from '../config/api';
import StockTransferDialog from '../components/StockTransferDialog';
import StockEntryExitDialog from '../components/StockEntryExitDialog';
import InventorySessionDialog from '../components/InventorySessionDialog';
import { colors, radius, spacing, type } from '../theme/colors';
import { assertWritable } from '../subscription/lock';
import { formatDate, formatMoneyCompact, formatNumber } from '../utils/format';
import { tap } from '../utils/haptics';
import { useResponsive } from '../hooks/useResponsive';

type TabKey = 'stock' | 'movements' | 'transfers' | 'inventory' | 'alerts';

const STATUS: Record<string, { label: string; tone: 'success' | 'warning' | 'error' }> = {
  ok: { label: 'OK', tone: 'success' },
  low: { label: 'Faible', tone: 'warning' },
  out_of_stock: { label: 'Rupture', tone: 'error' },
};

function imageUrl(image: string | null | undefined) {
  if (!image) return undefined;
  if (/^(https?:|file:|data:|blob:)/.test(image)) return image;
  return `${API_BASE_URL.replace(/\/api\/v1\/?$/, '')}${image.startsWith('/') ? '' : '/'}${image}`;
}

export default function StockScreen() {
  const { isTablet } = useResponsive();
  const [warehouses, setWarehouses] = useState<WarehouseItem[]>([]);
  const [warehouse, setWarehouse] = useState<WarehouseItem | null>(null);
  const [tab, setTab] = useState<TabKey>('stock');
  const [dashboard, setDashboard] = useState<StockDashboardData | null>(null);
  const [items, setItems] = useState<StockListItem[]>([]);
  const [listLoading, setListLoading] = useState(false);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [movements, setMovements] = useState<StockMovementItem[]>([]);
  const [transfers, setTransfers] = useState<StockTransfer[]>([]);
  const [inventories, setInventories] = useState<InventorySession[]>([]);
  const [alerts, setAlerts] = useState<StockAlert[]>([]);
  const [busyTransfer, setBusyTransfer] = useState<number | null>(null);
  const [notice, setNotice] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [move, setMove] = useState<{ visible: boolean; mode: 'entry' | 'exit'; productId?: number }>({ visible: false, mode: 'entry' });
  const [transferOpen, setTransferOpen] = useState(false);
  const [inventory, setInventory] = useState<{ visible: boolean; sessionId: number | null }>({ visible: false, sessionId: null });

  const flash = (tone: 'success' | 'error', text: string) => {
    setNotice({ tone, text });
    setTimeout(() => setNotice((n) => (n?.text === text ? null : n)), 4000);
  };

  const loadSections = useCallback(async (whId: number) => {
    const [d, m, a, t, i] = await Promise.all([
      fetchStockDashboard(whId).catch(() => null),
      fetchStockMovements(whId).catch(() => []),
      fetchStockAlerts(whId).catch(() => []),
      fetchStockTransfers(whId).catch(() => []),
      fetchInventorySessions(whId).catch(() => []),
    ]);
    setDashboard(d);
    setMovements(m);
    setAlerts(a);
    setTransfers(t);
    setInventories(i);
  }, []);

  const loadList = useCallback(async (whId: number, q: string, st: string) => {
    setListLoading(true);
    try {
      const { results } = await fetchStockListItems({ warehouse: whId, search: q || undefined, status: st || undefined, page: 1, page_size: 100 });
      setItems(results);
    } finally {
      setListLoading(false);
    }
  }, []);

  const reload = useCallback(async () => {
    if (!warehouse) return;
    cacheInvalidate('stock:');
    await Promise.all([loadSections(warehouse.id), loadList(warehouse.id, search, status)]);
  }, [warehouse, loadSections, loadList, search, status]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const whs = await fetchWarehouses();
        if (cancelled) return;
        setWarehouses(whs);
        setWarehouse(whs.find((w) => w.is_default) || whs[0] || null);
        void fetchProducts().then((p) => { if (!cancelled) setProducts(p); }).catch(() => undefined);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, []);

  useEffect(() => { if (warehouse) void loadSections(warehouse.id); }, [warehouse, loadSections]);

  useEffect(() => {
    if (!warehouse) return undefined;
    const t = setTimeout(() => { void loadList(warehouse.id, search, status); }, search ? 280 : 0);
    return () => clearTimeout(t);
  }, [search, status, warehouse, loadList]);

  const openMove = (mode: 'entry' | 'exit', productId?: number) => {
    if (!assertWritable()) return;
    setMove({ visible: true, mode, productId });
  };

  const transferAction = async (id: number, action: 'ship' | 'receive' | 'cancel') => {
    if (!assertWritable() || !warehouse) return;
    setBusyTransfer(id);
    try {
      await { ship: shipTransfer, receive: receiveTransfer, cancel: cancelTransfer }[action](id);
      await loadSections(warehouse.id);
      flash('success', action === 'ship' ? 'Transfert expédié.' : action === 'receive' ? 'Transfert reçu, stock mis à jour.' : 'Transfert annulé.');
    } catch (err) {
      flash('error', getApiErrorMessage(err));
    } finally {
      setBusyTransfer(null);
    }
  };

  const done = (message: string) => {
    flash('success', message);
    void reload();
    void fetchProducts().then(setProducts).catch(() => undefined);
  };

  const actions: Array<{ label: string; icon: IconName; color: string; onPress: () => void; disabled?: boolean }> = [
    { label: 'Entrée', icon: 'tray-arrow-down', color: colors.success, onPress: () => openMove('entry') },
    { label: 'Sortie', icon: 'tray-arrow-up', color: colors.error, onPress: () => openMove('exit') },
    { label: 'Transfert', icon: 'swap-horizontal', color: colors.info, onPress: () => { if (assertWritable()) setTransferOpen(true); }, disabled: warehouses.length < 2 },
    { label: 'Inventaire', icon: 'clipboard-check-outline', color: colors.accent, onPress: () => { if (assertWritable()) setInventory({ visible: true, sessionId: null }); } },
  ];

  const tabs: Array<{ key: TabKey; label: string; count?: number }> = [
    { key: 'stock', label: 'Mes stocks' },
    { key: 'movements', label: 'Mouvements', count: movements.length },
    { key: 'transfers', label: 'Transferts', count: transfers.filter((t) => ['pending', 'shipped', 'in_transit'].includes(t.status)).length || undefined },
    { key: 'inventory', label: 'Inventaires', count: inventories.length || undefined },
    { key: 'alerts', label: 'Alertes', count: alerts.length || undefined },
  ];

  const refresh = (
    <RefreshControl refreshing={refreshing} tintColor={colors.primary} colors={[colors.primary]} onRefresh={() => { setRefreshing(true); void reload().finally(() => setRefreshing(false)); }} />
  );

  const stockHeader = (
    <View>
      <View style={styles.actions}>
        {actions.map((a) => (
          <Pressable
            key={a.label}
            onPress={() => { tap(); a.onPress(); }}
            disabled={a.disabled}
            accessibilityRole="button"
            accessibilityLabel={a.label}
            accessibilityState={{ disabled: a.disabled }}
            style={({ pressed }) => [styles.action, pressed && styles.pressed, a.disabled && { opacity: 0.4 }]}
          >
            <View style={[styles.actionIcon, { backgroundColor: `${a.color}17` }]}>
              <MaterialCommunityIcons name={a.icon} size={22} color={a.color} />
            </View>
            <Text style={styles.actionText} numberOfLines={1} maxFontSizeMultiplier={1.3}>{a.label}</Text>
          </Pressable>
        ))}
      </View>
      <View style={styles.kpis}>
        <StatTile label="Valeur" value={formatMoneyCompact(dashboard?.stock_value)} icon="cash-multiple" style={styles.kpi} />
        <StatTile label="Produits" value={formatNumber(dashboard?.products_count ?? 0)} icon="package-variant" color={colors.secondary} onPress={() => setStatus('')} style={styles.kpi} />
        <StatTile label="Faible" value={formatNumber(dashboard?.low_stock ?? 0)} icon="alert-outline" color={colors.warning} onPress={() => setStatus('low')} style={styles.kpi} />
        <StatTile label="Rupture" value={formatNumber(dashboard?.out_of_stock ?? 0)} icon="close-octagon-outline" color={colors.error} onPress={() => setStatus('out_of_stock')} style={styles.kpi} />
      </View>
      <SearchField value={search} onChangeText={setSearch} placeholder="Rechercher un produit" style={{ marginTop: spacing.md }} />
      <ChipRow style={{ paddingVertical: spacing.sm }}>
        {[['', 'Tous'], ['ok', 'En stock'], ['low', 'Faible'], ['out_of_stock', 'Rupture']].map(([v, l]) => (
          <Chip key={v} label={l} selected={status === v} onPress={() => setStatus(v)} />
        ))}
      </ChipRow>
    </View>
  );

  const renderStock = ({ item }: { item: StockListItem }) => {
    const st = STATUS[item.status] || STATUS.ok;
    const img = imageUrl(item.image);
    return (
      <View style={styles.row}>
        {img ? <Image source={{ uri: img }} style={styles.thumb} /> : (
          <View style={[styles.thumb, styles.thumbEmpty]}><MaterialCommunityIcons name="package-variant" size={22} color={colors.primary} /></View>
        )}
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={styles.rowName} numberOfLines={2}>{item.name}</Text>
          <Text style={styles.rowMeta} numberOfLines={1}>{[item.sku, item.category_name].filter(Boolean).join(' · ') || item.warehouse_name}</Text>
          <View style={styles.rowBadges}>
            <Badge label={st.label} tone={st.tone} />
            {Number(item.reserved_quantity) > 0 ? <Badge label={`${formatNumber(item.reserved_quantity)} réservé(s)`} tone="info" /> : null}
          </View>
        </View>
        <View style={styles.qtyCol}>
          <Text style={[styles.qty, item.status === 'out_of_stock' && { color: colors.error }]} accessibilityLabel={`${formatNumber(item.quantity)} en stock`}>
            {formatNumber(item.quantity)}
          </Text>
          <View style={styles.qtyBtns}>
            <Pressable onPress={() => openMove('exit', item.product_id)} accessibilityRole="button" accessibilityLabel={`Retirer du stock : ${item.name}`} hitSlop={4} style={[styles.miniBtn, { backgroundColor: colors.errorSoft }]}>
              <MaterialCommunityIcons name="minus" size={18} color={colors.error} />
            </Pressable>
            <Pressable onPress={() => openMove('entry', item.product_id)} accessibilityRole="button" accessibilityLabel={`Ajouter du stock : ${item.name}`} hitSlop={4} style={[styles.miniBtn, { backgroundColor: colors.successSoft }]}>
              <MaterialCommunityIcons name="plus" size={18} color={colors.success} />
            </Pressable>
          </View>
        </View>
      </View>
    );
  };

  const listProps = {
    refreshControl: refresh,
    contentContainerStyle: styles.list,
    keyboardShouldPersistTaps: 'handled' as const,
    ItemSeparatorComponent: () => <View style={{ height: spacing.sm }} />,
  };

  return (
    <Page
      scroll={false}
      header={(
        <PageHeader back={false} title="Stock" subtitle={warehouse ? `${warehouse.name} · ${warehouse.branch_name}` : 'Suivi de vos quantités'}>
          {warehouses.length > 1 ? (
            <PickerField
              label="Entrepôt"
              icon="warehouse"
              value={warehouse?.id ?? null}
              onChange={(v) => setWarehouse(warehouses.find((w) => w.id === v) || null)}
              options={warehouses.map((w) => ({ value: w.id, label: w.name, subtitle: w.branch_name }))}
            />
          ) : null}
          <ChipRow style={warehouses.length > 1 ? { marginTop: -spacing.xs } : undefined}>
            {tabs.map((t) => <Chip key={t.key} label={t.label} count={t.count} selected={tab === t.key} onPress={() => setTab(t.key)} />)}
          </ChipRow>
        </PageHeader>
      )}
    >
      {notice ? <View style={{ paddingHorizontal: spacing.md, paddingTop: spacing.md }}><Notice tone={notice.tone} message={notice.text} /></View> : null}

      {loading ? <LoadingView /> : !warehouse ? (
        <EmptyState icon="warehouse" title="Aucun entrepôt" message="Créez un site ou un entrepôt dans « Plus › Sites »." />
      ) : (
        <>
          {tab === 'stock' ? (
            <FlatList
              {...listProps}
              data={items}
              key={isTablet ? 'stock-2' : 'stock-1'}
              numColumns={isTablet ? 2 : 1}
              columnWrapperStyle={isTablet ? { gap: spacing.sm } : undefined}
              keyExtractor={(i) => String(i.id)}
              ListHeaderComponent={stockHeader}
              renderItem={renderStock}
              ListEmptyComponent={listLoading ? <LoadingView /> : <EmptyState icon="magnify" title="Aucun produit trouvé" message={search || status ? 'Changez la recherche ou le filtre.' : 'Ajoutez du stock avec le bouton « Entrée ».'} />}
            />
          ) : null}

          {tab === 'movements' ? (
            <FlatList
              {...listProps}
              data={movements}
              keyExtractor={(i) => String(i.id)}
              ListEmptyComponent={<EmptyState icon="swap-vertical" title="Aucun mouvement" message="Les entrées, sorties et ventes apparaîtront ici." />}
              renderItem={({ item }) => {
                const incoming = ['in', 'purchase', 'return'].includes(item.movement_type) || (item.movement_type === 'adjustment' && Number(item.quantity) > 0);
                return (
                  <ListItem
                    style={styles.card}
                    icon={incoming ? 'arrow-down-bold' : 'arrow-up-bold'}
                    iconColor={incoming ? colors.success : colors.error}
                    title={item.product_name}
                    subtitle={`${MOVEMENT_LABELS[item.movement_type] || item.movement_type} · ${item.reference || item.notes || 'Sans motif'}`}
                    meta={`${formatDate(item.created_at, true)}${item.created_by ? ` · ${item.created_by}` : ''}`}
                    right={<Text style={[styles.moveQty, { color: incoming ? colors.success : colors.error }]}>{incoming ? '+' : '−'}{formatNumber(Math.abs(Number(item.quantity)))}</Text>}
                  />
                );
              }}
            />
          ) : null}

          {tab === 'transfers' ? (
            <FlatList
              {...listProps}
              data={transfers}
              keyExtractor={(i) => String(i.id)}
              ListHeaderComponent={warehouses.length > 1 ? <Button label="Nouveau transfert" icon="swap-horizontal" onPress={() => { if (assertWritable()) setTransferOpen(true); }} style={{ marginBottom: spacing.md }} /> : undefined}
              ListEmptyComponent={<EmptyState icon="truck-fast-outline" title="Aucun transfert" message={warehouses.length > 1 ? 'Déplacez du stock entre vos entrepôts et magasins.' : 'Ajoutez un deuxième entrepôt pour transférer du stock.'} />}
              renderItem={({ item }) => {
                const busy = busyTransfer === item.id;
                const open = ['pending', 'shipped', 'in_transit'].includes(item.status);
                return (
                  <Card>
                    <View style={styles.transferHead}>
                      <Text style={styles.transferRoute} numberOfLines={2}>{item.from_warehouse} → {item.to_warehouse}</Text>
                      <Badge label={TRANSFER_STATUS_LABELS[item.status] || item.status} tone={item.status === 'received' ? 'success' : item.status === 'cancelled' ? 'error' : open ? 'info' : 'neutral'} />
                    </View>
                    <Text style={styles.rowMeta} numberOfLines={3}>{item.items.map((it) => `${it.product_name} × ${formatNumber(it.quantity)}`).join(', ')}</Text>
                    <Text style={styles.transferDate}>{formatDate(item.created_at, true)} · {item.created_by}</Text>
                    {open ? (
                      <View style={styles.transferActions}>
                        {item.status === 'pending' ? <Button size="sm" variant="secondary" icon="truck-delivery-outline" label="Expédier" loading={busy} onPress={() => void transferAction(item.id, 'ship')} /> : null}
                        {item.status !== 'pending' ? <Button size="sm" icon="check" label="Réceptionner" loading={busy} onPress={() => void transferAction(item.id, 'receive')} /> : null}
                        <Button size="sm" variant="ghost" icon="close" label="Annuler" disabled={busy} onPress={() => void transferAction(item.id, 'cancel')} />
                      </View>
                    ) : null}
                  </Card>
                );
              }}
            />
          ) : null}

          {tab === 'inventory' ? (
            <FlatList
              {...listProps}
              data={inventories}
              keyExtractor={(i) => String(i.id)}
              ListHeaderComponent={<Button label="Nouvel inventaire" icon="clipboard-plus-outline" onPress={() => { if (assertWritable()) setInventory({ visible: true, sessionId: null }); }} style={{ marginBottom: spacing.md }} />}
              ListEmptyComponent={<EmptyState icon="clipboard-check-outline" title="Aucun inventaire" message="Comptez votre stock réel et corrigez les écarts en quelques minutes." />}
              renderItem={({ item }) => (
                <ListItem
                  style={styles.card}
                  icon="clipboard-list-outline"
                  iconColor={colors.accent}
                  title={item.warehouse_name}
                  subtitle={`${item.counted_count}/${item.items_count} article(s) compté(s)${item.notes ? ` · ${item.notes}` : ''}`}
                  meta={`${formatDate(item.created_at, true)} · ${item.created_by}`}
                  right={<Badge label={INVENTORY_STATUS_LABELS[item.status] || item.status} tone={item.status === 'validated' ? 'success' : item.status === 'cancelled' ? 'neutral' : 'info'} />}
                  onPress={() => { if (assertWritable()) setInventory({ visible: true, sessionId: item.id }); }}
                />
              )}
            />
          ) : null}

          {tab === 'alerts' ? (
            <FlatList
              {...listProps}
              data={alerts}
              keyExtractor={(_, i) => String(i)}
              ListEmptyComponent={<EmptyState icon="check-decagram-outline" title="Aucune alerte" message="Tout est en ordre dans cet entrepôt." />}
              renderItem={({ item }) => (
                <Notice
                  tone={item.severity === 'error' ? 'error' : item.severity === 'warning' ? 'warning' : 'info'}
                  title={item.product_name}
                  message={item.message}
                  action={item.severity !== 'info' ? 'Réappro.' : undefined}
                  onAction={() => openMove('entry', item.product_id)}
                />
              )}
            />
          ) : null}
        </>
      )}

      <StockEntryExitDialog
        visible={move.visible}
        mode={move.mode}
        warehouses={warehouses}
        products={products}
        defaultWarehouse={warehouse}
        defaultProductId={move.productId}
        onDismiss={() => setMove((m) => ({ ...m, visible: false }))}
        onDone={(msg) => { setMove((m) => ({ ...m, visible: false })); done(msg); }}
      />
      <StockTransferDialog
        visible={transferOpen}
        warehouses={warehouses}
        products={products}
        defaultFrom={warehouse}
        onDismiss={() => setTransferOpen(false)}
        onDone={(msg) => { setTransferOpen(false); setTab('transfers'); done(msg); }}
      />
      <InventorySessionDialog
        visible={inventory.visible}
        warehouses={warehouses}
        defaultWarehouse={warehouse}
        sessionId={inventory.sessionId}
        onDismiss={() => { setInventory({ visible: false, sessionId: null }); if (warehouse) void loadSections(warehouse.id); }}
        onDone={(msg) => { setInventory({ visible: false, sessionId: null }); done(msg); }}
      />
    </Page>
  );
}

const styles = StyleSheet.create({
  pressed: { opacity: 0.75, transform: [{ scale: 0.97 }] },
  list: { padding: spacing.md, paddingBottom: spacing.xxl, flexGrow: 1 },
  actions: { flexDirection: 'row', gap: spacing.sm },
  action: {
    flex: 1, alignItems: 'center', gap: 6, paddingVertical: spacing.sm + 4, borderRadius: radius.lg,
    backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, minHeight: 84, justifyContent: 'center',
  },
  actionIcon: { width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center' },
  actionText: { fontSize: 12.5, fontWeight: '700', color: colors.text },
  kpis: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginTop: spacing.md },
  kpi: { flexBasis: '46%', flexGrow: 1, minWidth: 140 },
  row: {
    flex: 1, flexDirection: 'row', alignItems: 'center', gap: spacing.md - 4, padding: spacing.sm + 4,
    borderRadius: radius.lg, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border,
  },
  thumb: { width: 52, height: 52, borderRadius: radius.md, backgroundColor: colors.secondarySoft },
  thumbEmpty: { alignItems: 'center', justifyContent: 'center', backgroundColor: colors.primarySoft },
  rowName: { ...type.bodyStrong, color: colors.text },
  rowMeta: { ...type.small, color: colors.textMuted, marginTop: 1 },
  rowBadges: { flexDirection: 'row', gap: 6, marginTop: 6, flexWrap: 'wrap' },
  qtyCol: { alignItems: 'flex-end', gap: 6 },
  qty: { fontSize: 20, fontWeight: '800', color: colors.text },
  qtyBtns: { flexDirection: 'row', gap: 6 },
  miniBtn: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  card: { borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border },
  moveQty: { fontSize: 17, fontWeight: '800' },
  transferHead: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm, marginBottom: spacing.xs },
  transferRoute: { flex: 1, ...type.heading, color: colors.text },
  transferDate: { ...type.caption, color: colors.textSubtle, marginTop: spacing.sm, fontWeight: '500' },
  transferActions: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginTop: spacing.md },
});
