import { type ComponentRef, useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Pressable, ScrollView, StyleSheet, Text, TextInput as RNTextInput, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { TextInput } from 'react-native-paper';
import {
  createProduct,
  fetchBrands,
  fetchCategories,
  fetchUnits,
  type OptionItem,
  type Product,
} from '../api/auth';
import {
  addProductGalleryImage,
  deleteProduct,
  deleteProductGalleryImage,
  fetchProduct,
  reorderProductGallery,
  updateProduct,
} from '../api/products';
import { fetchWarehouses, type WarehouseItem } from '../api/stock';
import { getApiErrorMessage } from '../api/errors';
import Page, { PageHeader } from '../components/ui/Page';
import { Button, Chip, ChipRow, LoadingView, Notice } from '../components/ui/kit';
import { Field, FormSection, Row, SwitchRow } from '../components/ui/forms';
import ProductPhotos, { MAX_PRODUCT_IMAGES, type PhotoSlot } from '../components/product/ProductPhotos';
import WholesaleTiersEditor from '../components/product/WholesaleTiersEditor';
import VariantsEditor, { variantsFromApi, variantsToApi, type VariantDraft } from '../components/product/VariantsEditor';
import type { AppStackParamList } from '../navigation/types';
import { assertWritable } from '../subscription/lock';
import { colors, radius, spacing } from '../theme/colors';
import { Alert, confirmAsync } from '../utils/alert';
import { formatMoney } from '../utils/format';
import { error as hapticError, success as hapticSuccess } from '../utils/haptics';
import type { WholesaleDiscountType } from '../utils/pricing';
import { checkTiers, tiersFromApi, tiersToApi, type TierDraft } from '../utils/wholesaleTiers';
import { API_BASE_URL } from '../config/api';

type Props =
  | NativeStackScreenProps<AppStackParamList, 'ProductCreate'>
  | NativeStackScreenProps<AppStackParamList, 'ProductEdit'>;

const LAST_UNIT_KEY = 'stokeya_last_unit_name';
const LAST_BRAND_KEY = 'stokeya_last_brand_name';
const LAST_CATEGORY_KEY = 'stokeya_last_category_name';
const DEFAULT_UNIT = 'Pièce';

const emptyForm = {
  name: '',
  sale_price: '',
  stock: '',
  category_name: '',
  sku: '',
  description: '',
  brand_name: '',
  unit_name: DEFAULT_UNIT,
  purchase_price: '',
  tax_rate: '0',
  min_stock: '0',
  barcode: '',
  track_batches: false,
};

function findByName(list: OptionItem[], name: string) {
  const wanted = name.trim().toLowerCase();
  return wanted ? list.find((item) => item.name.toLowerCase() === wanted) : undefined;
}

function absoluteUrl(url: string) {
  if (/^(https?:|file:|data:|blob:)/.test(url)) return url;
  const origin = API_BASE_URL.replace(/\/api\/v1\/?$/, '');
  return `${origin}${url.startsWith('/') ? '' : '/'}${url}`;
}

/** Code-barres interne EAN-13 (préfixe 200 = usage magasin) avec clé de contrôle valide. */
function generateEan13() {
  let digits = '200';
  for (let i = 0; i < 9; i += 1) digits += Math.floor(Math.random() * 10);
  const sum = digits.split('').reduce((acc, d, i) => acc + Number(d) * (i % 2 ? 3 : 1), 0);
  return digits + ((10 - (sum % 10)) % 10);
}

function slotsFromProduct(product: Product): PhotoSlot[] {
  const gallery = (product.images || []).filter((i) => i.url);
  if (gallery.length) {
    return gallery.map((item, i) => ({ key: `srv-${item.id ?? i}`, id: item.id ?? undefined, uri: absoluteUrl(item.url) }));
  }
  return product.image ? [{ key: 'legacy', uri: absoluteUrl(product.image) }] : [];
}

/** Choix rapide : saisie libre + puces des éléments existants (créés automatiquement sinon). */
function QuickPick({
  label, value, onChange, items, placeholder,
}: { label: string; value: string; onChange: (v: string) => void; items: OptionItem[]; placeholder?: string }) {
  const filtered = useMemo(() => {
    const q = value.trim().toLowerCase();
    const list = q ? items.filter((i) => i.name.toLowerCase().includes(q)) : items;
    return list.slice(0, 20);
  }, [items, value]);
  const isNew = Boolean(value.trim()) && !findByName(items, value);
  return (
    <View style={{ marginBottom: spacing.sm + 4 }}>
      <Field
        label={label}
        value={value}
        placeholder={placeholder}
        onChangeText={onChange}
        containerStyle={{ marginBottom: filtered.length || isNew ? 6 : 0 }}
        right={value ? <TextInput.Icon icon="close" onPress={() => onChange('')} accessibilityLabel={`Effacer ${label}`} /> : undefined}
        helper={isNew ? `« ${value.trim()} » sera créé automatiquement` : null}
      />
      {filtered.length > 0 ? (
        <ChipRow>
          {filtered.map((item) => {
            const on = item.name.toLowerCase() === value.trim().toLowerCase();
            return <Chip key={item.id} label={item.name} selected={on} onPress={() => onChange(on ? '' : item.name)} />;
          })}
        </ChipRow>
      ) : null}
    </View>
  );
}

export default function ProductFormScreen({ navigation, route }: Props) {
  const productId = (route.params as { productId?: number } | undefined)?.productId;
  const editing = productId != null;

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState<false | 'close' | 'next'>(false);
  const [product, setProduct] = useState<Product | null>(null);
  const [units, setUnits] = useState<OptionItem[]>([]);
  const [categories, setCategories] = useState<OptionItem[]>([]);
  const [brands, setBrands] = useState<OptionItem[]>([]);
  const [warehouses, setWarehouses] = useState<WarehouseItem[]>([]);
  const [warehouseId, setWarehouseId] = useState<number | null>(null);
  const [form, setForm] = useState(emptyForm);
  const [photos, setPhotos] = useState<PhotoSlot[]>([]);
  const [variants, setVariants] = useState<VariantDraft[]>([]);
  const [tiers, setTiers] = useState<TierDraft[]>([]);
  const [tierType, setTierType] = useState<WholesaleDiscountType>('percent');
  const [savedCount, setSavedCount] = useState(0);
  const [lastSaved, setLastSaved] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const toast = useRef(new Animated.Value(0)).current;
  const nameRef = useRef<ComponentRef<typeof RNTextInput>>(null);

  useEffect(() => {
    if (!assertWritable()) {
      navigation.goBack();
      return;
    }
    let cancelled = false;
    (async () => {
      try {
        const [u, c, b, w, lastUnit, lastBrand, lastCategory, current] = await Promise.all([
          fetchUnits().catch(() => [] as OptionItem[]),
          fetchCategories().catch(() => [] as OptionItem[]),
          fetchBrands().catch(() => [] as OptionItem[]),
          fetchWarehouses().catch(() => [] as WarehouseItem[]),
          AsyncStorage.getItem(LAST_UNIT_KEY),
          AsyncStorage.getItem(LAST_BRAND_KEY),
          AsyncStorage.getItem(LAST_CATEGORY_KEY),
          editing ? fetchProduct(productId) : Promise.resolve(null),
        ]);
        if (cancelled) return;
        setUnits(u);
        setCategories(c);
        setBrands(b);
        setWarehouses(w);
        setWarehouseId((w.find((x) => x.is_default) || w[0])?.id ?? null);
        if (current) {
          setProduct(current);
          setForm({
            name: current.name,
            sale_price: String(Number(current.sale_price || 0)),
            stock: String(Number(current.total_stock || 0)),
            category_name: current.category_name || '',
            sku: current.sku || '',
            description: current.description || '',
            brand_name: current.brand_name || '',
            unit_name: current.unit_name || DEFAULT_UNIT,
            purchase_price: Number(current.purchase_price || 0) ? String(Number(current.purchase_price)) : '',
            tax_rate: String(Number(current.tax_rate || 0)),
            min_stock: String(Number(current.min_stock || 0)),
            barcode: current.barcodes?.[0]?.code || '',
            track_batches: Boolean(current.track_batches),
          });
          setPhotos(slotsFromProduct(current));
          setVariants(variantsFromApi(current.attributes));
          const loaded = tiersFromApi(current.wholesale_tiers);
          setTierType(loaded.type);
          setTiers(loaded.tiers);
        } else {
          setForm((prev) => ({
            ...prev,
            unit_name: (lastUnit || DEFAULT_UNIT).trim(),
            brand_name: (lastBrand || '').trim(),
            category_name: (lastCategory || '').trim(),
          }));
        }
      } catch (err) {
        if (!cancelled) setError(getApiErrorMessage(err, 'Impossible de charger le produit.'));
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [productId]);

  const set = <K extends keyof typeof form>(key: K, value: (typeof form)[K]) =>
    setForm((prev) => ({ ...prev, [key]: value }));
  const num = (v: string) => v.replace(',', '.').replace(/[^0-9.]/g, '');

  const margin = useMemo(() => {
    const buy = Number(form.purchase_price || 0);
    const sell = Number(form.sale_price || 0);
    if (!buy || !sell) return null;
    return { amount: sell - buy, pct: ((sell - buy) / sell) * 100 };
  }, [form.purchase_price, form.sale_price]);

  const tierChecks = useMemo(() => checkTiers(tiers, tierType, form.sale_price), [tiers, tierType, form.sale_price]);
  const validTiers = tiers
    .map((t, i) => ({ qty: Number(t.min_qty), price: tierChecks[i]?.price, error: tierChecks[i]?.error }))
    .filter((t) => t.qty && t.price && !t.error)
    .sort((a, b) => a.qty - b.qty);

  const wholesaleSummary = (() => {
    if (!validTiers.length) return 'Facultatif · jusqu’à 5 paliers selon la quantité';
    const first = validTiers[0];
    if (validTiers.length === 1) return `${formatMoney(first.price)} dès ${first.qty}`;
    const last = validTiers[validTiers.length - 1];
    return `${validTiers.length} paliers · ${formatMoney(first.price)} → ${formatMoney(last.price)}`;
  })();
  const variantsSummary = variantsToApi(variants).map((a) => `${a.name} (${a.values.length})`).join(', ') || 'Tailles, couleurs, pointures…';
  const detailsSummary = [
    form.purchase_price && `Achat ${formatMoney(form.purchase_price)}`,
    form.brand_name,
    form.barcode && 'Code-barres',
  ].filter(Boolean).join(' · ') || 'Prix d’achat, marque, code-barres, description…';

  const showToast = () => {
    toast.setValue(0);
    Animated.sequence([
      Animated.spring(toast, { toValue: 1, useNativeDriver: true, friction: 7 }),
      Animated.delay(1800),
      Animated.timing(toast, { toValue: 0, duration: 250, useNativeDriver: true }),
    ]).start();
  };

  const syncPhotos = async (id: number) => {
    const originalIds = (product?.images || []).map((i) => i.id).filter((x): x is number => typeof x === 'number');
    const keptIds = photos.map((s) => s.id).filter((x): x is number => typeof x === 'number');
    for (const oldId of originalIds) {
      if (!keptIds.includes(oldId)) await deleteProductGalleryImage(id, oldId);
    }
    const finalIds: number[] = [];
    const known = new Set(keptIds);
    let failed = 0;
    for (const slot of photos.slice(0, MAX_PRODUCT_IMAGES)) {
      if (slot.id) {
        finalIds.push(slot.id);
        continue;
      }
      if (!slot.photo) continue;
      try {
        const updated = await addProductGalleryImage(id, slot.photo);
        const created = (updated.images || []).find((item) => typeof item.id === 'number' && !known.has(item.id) && !finalIds.includes(item.id));
        if (created?.id) {
          known.add(created.id);
          finalIds.push(created.id);
        }
      } catch {
        failed += 1;
      }
    }
    if (finalIds.length > 1 || (editing && finalIds.length)) await reorderProductGallery(id, finalIds);
    return failed;
  };

  const save = async (mode: 'close' | 'next') => {
    if (!assertWritable()) return;
    setError(null);
    if (!form.name.trim() || !form.sale_price) {
      hapticError();
      setError('Indiquez au minimum le nom et le prix de vente.');
      if (!form.name.trim()) nameRef.current?.focus();
      return;
    }
    const tierError = tierChecks.find((c) => c.error)?.error;
    if (tierError) {
      hapticError();
      setError(`Prix de gros : ${tierError}`);
      return;
    }
    setSaving(mode);
    try {
      const category = findByName(categories, form.category_name);
      const brand = findByName(brands, form.brand_name);
      const unit = findByName(units, form.unit_name);
      const payload = {
        name: form.name.trim(),
        sku: form.sku.trim(),
        description: form.description.trim(),
        category: category?.id ?? null,
        category_name: form.category_name.trim() || undefined,
        brand: brand?.id ?? null,
        brand_name: form.brand_name.trim() || undefined,
        unit: unit?.id ?? undefined,
        unit_name: form.unit_name.trim() || DEFAULT_UNIT,
        purchase_price: form.purchase_price || '0',
        sale_price: form.sale_price,
        wholesale_tiers: tiersToApi(tiers, tierType),
        attributes: variantsToApi(variants),
        tax_rate: form.tax_rate || '0',
        min_stock: form.min_stock || '0',
        track_batches: form.track_batches,
        barcodes: form.barcode.trim() ? [{ code: form.barcode.trim(), is_primary: true }] : [],
      };
      let saved: Product;
      if (editing) {
        saved = await updateProduct(productId, {
          ...payload,
          stock_quantity: form.stock === '' ? '0' : form.stock,
          ...(warehouseId ? { warehouse: warehouseId } : {}),
        });
      } else {
        saved = await createProduct({
          ...payload,
          initial_stock: form.stock || '0',
          ...(warehouseId ? { warehouse: warehouseId } : {}),
        } as Parameters<typeof createProduct>[0]);
      }
      const failed = await syncPhotos(saved.id);
      await AsyncStorage.multiSet([
        [LAST_UNIT_KEY, form.unit_name.trim() || DEFAULT_UNIT],
        [LAST_BRAND_KEY, form.brand_name.trim()],
        [LAST_CATEGORY_KEY, form.category_name.trim()],
      ]);
      hapticSuccess();
      if (failed) Alert.alert('Photos', `Produit enregistré, mais ${failed} photo(s) n’ont pas pu être envoyées.`);

      if (mode === 'next' && !editing) {
        setSavedCount((n) => n + 1);
        setLastSaved(form.name.trim());
        // On garde catégorie, marque et unité pour enchaîner une même famille de produits.
        setForm((prev) => ({ ...emptyForm, category_name: prev.category_name, brand_name: prev.brand_name, unit_name: prev.unit_name }));
        setPhotos([]);
        setVariants([]);
        setTiers([]);
        if (!category && form.category_name.trim()) fetchCategories().then(setCategories).catch(() => undefined);
        if (!brand && form.brand_name.trim()) fetchBrands().then(setBrands).catch(() => undefined);
        showToast();
        setTimeout(() => nameRef.current?.focus(), 350);
      } else {
        navigation.goBack();
      }
    } catch (err) {
      hapticError();
      setError(getApiErrorMessage(err, 'Impossible d’enregistrer le produit. Vérifiez votre connexion.'));
    } finally {
      setSaving(false);
    }
  };

  const remove = async () => {
    if (!editing) return;
    const ok = await confirmAsync('Supprimer ce produit ?', 'Il disparaîtra du catalogue, de la caisse et de la boutique.', 'Supprimer', true);
    if (!ok) return;
    try {
      await deleteProduct(productId);
      navigation.goBack();
    } catch (err) {
      setError(getApiErrorMessage(err, 'Suppression impossible.'));
    }
  };

  const title = editing ? 'Modifier le produit' : 'Nouveau produit';
  const subtitle = editing
    ? product?.name
    : savedCount ? `${savedCount} produit${savedCount > 1 ? 's' : ''} ajouté${savedCount > 1 ? 's' : ''}` : 'Le nom et le prix suffisent';

  if (loading) {
    return <Page header={<PageHeader title={title} />} scroll={false}><LoadingView /></Page>;
  }

  return (
    <Page
      keyboard
      header={(
        <PageHeader
          title={title}
          subtitle={subtitle || undefined}
          actions={editing ? [{ icon: 'trash-can-outline', label: 'Supprimer le produit', onPress: () => void remove(), color: colors.error }] : []}
        />
      )}
      footer={(
        <>
          {!editing ? (
            <Button
              variant="outline"
              icon="plus"
              label="Autre"
              accessibilityHint="Enregistre puis vide le formulaire pour saisir le produit suivant"
              onPress={() => void save('next')}
              loading={saving === 'next'}
              disabled={Boolean(saving)}
            />
          ) : null}
          <Button
            label={editing ? 'Enregistrer les modifications' : 'Enregistrer'}
            icon="check"
            onPress={() => void save('close')}
            loading={saving === 'close'}
            disabled={Boolean(saving)}
            style={{ flex: 1 }}
          />
        </>
      )}
    >
      {error ? <View style={{ marginBottom: spacing.md }}><Notice tone="error" message={error} /></View> : null}

      <View style={styles.block}>
        <ProductPhotos slots={photos} onChange={setPhotos} />
      </View>

      <Field
        ref={nameRef as never}
        label="Nom du produit"
        required
        value={form.name}
        onChangeText={(v) => set('name', v)}
        placeholder="Ex. Basket Nike Air blanche"
        returnKeyType="next"
        autoCapitalize="sentences"
      />
      <Row>
        <Field
          label="Prix de vente"
          required
          keyboardType="decimal-pad"
          value={form.sale_price}
          onChangeText={(v) => set('sale_price', num(v))}
          suffix="F"
          containerStyle={styles.flex}
        />
        <Field
          label={editing ? 'Stock actuel' : 'Quantité en stock'}
          keyboardType="decimal-pad"
          value={form.stock}
          placeholder="0"
          onChangeText={(v) => set('stock', num(v))}
          containerStyle={styles.flex}
        />
      </Row>
      {warehouses.length > 1 ? (
        <View style={styles.block}>
          <Text style={styles.label}>Entrepôt du stock</Text>
          <ChipRow>
            {warehouses.map((w) => (
              <Chip key={w.id} label={w.branch_name ? `${w.name} · ${w.branch_name}` : w.name} selected={warehouseId === w.id} onPress={() => setWarehouseId(w.id)} />
            ))}
          </ChipRow>
        </View>
      ) : null}
      <QuickPick
        label="Catégorie"
        value={form.category_name}
        onChange={(v) => set('category_name', v)}
        items={categories}
        placeholder="Choisissez ou tapez une catégorie"
      />

      <View style={{ marginTop: spacing.sm }}>
        <FormSection icon="tune-variant" title="Plus de détails" summary={detailsSummary}>
          <Field
            label="Prix d’achat"
            keyboardType="decimal-pad"
            value={form.purchase_price}
            onChangeText={(v) => set('purchase_price', num(v))}
            suffix="F"
            helper={margin ? `Marge : ${formatMoney(margin.amount)} (${margin.pct.toFixed(0)} %)` : 'Pour calculer votre marge automatiquement.'}
          />
          <Field label="Description" multiline numberOfLines={3} value={form.description} onChangeText={(v) => set('description', v)} placeholder="Visible par vos clients sur la boutique en ligne…" />
          <QuickPick label="Marque" value={form.brand_name} onChange={(v) => set('brand_name', v)} items={brands} placeholder="Ex. Nike, Samsung…" />
          <QuickPick label="Unité" value={form.unit_name} onChange={(v) => set('unit_name', v)} items={units} placeholder="Pièce, carton, kg…" />
          <Field
            label="Code-barres"
            value={form.barcode}
            onChangeText={(v) => set('barcode', v)}
            right={<TextInput.Icon icon="auto-fix" onPress={() => set('barcode', generateEan13())} accessibilityLabel="Générer un code-barres" />}
          />
          <Field label="Référence (SKU)" value={form.sku} onChangeText={(v) => set('sku', v)} autoCapitalize="characters" />
          <Row>
            <Field label="Alerte stock bas" keyboardType="decimal-pad" value={form.min_stock} onChangeText={(v) => set('min_stock', num(v))} containerStyle={styles.flex} />
            <Field label="TVA" keyboardType="decimal-pad" value={form.tax_rate} onChangeText={(v) => set('tax_rate', num(v))} suffix="%" containerStyle={styles.flex} />
          </Row>
          <SwitchRow
            title="Suivre les lots"
            description="Numéros de lot et dates d’expiration"
            value={form.track_batches}
            onValueChange={(v) => set('track_batches', v)}
          />
        </FormSection>

        <FormSection icon="palette-outline" title="Variantes" summary={variantsSummary}>
          <VariantsEditor value={variants} onChange={setVariants} />
        </FormSection>

        <FormSection icon="tag-multiple-outline" title="Prix de gros" summary={wholesaleSummary} defaultOpen={tiers.length > 0}>
          <WholesaleTiersEditor
            salePrice={form.sale_price}
            tiers={tiers}
            type={tierType}
            checks={tierChecks}
            onChange={setTiers}
            onTypeChange={setTierType}
          />
        </FormSection>
      </View>

      {editing ? (
        <Pressable onPress={() => void remove()} accessibilityRole="button" style={styles.deleteRow}>
          <MaterialCommunityIcons name="trash-can-outline" size={20} color={colors.error} />
          <Text style={styles.deleteText}>Supprimer ce produit</Text>
        </Pressable>
      ) : null}

      <Animated.View
        pointerEvents="none"
        accessibilityLiveRegion="polite"
        style={[
          styles.toast,
          { opacity: toast, transform: [{ translateY: toast.interpolate({ inputRange: [0, 1], outputRange: [-16, 0] }) }] },
        ]}
      >
        <MaterialCommunityIcons name="check-circle" size={18} color="#4ADE80" />
        <Text style={styles.toastText} numberOfLines={1}>« {lastSaved} » enregistré</Text>
      </Animated.View>
    </Page>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  block: { marginBottom: spacing.md },
  label: { fontSize: 13, fontWeight: '700', color: colors.textMuted, marginBottom: spacing.sm },
  deleteRow: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.sm,
    minHeight: 48, marginTop: spacing.md, borderRadius: radius.md,
  },
  deleteText: { color: colors.error, fontWeight: '700', fontSize: 15 },
  toast: {
    position: 'absolute', top: spacing.sm, alignSelf: 'center', flexDirection: 'row', alignItems: 'center', gap: 8,
    backgroundColor: colors.secondary, paddingHorizontal: 16, paddingVertical: 10, borderRadius: 999, maxWidth: '90%',
  },
  toastText: { color: '#fff', fontWeight: '600' },
});
