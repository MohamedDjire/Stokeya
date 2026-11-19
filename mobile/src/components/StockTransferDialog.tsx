import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { stockTransfer, type WarehouseItem } from '../api/stock';
import type { Product } from '../api/auth';
import { getApiErrorMessage } from '../api/errors';
import ProductPicker from './ProductPicker';
import Sheet from './ui/Sheet';
import PickerField from './ui/PickerField';
import { Button, EmptyState, Notice } from './ui/kit';
import { Field } from './ui/forms';
import { colors, radius, spacing, type } from '../theme/colors';
import { success as hapticSuccess, tap } from '../utils/haptics';

type Line = { product: Product; quantity: string };

/** Transfert entre entrepôts : départ, arrivée, puis les articles (ajout par recherche ou scan). */
export default function StockTransferDialog({
  visible, warehouses, products, defaultFrom, onDismiss, onDone,
}: {
  visible: boolean;
  warehouses: WarehouseItem[];
  products: Product[];
  defaultFrom: WarehouseItem | null;
  onDismiss: () => void;
  onDone: (message: string) => void;
}) {
  const [from, setFrom] = useState<number | null>(defaultFrom?.id ?? null);
  const [to, setTo] = useState<number | null>(null);
  const [notes, setNotes] = useState('');
  const [lines, setLines] = useState<Line[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);

  useEffect(() => {
    if (!visible) return;
    setFrom(defaultFrom?.id ?? warehouses[0]?.id ?? null);
    setTo(null);
    setLines([]);
    setNotes('');
    setError(null);
  }, [visible, defaultFrom, warehouses]);

  const addProduct = (p: Product) => {
    setLines((prev) => (prev.some((l) => l.product.id === p.id)
      ? prev.map((l) => (l.product.id === p.id ? { ...l, quantity: String(Number(l.quantity || 0) + 1) } : l))
      : [...prev, { product: p, quantity: '1' }]));
  };

  const submit = async () => {
    setError(null);
    const valid = lines.filter((l) => Number(l.quantity) > 0);
    if (!from || !to) return setError('Choisissez l’entrepôt de départ et celui d’arrivée.');
    if (from === to) return setError('Les deux entrepôts doivent être différents.');
    if (!valid.length) return setError('Ajoutez au moins un article.');
    setSaving(true);
    try {
      await stockTransfer({
        from_warehouse_id: from,
        to_warehouse_id: to,
        notes,
        items: valid.map((l) => ({ product_id: l.product.id, quantity: l.quantity })),
      });
      hapticSuccess();
      onDone(`Transfert créé (${valid.length} article${valid.length > 1 ? 's' : ''}).`);
    } catch (err) {
      setError(getApiErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const options = warehouses.map((w) => ({ value: w.id, label: w.name, subtitle: w.branch_name }));

  return (
    <>
      <Sheet
        visible={visible && !pickerOpen}
        title="Transfert de stock"
        subtitle="D’un entrepôt ou magasin à un autre"
        onClose={onDismiss}
        footer={(
          <>
            <Button label="Annuler" variant="outline" onPress={onDismiss} />
            <Button label="Créer le transfert" icon="swap-horizontal" onPress={() => void submit()} loading={saving} style={{ flex: 1 }} />
          </>
        )}
      >
        {error ? <View style={{ marginBottom: spacing.md }}><Notice tone="error" message={error} /></View> : null}
        <PickerField label="Depuis" icon="warehouse" value={from} onChange={(v) => setFrom(v as number | null)} options={options} />
        <View style={styles.arrow}><MaterialCommunityIcons name="arrow-down" size={20} color={colors.textMuted} /></View>
        <PickerField label="Vers" icon="map-marker-outline" value={to} onChange={(v) => setTo(v as number | null)} options={options.filter((o) => o.value !== from)} />

        <View style={styles.linesHead}>
          <Text style={styles.label}>Articles ({lines.length})</Text>
          <Button size="sm" variant="secondary" icon="plus" label="Ajouter" onPress={() => setPickerOpen(true)} />
        </View>
        {lines.length === 0 ? (
          <EmptyState compact icon="package-variant" title="Aucun article" message="Ajoutez les produits à transférer." />
        ) : lines.map((l) => (
          <View key={l.product.id} style={styles.line}>
            <Text style={styles.lineName} numberOfLines={2}>{l.product.name}</Text>
            <TextInput
              value={l.quantity}
              onChangeText={(v) => setLines((prev) => prev.map((x) => (x.product.id === l.product.id ? { ...x, quantity: v.replace(/[^0-9.]/g, '') } : x)))}
              keyboardType="decimal-pad"
              selectTextOnFocus
              accessibilityLabel={`Quantité de ${l.product.name}`}
              style={styles.qty}
            />
            <Pressable
              onPress={() => { tap(); setLines((prev) => prev.filter((x) => x.product.id !== l.product.id)); }}
              accessibilityRole="button"
              accessibilityLabel={`Retirer ${l.product.name}`}
              style={styles.remove}
            >
              <MaterialCommunityIcons name="trash-can-outline" size={20} color={colors.textMuted} />
            </Pressable>
          </View>
        ))}
        <View style={{ height: spacing.md }} />
        <Field label="Note" value={notes} onChangeText={setNotes} placeholder="Facultatif" />
      </Sheet>
      <ProductPicker visible={pickerOpen} products={products} onSelect={addProduct} onDismiss={() => setPickerOpen(false)} title="Article à transférer" />
    </>
  );
}

const styles = StyleSheet.create({
  arrow: { alignItems: 'center', marginTop: -6, marginBottom: 6 },
  label: { ...type.caption, color: colors.textMuted },
  linesHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: spacing.sm, marginBottom: spacing.sm },
  line: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingVertical: spacing.sm,
    borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border,
  },
  lineName: { flex: 1, ...type.bodyStrong, color: colors.text },
  qty: {
    width: 76, height: 44, borderRadius: radius.sm + 2, borderWidth: 1, borderColor: colors.borderStrong,
    textAlign: 'center', fontSize: 16, fontWeight: '800', color: colors.text,
  },
  remove: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
});
