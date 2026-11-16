import { useEffect, useState } from 'react';
import { Alert, Image, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { ActivityIndicator, Avatar, Button, Checkbox, Chip, Menu, Text, TextInput } from 'react-native-paper';
import {
  createBrand,
  createCategory,
  fetchBrands,
  fetchCategories,
  fetchProducts,
  fetchUnits,
  type OptionItem,
  type Product,
} from '../api/auth';
import {
  addProductGalleryImage,
  deleteProduct,
  deleteProductGalleryImage,
  reorderProductGallery,
  updateProduct,
} from '../api/products';
import type { AppStackParamList } from '../navigation/types';
import { assertWritable } from '../subscription/lock';
import { colors, spacing } from '../theme/colors';
import { previewWholesalePrice, type WholesaleDiscountType } from '../utils/pricing';

type Props = NativeStackScreenProps<AppStackParamList, 'ProductEdit'>;

function MenuField({ label, value, items, onSelect }: {
  label: string; value: string; items: OptionItem[];
  onSelect: (item: OptionItem) => void;
}) {
  const [visible, setVisible] = useState(false);
  return (
    <Menu visible={visible} onDismiss={() => setVisible(false)} anchor={
      <TextInput label={label} value={value} mode="outlined" style={styles.input} editable={false}
        right={<TextInput.Icon icon="menu-down" onPress={() => setVisible(true)} />}
        onPressIn={() => setVisible(true)} />
    }>
      {items.map((item) => (
        <Menu.Item key={item.id} title={item.name} onPress={() => { onSelect(item); setVisible(false); }} />
      ))}
    </Menu>
  );
}

export default function ProductEditScreen({ navigation, route }: Props) {
  const { productId } = route.params;
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [units, setUnits] = useState<OptionItem[]>([]);
  const [categories, setCategories] = useState<OptionItem[]>([]);
  const [brands, setBrands] = useState<OptionItem[]>([]);
  const [imageSlots, setImageSlots] = useState<Array<{ id?: number; uri: string }>>([]);
  const [originalImageIds, setOriginalImageIds] = useState<number[]>([]);
  const [form, setForm] = useState({
    name: '', sku: '', description: '', category: null as number | null,
    category_name: '', brand: null as number | null, brand_name: '',
    unit: null as number | null, unit_name: '', purchase_price: '', sale_price: '',
    wholesale_min_qty: '10',
    wholesale_discount_type: 'price' as WholesaleDiscountType,
    wholesale_discount_value: '',
    wholesale_price: '',
    tax_rate: '0', min_stock: '0', max_stock: '', barcode: '', track_batches: false,
  });

  useEffect(() => {
    if (!assertWritable()) {
      navigation.goBack();
      return;
    }
    Promise.all([fetchUnits(), fetchCategories(), fetchBrands(), fetchProducts()])
      .then(([unitData, categoryData, brandData, products]) => {
        setUnits(unitData);
        setCategories(categoryData);
        setBrands(brandData);
        const product = products.find((p) => p.id === productId) as Product | undefined;
        if (product) {
          setForm({
            name: product.name,
            sku: product.sku || '',
            description: product.description || '',
            category: product.category,
            category_name: product.category_name || '',
            brand: product.brand,
            brand_name: product.brand_name || '',
            unit: product.unit,
            unit_name: product.unit_name,
            purchase_price: product.purchase_price,
            sale_price: product.sale_price,
            wholesale_min_qty: String(product.wholesale_min_qty ?? '10'),
            wholesale_discount_type: (product.wholesale_discount_type || 'price') as WholesaleDiscountType,
            wholesale_discount_value: product.wholesale_discount_value || '',
            wholesale_price: product.wholesale_price || '',
            tax_rate: product.tax_rate,
            min_stock: product.min_stock,
            max_stock: product.max_stock || '',
            barcode: product.barcodes?.[0]?.code || '',
            track_batches: product.track_batches,
          });
          const gallery = (product.images || [])
            .filter((item) => item.url)
            .map((item) => ({ id: item.id ?? undefined, uri: item.url }));
          const slots: Array<{ id?: number; uri: string }> = gallery.length
            ? gallery
            : (product.image ? [{ uri: product.image }] : []);
          setImageSlots(slots);
          setOriginalImageIds(slots.map((s) => s.id).filter((id): id is number => typeof id === 'number'));
        }
      })
      .finally(() => setLoading(false));
  }, [productId]);

  const persistTypedCategory = async (raw: string) => {
    const name = raw.trim();
    if (!name) {
      setForm((prev) => ({ ...prev, category: null }));
      return;
    }
    const match = categories.find((c) => c.name.toLowerCase() === name.toLowerCase());
    if (match) {
      setForm((prev) => ({ ...prev, category: match.id, category_name: match.name }));
      return;
    }
    try {
      const created = await createCategory(name);
      setCategories((prev) => [...prev, created].sort((a, b) => a.name.localeCompare(b.name, 'fr')));
      setForm((prev) => ({ ...prev, category: created.id, category_name: created.name }));
    } catch {
      /* product save still sends category_name */
    }
  };

  const persistTypedBrand = async (raw: string) => {
    const name = raw.trim();
    if (!name) {
      setForm((prev) => ({ ...prev, brand: null }));
      return;
    }
    const match = brands.find((b) => b.name.toLowerCase() === name.toLowerCase());
    if (match) {
      setForm((prev) => ({ ...prev, brand: match.id, brand_name: match.name }));
      return;
    }
    try {
      const created = await createBrand(name);
      setBrands((prev) => [...prev, created].sort((a, b) => a.name.localeCompare(b.name, 'fr')));
      setForm((prev) => ({ ...prev, brand: created.id, brand_name: created.name }));
    } catch {
      /* product save still sends brand_name */
    }
  };

  const pickImage = async () => {
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      quality: 0.7,
      allowsEditing: true,
    });
    if (!result.canceled && result.assets?.length) {
      const uri = result.assets[0].uri;
      setImageSlots((prev) => (prev.length >= 5 ? prev : [...prev, { uri }]));
    }
  };

  const handleSave = async () => {
    if (!assertWritable()) return;
    setSaving(true);
    try {
      await updateProduct(productId, {
        name: form.name.trim(),
        sku: form.sku.trim(),
        description: form.description.trim(),
        category: form.category,
        category_name: form.category_name.trim() || undefined,
        brand: form.brand,
        brand_name: form.brand_name.trim() || undefined,
        unit: form.unit || undefined,
        unit_name: form.unit_name.trim() || 'Pièce',
        purchase_price: form.purchase_price || '0',
        sale_price: form.sale_price,
        wholesale_min_qty: form.wholesale_min_qty || '10',
        wholesale_discount_type: form.wholesale_discount_type,
        wholesale_discount_value: form.wholesale_discount_value || null,
        wholesale_price: form.wholesale_discount_type === 'price' ? (form.wholesale_price || null) : null,
        tax_rate: form.tax_rate || '0',
        min_stock: form.min_stock || '0',
        max_stock: form.max_stock || null,
        track_batches: form.track_batches,
        barcodes: form.barcode.trim() ? [{ code: form.barcode.trim(), is_primary: true }] : [],
      });
      const keptIds = imageSlots.map((s) => s.id).filter((id): id is number => typeof id === 'number');
      for (const id of originalImageIds) {
        if (!keptIds.includes(id)) {
          await deleteProductGalleryImage(productId, id);
        }
      }
      const finalIds: number[] = [];
      const known = new Set(keptIds);
      for (const slot of imageSlots.slice(0, 5)) {
        if (!slot.id) {
          const updated = await addProductGalleryImage(productId, { uri: slot.uri });
          const created = (updated.images || []).find((item) => (
            typeof item.id === 'number' && !known.has(item.id) && !finalIds.includes(item.id)
          ));
          if (created?.id) {
            known.add(created.id);
            finalIds.push(created.id);
          }
        } else {
          finalIds.push(slot.id);
        }
      }
      if (finalIds.length) {
        await reorderProductGallery(productId, finalIds);
      }
      Alert.alert('OK', 'Produit mis à jour.', [{ text: 'OK', onPress: () => navigation.goBack() }]);
    } catch {
      Alert.alert('Erreur', 'Mise à jour impossible.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = () => {
    Alert.alert('Supprimer', 'Confirmer la suppression ?', [
      { text: 'Annuler', style: 'cancel' },
      {
        text: 'Supprimer', style: 'destructive', onPress: async () => {
          await deleteProduct(productId);
          navigation.goBack();
        },
      },
    ]);
  };

  if (loading) return <ActivityIndicator style={styles.loader} size="large" />;

  return (
    <ScrollView contentContainerStyle={styles.content}>
      <View style={styles.imageRow}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.thumbs}>
          {imageSlots.length === 0 ? (
            <Avatar.Icon size={72} icon="camera" style={styles.imagePlaceholder} color={colors.primary} />
          ) : (
            imageSlots.map((slot, index) => (
              <Pressable
                key={`${slot.id || slot.uri}-${index}`}
                onPress={() => setImageSlots((prev) => {
                  const next = [...prev];
                  const [item] = next.splice(index, 1);
                  next.unshift(item);
                  return next;
                })}
                onLongPress={() => setImageSlots((prev) => prev.filter((_, i) => i !== index))}
              >
                <Image source={{ uri: slot.uri }} style={[styles.image, index === 0 && styles.mainImage]} />
                {index === 0 ? <Text style={styles.mainLabel}>Principale</Text> : null}
              </Pressable>
            ))
          )}
        </ScrollView>
        <Button
          mode="outlined"
          icon="image"
          onPress={pickImage}
          style={styles.imageBtn}
          disabled={imageSlots.length >= 5}
        >
          {imageSlots.length ? `Ajouter une image (${imageSlots.length}/5)` : 'Ajouter une image'}
        </Button>
        <Text style={styles.hint}>Jusqu’à 10 photos. Touchez une miniature pour la mettre en principale. Appui long pour retirer.</Text>
      </View>

      <TextInput label="Nom" mode="outlined" style={styles.input} value={form.name} onChangeText={(v) => setForm({ ...form, name: v })} />
      <TextInput label="Prix détail (unité)" keyboardType="decimal-pad" mode="outlined" style={styles.input} value={form.sale_price} onChangeText={(v) => setForm({ ...form, sale_price: v })} />
      <Text variant="titleMedium" style={{ fontWeight: '800', marginBottom: 4, color: colors.primary }}>Prix de gros / promo</Text>
      <TextInput label="À partir de (quantité)" keyboardType="number-pad" mode="outlined" style={styles.input} value={form.wholesale_min_qty} onChangeText={(v) => setForm({ ...form, wholesale_min_qty: v })} />
      <MenuField
        label="Type de promo"
        value={form.wholesale_discount_type === 'percent' ? 'Réduction %' : form.wholesale_discount_type === 'amount' ? 'Réduction en F' : 'Nouveau prix unitaire'}
        items={[
          { id: 1, name: 'Nouveau prix unitaire' },
          { id: 2, name: 'Réduction %' },
          { id: 3, name: 'Réduction en F' },
        ]}
        onSelect={(i) => setForm({
          ...form,
          wholesale_discount_type: i.id === 2 ? 'percent' : i.id === 3 ? 'amount' : 'price',
        })}
      />
      {form.wholesale_discount_type === 'price' ? (
        <TextInput label="Prix de gros (unitaire)" keyboardType="decimal-pad" mode="outlined" style={styles.input} value={form.wholesale_price} onChangeText={(v) => setForm({ ...form, wholesale_price: v })} />
      ) : (
        <TextInput
          label={form.wholesale_discount_type === 'percent' ? 'Réduction (%)' : 'Réduction (F par unité)'}
          keyboardType="decimal-pad"
          mode="outlined"
          style={styles.input}
          value={form.wholesale_discount_value}
          onChangeText={(v) => setForm({ ...form, wholesale_discount_value: v })}
        />
      )}
      {(() => {
        const preview = previewWholesalePrice(form.sale_price, form.wholesale_discount_type, form.wholesale_discount_value, form.wholesale_price);
        if (!preview) return null;
        return <Text style={{ color: '#2E7D32', fontWeight: '700', marginBottom: 12 }}>Gros dès {form.wholesale_min_qty || 10} : {preview.toLocaleString('fr-FR')} F</Text>;
      })()}
      <TextInput label="Code-barres" mode="outlined" style={styles.input} value={form.barcode} onChangeText={(v) => setForm({ ...form, barcode: v })} />
      <TextInput
        label="Unité"
        mode="outlined"
        style={styles.input}
        value={form.unit_name}
        onChangeText={(v) => {
          const match = units.find((u) => u.name.toLowerCase() === v.trim().toLowerCase());
          setForm({ ...form, unit: match?.id ?? null, unit_name: v });
        }}
      />
      <TextInput
        label="Catégorie"
        mode="outlined"
        style={styles.input}
        value={form.category_name}
        placeholder="Vêtements, sandales, baskets…"
        onChangeText={(v) => {
          const match = categories.find((c) => c.name.toLowerCase() === v.trim().toLowerCase());
          setForm({ ...form, category: match?.id ?? null, category_name: v });
        }}
        onBlur={() => { void persistTypedCategory(form.category_name); }}
      />
      <Text style={styles.hint}>Saisissez une catégorie : elle s’ajoute à la liste.</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.thumbs}>
        {categories.slice(0, 24).map((item) => (
          <Chip
            key={item.id}
            selected={form.category === item.id}
            onPress={() => setForm({ ...form, category: item.id, category_name: item.name })}
            style={{ marginRight: 8, marginBottom: 12 }}
          >
            {item.name}
          </Chip>
        ))}
      </ScrollView>
      <TextInput
        label="Marque"
        mode="outlined"
        style={styles.input}
        value={form.brand_name}
        placeholder="Nike, Samsung…"
        onChangeText={(v) => {
          const match = brands.find((b) => b.name.toLowerCase() === v.trim().toLowerCase());
          setForm({ ...form, brand: match?.id ?? null, brand_name: v });
        }}
        onBlur={() => { void persistTypedBrand(form.brand_name); }}
      />
      <Text style={styles.hint}>Saisissez une marque : elle s’ajoute à la liste.</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.thumbs}>
        {brands.slice(0, 24).map((item) => (
          <Chip
            key={item.id}
            selected={form.brand === item.id}
            onPress={() => setForm({ ...form, brand: item.id, brand_name: item.name })}
            style={{ marginRight: 8, marginBottom: 12 }}
          >
            {item.name}
          </Chip>
        ))}
      </ScrollView>
      <Button mode="contained" onPress={handleSave} loading={saving} style={{ marginBottom: 8 }}>Enregistrer</Button>
      <Button mode="outlined" textColor={colors.error} onPress={handleDelete}>Supprimer</Button>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: spacing.md, backgroundColor: colors.background },
  loader: { marginTop: 48 },
  input: { marginBottom: 12 },
  imageRow: { alignItems: 'center', marginBottom: 16, gap: 8 },
  thumbs: { alignItems: 'flex-end', gap: 8, paddingRight: 8 },
  image: { width: 72, height: 72, borderRadius: 12, backgroundColor: '#E5E7EB' },
  mainImage: { width: 96, height: 96, borderWidth: 2, borderColor: colors.primary },
  mainLabel: { fontSize: 11, fontWeight: '700', textAlign: 'center', marginTop: 4, color: colors.primary },
  hint: { color: '#64748B', marginTop: 4, textAlign: 'center' },
  imagePlaceholder: { backgroundColor: colors.primary + '15' },
  imageBtn: { marginTop: 4 },
});
