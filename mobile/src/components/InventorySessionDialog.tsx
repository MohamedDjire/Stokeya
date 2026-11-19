import { useEffect, useMemo, useState } from 'react';
import { FlatList, Modal, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  createInventorySession,
  fetchInventorySession,
  fetchStockStatus,
  INVENTORY_STATUS_LABELS,
  patchInventoryCount,
  validateInventorySession,
  type InventorySession,
  type InventorySessionItem,
  type WarehouseItem,
} from '../api/stock';
import { getApiErrorMessage } from '../api/errors';
import { PageHeader } from './ui/Page';
import PickerField from './ui/PickerField';
import { Badge, Button, Chip, ChipRow, EmptyState, LoadingView, Notice, SearchField } from './ui/kit';
import { Field } from './ui/forms';
import { colors, radius, spacing, type } from '../theme/colors';
import { confirmAsync } from '../utils/alert';
import { formatNumber } from '../utils/format';
import { success as hapticSuccess } from '../utils/haptics';

type Filter = 'all' | 'todo' | 'diff';

/** Inventaire physique plein écran : recherche, saisie des quantités comptées et écarts en direct. */
export default function InventorySessionDialog({
  visible, warehouses, defaultWarehouse, sessionId, onDismiss, onDone,
}: {
  visible: boolean;
  warehouses: WarehouseItem[];
  defaultWarehouse: WarehouseItem | null;
  sessionId: number | null;
  onDismiss: () => void;
  onDone: (message: string) => void;
}) {
  const insets = useSafeAreaInsets();
  const [warehouseId, setWarehouseId] = useState<number | null>(defaultWarehouse?.id ?? null);
  const [notes, setNotes] = useState('');
  const [session, setSession] = useState<InventorySession | null>(null);
  const [items, setItems] = useState<InventorySessionItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<Filter>('all');

  const loadItems = async (s: InventorySession) => {
    if (s.items && s.items.length) {
      setItems(s.items);
      return;
    }
    const status = await fetchStockStatus(s.warehouse);
    setItems(status.map((st) => ({
      id: st.id, product_id: st.product_id, product_name: st.name, sku: st.sku,
      expected_quantity: st.quantity, counted_quantity: null,
    })));
  };

  useEffect(() => {
    if (!visible) {
      setSession(null);
      setItems([]);
      setError(null);
      setNotes('');
      setQuery('');
      setFilter('all');
      return;
    }
    setWarehouseId(defaultWarehouse?.id ?? warehouses[0]?.id ?? null);
    if (sessionId) {
      setLoading(true);
      fetchInventorySession(sessionId)
        .then(async (s) => { setSession(s); await loadItems(s); })
        .catch((err) => setError(getApiErrorMessage(err)))
        .finally(() => setLoading(false));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible, sessionId]);

  const counted = (it: InventorySessionItem) => it.counted_quantity !== null && it.counted_quantity !== '';
  const diffOf = (it: InventorySessionItem) => (counted(it) ? Number(it.counted_quantity) - Number(it.expected_quantity) : null);

  const stats = useMemo(() => ({
    done: items.filter(counted).length,
    diff: items.filter((it) => (diffOf(it) ?? 0) !== 0).length,
  }), [items]);

  const visibleItems = useMemo(() => {
    const q = query.trim().toLowerCase();
    return items.filter((it) => {
      if (filter === 'todo' && counted(it)) return false;
      if (filter === 'diff' && !(diffOf(it) ?? 0)) return false;
      return !q || it.product_name.toLowerCase().includes(q) || (it.sku || '').toLowerCase().includes(q);
    });
  }, [items, query, filter]);

  const start = async () => {
    setError(null);
    if (!warehouseId) return setError('Choisissez un entrepôt.');
    setSaving(true);
    try {
      const s = await createInventorySession({ warehouse_id: warehouseId, notes: notes || undefined });
      setSession(s);
      await loadItems(s);
    } catch (err) {
      setError(getApiErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const persist = async () => {
    if (!session) return;
    const toSave = items.filter(counted);
    if (!toSave.length) return;
    await patchInventoryCount(session.id, {
      items: toSave.map((it) => ({ product_id: it.product_id, counted_quantity: String(it.counted_quantity) })),
    });
  };

  const save = async () => {
    setError(null);
    setSaving(true);
    try {
      await persist();
      hapticSuccess();
    } catch (err) {
      setError(getApiErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const validate = async () => {
    if (!session) return;
    const ok = await confirmAsync(
      'Valider l’inventaire ?',
      `${stats.done}/${items.length} articles comptés, ${stats.diff} écart(s). Le stock sera ajusté aux quantités comptées.`,
      'Valider',
    );
    if (!ok) return;
    setError(null);
    setSaving(true);
    try {
      await persist();
      await validateInventorySession(session.id);
      hapticSuccess();
      onDone('Inventaire validé, stock ajusté.');
    } catch (err) {
      setError(getApiErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const readOnly = session ? !['draft', 'in_progress'].includes(session.status) : false;
  const progress = items.length ? stats.done / items.length : 0;

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onDismiss} presentationStyle="fullScreen">
      <View style={styles.page}>
        <PageHeader
          title="Inventaire"
          subtitle={session ? (INVENTORY_STATUS_LABELS[session.status] || session.status) : 'Nouvelle session'}
          back
          onBack={onDismiss}
        >
          {session && items.length ? (
            <>
              <View style={styles.progressRow} accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: items.length, now: stats.done }}>
                <View style={styles.track}><View style={[styles.fill, { width: `${progress * 100}%` }]} /></View>
                <Text style={styles.progressText}>{stats.done}/{items.length}</Text>
              </View>
              <SearchField value={query} onChangeText={setQuery} placeholder="Rechercher un article" style={{ marginTop: spacing.sm }} />
              <ChipRow style={{ paddingTop: spacing.sm }}>
                <Chip label="Tous" selected={filter === 'all'} onPress={() => setFilter('all')} count={items.length} />
                <Chip label="À compter" selected={filter === 'todo'} onPress={() => setFilter('todo')} count={items.length - stats.done} />
                <Chip label="Écarts" selected={filter === 'diff'} onPress={() => setFilter('diff')} count={stats.diff} />
              </ChipRow>
            </>
          ) : null}
        </PageHeader>

        {error ? <View style={{ padding: spacing.md, paddingBottom: 0 }}><Notice tone="error" message={error} /></View> : null}

        {loading ? (
          <LoadingView />
        ) : !session ? (
          <View style={styles.startBox}>
            <Notice tone="info" message="Une session est créée avec le stock théorique actuel. Vous saisissez ensuite les quantités réellement comptées, puis vous validez pour ajuster le stock." />
            <View style={{ height: spacing.md }} />
            <PickerField label="Entrepôt à inventorier" icon="warehouse" value={warehouseId} onChange={(v) => setWarehouseId(v as number | null)} options={warehouses.map((w) => ({ value: w.id, label: w.name, subtitle: w.branch_name }))} />
            <Field label="Note" value={notes} onChangeText={setNotes} placeholder="Ex. inventaire de fin de mois" multiline />
            <Button label="Démarrer l’inventaire" icon="clipboard-play-outline" size="lg" onPress={() => void start()} loading={saving} />
          </View>
        ) : (
          <FlatList
            data={visibleItems}
            keyExtractor={(it) => String(it.product_id)}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={{ padding: spacing.md, paddingBottom: 120 + insets.bottom, flexGrow: 1 }}
            ItemSeparatorComponent={() => <View style={{ height: spacing.sm }} />}
            ListHeaderComponent={readOnly ? <View style={{ marginBottom: spacing.md }}><Notice tone="info" message="Session clôturée · lecture seule." /></View> : undefined}
            ListEmptyComponent={<EmptyState icon="clipboard-check-outline" title={items.length ? 'Rien à afficher' : 'Aucun produit en stock'} message={items.length ? 'Changez de filtre.' : 'Cet entrepôt ne contient aucun produit.'} />}
            renderItem={({ item }) => {
              const diff = diffOf(item);
              return (
                <View style={[styles.item, diff !== null && diff !== 0 && styles.itemDiff]}>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={styles.itemName} numberOfLines={2}>{item.product_name}</Text>
                    <Text style={styles.itemMeta}>{item.sku ? `${item.sku} · ` : ''}Théorique : {formatNumber(item.expected_quantity)}</Text>
                    {diff !== null ? (
                      <Badge
                        label={diff === 0 ? 'Conforme' : diff > 0 ? `+${formatNumber(diff)} en trop` : `${formatNumber(diff)} manquant`}
                        tone={diff === 0 ? 'success' : 'warning'}
                        style={{ marginTop: 6 }}
                      />
                    ) : null}
                  </View>
                  <TextInput
                    value={item.counted_quantity ?? ''}
                    onChangeText={(v) => setItems((prev) => prev.map((x) => (x.product_id === item.product_id ? { ...x, counted_quantity: v.replace(',', '.').replace(/[^0-9.]/g, '') } : x)))}
                    editable={!readOnly}
                    keyboardType="decimal-pad"
                    placeholder="Compté"
                    placeholderTextColor={colors.textSubtle}
                    selectTextOnFocus
                    accessibilityLabel={`Quantité comptée pour ${item.product_name}`}
                    style={[styles.count, counted(item) && styles.countDone]}
                  />
                </View>
              );
            }}
          />
        )}

        {session && !readOnly ? (
          <View style={[styles.footer, { paddingBottom: spacing.md + insets.bottom }]}>
            <Button label="Enregistrer" variant="outline" icon="content-save-outline" onPress={() => void save()} loading={saving} />
            <Button label="Valider l’inventaire" icon="check-all" onPress={() => void validate()} loading={saving} style={{ flex: 1 }} />
          </View>
        ) : null}
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.background },
  startBox: { padding: spacing.md, width: '100%', maxWidth: 640, alignSelf: 'center' },
  progressRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  track: { flex: 1, height: 8, borderRadius: 4, backgroundColor: colors.secondarySoft, overflow: 'hidden' },
  fill: { height: '100%', backgroundColor: colors.primary, borderRadius: 4 },
  progressText: { fontSize: 13, fontWeight: '800', color: colors.text, minWidth: 54, textAlign: 'right' },
  item: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.md, padding: spacing.md - 2,
    borderRadius: radius.lg, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border,
  },
  itemDiff: { borderColor: `${colors.warning}66`, backgroundColor: colors.warningSoft },
  itemName: { ...type.bodyStrong, color: colors.text },
  itemMeta: { ...type.small, color: colors.textMuted, marginTop: 2 },
  count: {
    width: 96, height: 52, borderRadius: radius.md, borderWidth: 1.5, borderColor: colors.borderStrong,
    textAlign: 'center', fontSize: 18, fontWeight: '800', color: colors.text, backgroundColor: colors.surface,
  },
  countDone: { borderColor: colors.primary, backgroundColor: colors.primarySoft },
  footer: {
    flexDirection: 'row', gap: spacing.sm, paddingHorizontal: spacing.md, paddingTop: spacing.md,
    backgroundColor: colors.surface, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border,
  },
});
