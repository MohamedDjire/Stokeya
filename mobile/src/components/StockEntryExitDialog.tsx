import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { EXIT_REASONS, stockEntry, stockExit, type WarehouseItem } from '../api/stock';
import type { Product } from '../api/auth';
import { fetchSuppliers, type Supplier } from '../api/suppliers';
import { getApiErrorMessage } from '../api/errors';
import ProductPicker from './ProductPicker';
import Sheet from './ui/Sheet';
import PickerField from './ui/PickerField';
import { Button, Chip, ChipRow, Notice } from './ui/kit';
import { Field, FormSection, Row } from './ui/forms';
import { TOUCH, colors, radius, spacing, type } from '../theme/colors';
import { formatNumber } from '../utils/format';
import { success as hapticSuccess, tap } from '../utils/haptics';

const emptyForm = {
  product: null as Product | null,
  warehouse_id: 0,
  quantity: '1',
  notes: '',
  reference: '',
  supplier_id: 0,
  cost_price: '',
  invoice_number: '',
  batch_number: '',
  expiry_date: '',
  reason: '',
};

/** Entrée ou sortie de stock : produit + quantité + entrepôt, options avancées repliées. */
export default function StockEntryExitDialog({
  visible, mode, warehouses, products, defaultWarehouse, defaultProductId, onDismiss, onDone,
}: {
  visible: boolean;
  mode: 'entry' | 'exit';
  warehouses: WarehouseItem[];
  products: Product[];
  defaultWarehouse: WarehouseItem | null;
  defaultProductId?: number;
  onDismiss: () => void;
  onDone: (message: string) => void;
}) {
  const [form, setForm] = useState(emptyForm);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  const isEntry = mode === 'entry';

  useEffect(() => {
    if (!visible) return;
    setForm({
      ...emptyForm,
      warehouse_id: defaultWarehouse?.id || warehouses[0]?.id || 0,
      product: products.find((p) => p.id === defaultProductId) || null,
    });
    setError(null);
    if (isEntry) fetchSuppliers().then(setSuppliers).catch(() => setSuppliers([]));
  }, [visible, mode, defaultWarehouse, defaultProductId, products, warehouses, isEntry]);

  const set = <K extends keyof typeof form>(k: K, v: (typeof form)[K]) => setForm((f) => ({ ...f, [k]: v }));
  const qty = Number(form.quantity || 0);

  const submit = async () => {
    setError(null);
    if (!form.product) return setError('Choisissez un produit.');
    if (!form.warehouse_id) return setError('Choisissez un entrepôt.');
    if (!qty || qty <= 0) return setError('Indiquez une quantité supérieure à 0.');
    if (!isEntry && !form.reason) return setError('Choisissez le motif de la sortie.');
    setSaving(true);
    try {
      if (isEntry) {
        await stockEntry({
          product_id: form.product.id,
          warehouse_id: form.warehouse_id,
          quantity: form.quantity,
          notes: form.notes || undefined,
          reference: form.reference || undefined,
          supplier_id: form.supplier_id || undefined,
          cost_price: form.cost_price || undefined,
          invoice_number: form.invoice_number || undefined,
          batch_number: form.batch_number || undefined,
          expiry_date: form.expiry_date || undefined,
        });
      } else {
        await stockExit({
          product_id: form.product.id,
          warehouse_id: form.warehouse_id,
          quantity: form.quantity,
          reason: form.reason,
          notes: form.notes || undefined,
          reference: form.reference || undefined,
        });
      }
      hapticSuccess();
      onDone(`${formatNumber(qty)} × « ${form.product.name} » ${isEntry ? 'ajouté(s) au stock' : 'retiré(s) du stock'}.`);
    } catch (err) {
      setError(getApiErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const stepQty = (d: number) => { tap(); set('quantity', String(Math.max(1, qty + d))); };

  return (
    <>
      <Sheet
        visible={visible && !pickerOpen}
        title={isEntry ? 'Entrée de stock' : 'Sortie de stock'}
        subtitle={isEntry ? 'Réception, retour, correction…' : 'Perte, casse, usage interne…'}
        onClose={onDismiss}
        footer={(
          <>
            <Button label="Annuler" variant="outline" onPress={onDismiss} />
            <Button
              label={isEntry ? `Ajouter ${qty > 0 ? formatNumber(qty) : ''}` : `Retirer ${qty > 0 ? formatNumber(qty) : ''}`}
              icon={isEntry ? 'tray-arrow-down' : 'tray-arrow-up'}
              variant={isEntry ? 'primary' : 'dark'}
              onPress={() => void submit()}
              loading={saving}
              style={{ flex: 1 }}
            />
          </>
        )}
      >
        {error ? <View style={{ marginBottom: spacing.md }}><Notice tone="error" message={error} /></View> : null}

        <Pressable
          onPress={() => setPickerOpen(true)}
          accessibilityRole="button"
          accessibilityLabel={form.product ? `Produit : ${form.product.name}. Changer` : 'Choisir un produit'}
          style={({ pressed }) => [styles.product, pressed && { opacity: 0.8 }]}
        >
          <View style={styles.productIcon}>
            <MaterialCommunityIcons name={form.product ? 'package-variant-closed' : 'magnify'} size={22} color={colors.primary} />
          </View>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={styles.productLabel}>Produit</Text>
            <Text style={[styles.productName, !form.product && { color: colors.textSubtle }]} numberOfLines={1}>
              {form.product ? form.product.name : 'Rechercher ou scanner…'}
            </Text>
            {form.product ? <Text style={styles.productMeta}>Stock total : {formatNumber(form.product.total_stock)}</Text> : null}
          </View>
          <MaterialCommunityIcons name="chevron-right" size={22} color={colors.textMuted} />
        </Pressable>

        <Text style={styles.label}>Quantité</Text>
        <View style={styles.qtyRow}>
          <Pressable onPress={() => stepQty(-1)} accessibilityRole="button" accessibilityLabel="Moins un" style={styles.qtyBtn}>
            <MaterialCommunityIcons name="minus" size={22} color={colors.text} />
          </Pressable>
          <Field
            label=""
            value={form.quantity}
            onChangeText={(v) => set('quantity', v.replace(',', '.').replace(/[^0-9.]/g, ''))}
            keyboardType="decimal-pad"
            selectTextOnFocus
            containerStyle={{ flex: 1, marginBottom: 0 }}
            style={styles.qtyInput}
            accessibilityLabel="Quantité"
          />
          <Pressable onPress={() => stepQty(1)} accessibilityRole="button" accessibilityLabel="Plus un" style={styles.qtyBtn}>
            <MaterialCommunityIcons name="plus" size={22} color={colors.text} />
          </Pressable>
        </View>
        <ChipRow style={{ marginBottom: spacing.md }}>
          {[5, 10, 12, 24, 50, 100].map((n) => <Chip key={n} label={`${n}`} selected={qty === n} onPress={() => set('quantity', String(n))} />)}
        </ChipRow>

        {warehouses.length > 1 ? (
          <PickerField
            label="Entrepôt"
            icon="warehouse"
            value={form.warehouse_id || null}
            onChange={(v) => set('warehouse_id', Number(v) || 0)}
            options={warehouses.map((w) => ({ value: w.id, label: w.name, subtitle: w.branch_name }))}
          />
        ) : null}

        {!isEntry ? (
          <>
            <Text style={styles.label}>Motif</Text>
            <View style={styles.reasons}>
              {EXIT_REASONS.map((r) => <Chip key={r.value} label={r.label} selected={form.reason === r.value} onPress={() => set('reason', r.value)} />)}
            </View>
          </>
        ) : null}

        <FormSection icon="tune-variant" title="Plus d’options" summary={isEntry ? 'Fournisseur, prix d’achat, lot, facture…' : 'Référence, note'}>
          {isEntry ? (
            <>
              <PickerField
                label="Fournisseur"
                icon="truck-outline"
                allowClear
                value={form.supplier_id || null}
                onChange={(v) => set('supplier_id', Number(v) || 0)}
                options={suppliers.map((s) => ({ value: s.id, label: s.name, subtitle: s.phone }))}
                placeholder="Facultatif"
              />
              <Row>
                <Field label="Prix d’achat unitaire" keyboardType="decimal-pad" value={form.cost_price} onChangeText={(v) => set('cost_price', v)} suffix="F" containerStyle={{ flex: 1 }} />
                <Field label="N° facture" value={form.invoice_number} onChangeText={(v) => set('invoice_number', v)} containerStyle={{ flex: 1 }} />
              </Row>
              <Row>
                <Field label="N° de lot" value={form.batch_number} onChangeText={(v) => set('batch_number', v)} containerStyle={{ flex: 1 }} />
                <Field label="Expiration" placeholder="AAAA-MM-JJ" value={form.expiry_date} onChangeText={(v) => set('expiry_date', v)} containerStyle={{ flex: 1 }} />
              </Row>
            </>
          ) : null}
          <Field label="Référence" value={form.reference} onChangeText={(v) => set('reference', v)} />
          <Field label="Note" value={form.notes} onChangeText={(v) => set('notes', v)} multiline />
        </FormSection>
      </Sheet>

      <ProductPicker
        visible={pickerOpen}
        products={products}
        onSelect={(p) => set('product', p)}
        onDismiss={() => setPickerOpen(false)}
      />
    </>
  );
}

const styles = StyleSheet.create({
  label: { ...type.caption, color: colors.textMuted, marginBottom: spacing.sm },
  product: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.md - 4, minHeight: 64, padding: spacing.sm + 4,
    borderRadius: radius.md, borderWidth: 1, borderColor: colors.borderStrong, marginBottom: spacing.md,
  },
  productIcon: { width: 42, height: 42, borderRadius: radius.sm + 2, backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center' },
  productLabel: { fontSize: 12, fontWeight: '600', color: colors.textMuted },
  productName: { ...type.bodyStrong, color: colors.text },
  productMeta: { ...type.small, color: colors.textMuted },
  qtyRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginBottom: spacing.sm },
  qtyBtn: {
    width: TOUCH + 4, height: TOUCH + 4, borderRadius: radius.md, borderWidth: 1, borderColor: colors.borderStrong,
    alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surfaceAlt,
  },
  qtyInput: { textAlign: 'center', fontSize: 22, fontWeight: '800' },
  reasons: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginBottom: spacing.md },
});
