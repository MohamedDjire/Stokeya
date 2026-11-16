import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert,
  Animated,
  Image,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput as RNTextInput,
  View,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as ImagePicker from 'expo-image-picker';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  ActivityIndicator,
  Button,
  Checkbox,
  Chip,
  Icon,
  List,
  SegmentedButtons,
  Text,
  TextInput,
} from 'react-native-paper';

import {
  createProduct,
  fetchBrands,
  fetchCategories,
  fetchUnits,
  type OptionItem,
} from '../api/auth';
import { addProductGalleryImage } from '../api/products';
import { colors } from '../theme/colors';
import { previewWholesalePrice } from '../utils/pricing';
import type { AppStackParamList } from '../navigation/types';
import { assertWritable } from '../subscription/lock';

type Props = NativeStackScreenProps<AppStackParamList, 'ProductCreate'>;

const LAST_UNIT_KEY = 'stokeya_last_unit_name';
const LAST_BRAND_KEY = 'stokeya_last_brand_name';
const LAST_CATEGORY_KEY = 'stokeya_last_category_name';
const MAX_IMAGES = 10;

const emptyForm = {
  name: '',
  sale_price: '',
  stock: '',
  category_name: '',
  sku: '',
  description: '',
  brand_name: '',
  unit_name: 'Pièce',
  purchase_price: '',
  wholesale_min_qty: '10',
  wholesale_discount_type: 'price' as 'price' | 'percent' | 'amount',
  wholesale_discount_value: '',
  wholesale_price: '',
  tax_rate: '0',
  min_stock: '0',
  max_stock: '',
  barcode: '',
  track_batches: false,
};

function findByName(list: OptionItem[], name: string) {
  const wanted = name.trim().toLowerCase();
  return wanted ? list.find((item) => item.name.toLowerCase() === wanted) : undefined;
}

/** Code-barres interne EAN-13 (préfixe 200 = usage magasin) avec clé de contrôle valide. */
function generateEan13() {
  let digits = '200';
  for (let i = 0; i < 9; i += 1) digits += Math.floor(Math.random() * 10);
  const sum = digits.split('').reduce((acc, d, i) => acc + Number(d) * (i % 2 ? 3 : 1), 0);
  return digits + ((10 - (sum % 10)) % 10);
}

function formatF(value: number) {
  return `${Math.round(value).toLocaleString('fr-FR')} F`;
}

/** Choix rapide : chips horizontaux + saisie libre (le serveur crée l'élément s'il n'existe pas). */
function QuickPick({
  label, value, onChange, items, placeholder,
}: { label: string; value: string; onChange: (v: string) => void; items: OptionItem[]; placeholder?: string }) {
  const filtered = useMemo(() => {
    const q = value.trim().toLowerCase();
    const list = q ? items.filter((i) => i.name.toLowerCase().includes(q)) : items;
    return list.slice(0, 20);
  }, [items, value]);
  const isNew = value.trim() && !findByName(items, value);
  return (
    <View style={styles.block}>
      <TextInput
        label={label}
        mode="outlined"
        value={value}
        placeholder={placeholder}
        onChangeText={onChange}
        outlineStyle={styles.outline}
        right={value ? <TextInput.Icon icon="close" onPress={() => onChange('')} /> : undefined}
      />
      {isNew ? <Text style={styles.newHint}>Nouveau : « {value.trim()} » sera créé automatiquement</Text> : null}
      {filtered.length > 0 && (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips} keyboardShouldPersistTaps="handled">
          {filtered.map((item) => {
            const selected = item.name.toLowerCase() === value.trim().toLowerCase();
            return (
              <Chip
                key={item.id}
                selected={selected}
                showSelectedCheck={false}
                onPress={() => onChange(selected ? '' : item.name)}
                style={[styles.chip, selected && styles.chipSelected]}
                textStyle={selected ? styles.chipSelectedText : undefined}
                compact
              >
                {item.name}
              </Chip>
            );
          })}
        </ScrollView>
      )}
    </View>
  );
}

export default function ProductCreateScreen({ navigation }: Props) {
  const insets = useSafeAreaInsets();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState<false | 'close' | 'next'>(false);
  const [units, setUnits] = useState<OptionItem[]>([]);
  const [categories, setCategories] = useState<OptionItem[]>([]);
  const [brands, setBrands] = useState<OptionItem[]>([]);
  const [imageUris, setImageUris] = useState<string[]>([]);
  const [form, setForm] = useState(emptyForm);
  const [savedCount, setSavedCount] = useState(0);
  const [lastSaved, setLastSaved] = useState<string | null>(null);
  const [openSection, setOpenSection] = useState<string | null>(null);
  const toast = useRef(new Animated.Value(0)).current;
  const nameRef = useRef<RNTextInput>(null);
  const scrollRef = useRef<ScrollView>(null);

  useEffect(() => {
    if (!assertWritable()) {
      navigation.goBack();
      return;
    }
    Promise.all([
      fetchUnits(),
      fetchCategories(),
      fetchBrands(),
      AsyncStorage.getItem(LAST_UNIT_KEY),
      AsyncStorage.getItem(LAST_BRAND_KEY),
      AsyncStorage.getItem(LAST_CATEGORY_KEY),
    ])
      .then(([unitData, categoryData, brandData, lastUnit, lastBrand, lastCategory]) => {
        setUnits(unitData);
        setCategories(categoryData);
        setBrands(brandData);
        setForm((prev) => ({
          ...prev,
          unit_name: (lastUnit || 'Pièce').trim(),
          brand_name: (lastBrand || '').trim(),
          category_name: (lastCategory || '').trim(),
        }));
      })
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    navigation.setOptions({ title: savedCount ? `Nouveau produit · ${savedCount} ajouté${savedCount > 1 ? 's' : ''}` : 'Nouveau produit' });
  }, [navigation, savedCount]);

  const update = <K extends keyof typeof form>(key: K, value: (typeof form)[K]) => {
    setForm((prev) => ({ ...prev, [key]: value }));
  };

  const margin = useMemo(() => {
    const buy = Number(form.purchase_price || 0);
    const sell = Number(form.sale_price || 0);
    if (!buy || !sell) return null;
    return { amount: sell - buy, pct: ((sell - buy) / sell) * 100 };
  }, [form.purchase_price, form.sale_price]);

  const wholesalePreview = previewWholesalePrice(
    form.sale_price, form.wholesale_discount_type, form.wholesale_discount_value, form.wholesale_price,
  );

  const addImage = (uri: string) => setImageUris((prev) => (prev.length >= MAX_IMAGES ? prev : [...prev, uri]));

  const takePhoto = async () => {
    const perm = await ImagePicker.requestCameraPermissionsAsync();
    if (!perm.granted) {
      Alert.alert('Appareil photo', 'Autorisez l’accès à l’appareil photo dans les réglages du téléphone.');
      return;
    }
    const result = await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 0.7, allowsEditing: true, aspect: [1, 1] });
    if (!result.canceled && result.assets?.length) addImage(result.assets[0].uri);
  };

  const pickImages = async () => {
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      quality: 0.7,
      allowsMultipleSelection: true,
      selectionLimit: MAX_IMAGES - imageUris.length,
    });
    if (!result.canceled && result.assets?.length) {
      setImageUris((prev) => [...prev, ...result.assets.map((a) => a.uri)].slice(0, MAX_IMAGES));
    }
  };

  const showToast = () => {
    toast.setValue(0);
    Animated.sequence([
      Animated.spring(toast, { toValue: 1, useNativeDriver: true, friction: 7 }),
      Animated.delay(1800),
      Animated.timing(toast, { toValue: 0, duration: 250, useNativeDriver: true }),
    ]).start();
  };

  const handleSave = async (mode: 'close' | 'next') => {
    if (!assertWritable()) return;
    if (!form.name.trim() || !form.sale_price) {
      Alert.alert('Presque fini', 'Indiquez au minimum le nom et le prix de vente.');
      return;
    }
    setSaving(mode);
    try {
      const category = findByName(categories, form.category_name);
      const brand = findByName(brands, form.brand_name);
      const unit = findByName(units, form.unit_name);
      const product = await createProduct({
        name: form.name.trim(),
        sku: form.sku.trim(),
        description: form.description.trim(),
        category: category?.id ?? null,
        category_name: form.category_name.trim() || undefined,
        brand: brand?.id ?? null,
        brand_name: form.brand_name.trim() || undefined,
        unit: unit?.id ?? undefined,
        unit_name: form.unit_name.trim() || 'Pièce',
        purchase_price: form.purchase_price || '0',
        sale_price: form.sale_price,
        wholesale_min_qty: form.wholesale_min_qty || '10',
        wholesale_discount_type: form.wholesale_discount_type,
        wholesale_discount_value: form.wholesale_discount_value || null,
        wholesale_price: form.wholesale_discount_type === 'price' ? (form.wholesale_price || null) : null,
        tax_rate: form.tax_rate || '0',
        min_stock: form.min_stock || '0',
        max_stock: form.max_stock || undefined,
        track_batches: form.track_batches,
        initial_stock: form.stock || '0',
        barcodes: form.barcode.trim() ? [{ code: form.barcode.trim(), is_primary: true }] : [],
      });

      if (imageUris.length) {
        try {
          for (const uri of imageUris.slice(0, MAX_IMAGES)) {
            await addProductGalleryImage(product.id, { uri });
          }
        } catch {
          Alert.alert('Photos', 'Produit créé, mais certaines photos n’ont pas pu être envoyées.');
        }
      }

      await AsyncStorage.multiSet([
        [LAST_UNIT_KEY, form.unit_name.trim() || 'Pièce'],
        [LAST_BRAND_KEY, form.brand_name.trim()],
        [LAST_CATEGORY_KEY, form.category_name.trim()],
      ]);

      if (mode === 'next') {
        setSavedCount((n) => n + 1);
        setLastSaved(form.name.trim());
        // On garde catégorie, marque et unité pour enchaîner une même famille de produits.
        setForm((prev) => ({
          ...emptyForm,
          category_name: prev.category_name,
          brand_name: prev.brand_name,
          unit_name: prev.unit_name,
        }));
        setImageUris([]);
        if (!category && form.category_name.trim()) fetchCategories().then(setCategories).catch(() => undefined);
        if (!brand && form.brand_name.trim()) fetchBrands().then(setBrands).catch(() => undefined);
        scrollRef.current?.scrollTo({ y: 0, animated: true });
        showToast();
        setTimeout(() => nameRef.current?.focus(), 350);
      } else {
        navigation.goBack();
      }
    } catch {
      Alert.alert('Erreur', 'Impossible d’enregistrer le produit. Vérifiez votre connexion.');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return <View style={styles.container}><ActivityIndicator style={styles.loader} size="large" /></View>;
  }

  const sectionProps = (id: string) => ({
    expanded: openSection === id,
    onPress: () => setOpenSection((cur) => (cur === id ? null : id)),
    style: styles.accordion,
    titleStyle: styles.accordionTitle,
    descriptionStyle: styles.accordionDesc,
  });

  return (
    <KeyboardAvoidingView style={styles.container} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView ref={scrollRef} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        {/* Photos */}
        {imageUris.length === 0 ? (
          <View style={styles.photoEmpty}>
            <Pressable style={({ pressed }) => [styles.photoBtn, pressed && styles.pressed]} onPress={takePhoto}>
              <Icon source="camera-outline" size={28} color={colors.primary} />
              <Text style={styles.photoBtnText}>Prendre une photo</Text>
            </Pressable>
            <Pressable style={({ pressed }) => [styles.photoBtn, pressed && styles.pressed]} onPress={pickImages}>
              <Icon source="image-multiple-outline" size={28} color={colors.primary} />
              <Text style={styles.photoBtnText}>Galerie</Text>
            </Pressable>
          </View>
        ) : (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.thumbs}>
            {imageUris.map((uri, index) => (
              <Pressable
                key={`${uri}-${index}`}
                onPress={() => setImageUris((prev) => {
                  const next = [...prev];
                  const [item] = next.splice(index, 1);
                  next.unshift(item);
                  return next;
                })}
              >
                <Image source={{ uri }} style={[styles.thumb, index === 0 && styles.thumbMain]} />
                {index === 0 ? <Text style={styles.mainBadge}>★ Principale</Text> : null}
                <Pressable hitSlop={8} style={styles.removeThumb} onPress={() => setImageUris((prev) => prev.filter((_, i) => i !== index))}>
                  <Icon source="close" size={14} color="#fff" />
                </Pressable>
              </Pressable>
            ))}
            {imageUris.length < MAX_IMAGES && (
              <View style={styles.addThumbCol}>
                <Pressable style={styles.addThumb} onPress={takePhoto}><Icon source="camera-plus-outline" size={22} color={colors.primary} /></Pressable>
                <Pressable style={styles.addThumb} onPress={pickImages}><Icon source="image-plus" size={22} color={colors.primary} /></Pressable>
              </View>
            )}
          </ScrollView>
        )}

        {/* L'essentiel */}
        <TextInput
          ref={nameRef}
          label="Nom du produit *"
          mode="outlined"
          value={form.name}
          onChangeText={(v) => update('name', v)}
          placeholder="Ex. Basket Nike Air blanche"
          outlineStyle={styles.outline}
          style={styles.block}
          returnKeyType="next"
        />
        <View style={[styles.row, styles.block]}>
          <TextInput
            label="Prix de vente *"
            mode="outlined"
            keyboardType="decimal-pad"
            value={form.sale_price}
            onChangeText={(v) => update('sale_price', v)}
            right={<TextInput.Affix text="F" />}
            outlineStyle={styles.outline}
            style={styles.flex}
          />
          <TextInput
            label="Quantité en stock"
            mode="outlined"
            keyboardType="decimal-pad"
            value={form.stock}
            placeholder="0"
            onChangeText={(v) => update('stock', v)}
            outlineStyle={styles.outline}
            style={styles.flex}
          />
        </View>
        <QuickPick
          label="Catégorie"
          value={form.category_name}
          onChange={(v) => update('category_name', v)}
          items={categories}
          placeholder="Choisissez ou tapez une catégorie"
        />

        {/* Options repliées */}
        <View style={styles.sections}>
          <List.Accordion
            title="Plus de détails"
            description={[form.purchase_price && `Achat ${formatF(Number(form.purchase_price))}`, form.brand_name].filter(Boolean).join(' · ') || 'Prix d’achat, marque, code-barres…'}
            left={(p) => <List.Icon {...p} icon="tune-variant" color={colors.primary} />}
            {...sectionProps('details')}
          >
            <View style={styles.sectionBody}>
              <TextInput
                label="Prix d’achat"
                mode="outlined"
                keyboardType="decimal-pad"
                value={form.purchase_price}
                onChangeText={(v) => update('purchase_price', v)}
                right={<TextInput.Affix text="F" />}
                outlineStyle={styles.outline}
              />
              <Text style={[styles.hint, margin && { color: margin.amount >= 0 ? colors.success : colors.error, fontWeight: '700' }]}>
                {margin ? `Marge : ${formatF(margin.amount)} (${margin.pct.toFixed(0)} %)` : 'Pour calculer votre marge automatiquement.'}
              </Text>
              <TextInput label="Description" mode="outlined" multiline value={form.description} onChangeText={(v) => update('description', v)} outlineStyle={styles.outline} style={styles.block} />
              <QuickPick label="Marque" value={form.brand_name} onChange={(v) => update('brand_name', v)} items={brands} placeholder="Ex. Nike, Samsung…" />
              <QuickPick label="Unité" value={form.unit_name} onChange={(v) => update('unit_name', v)} items={units} placeholder="Pièce, carton, kg…" />
              <TextInput
                label="Code-barres"
                mode="outlined"
                value={form.barcode}
                onChangeText={(v) => update('barcode', v)}
                outlineStyle={styles.outline}
                style={styles.block}
                right={(
                  <TextInput.Icon icon="auto-fix" onPress={() => update('barcode', generateEan13())} />
                )}
              />
              <TextInput label="Référence (SKU)" mode="outlined" value={form.sku} onChangeText={(v) => update('sku', v)} outlineStyle={styles.outline} style={styles.block} />
              <View style={[styles.row, styles.block]}>
                <TextInput label="Alerte stock bas" mode="outlined" keyboardType="decimal-pad" value={form.min_stock} onChangeText={(v) => update('min_stock', v)} outlineStyle={styles.outline} style={styles.flex} />
                <TextInput label="TVA %" mode="outlined" keyboardType="decimal-pad" value={form.tax_rate} onChangeText={(v) => update('tax_rate', v)} outlineStyle={styles.outline} style={styles.flex} />
              </View>
              <Pressable style={styles.checkboxRow} onPress={() => update('track_batches', !form.track_batches)}>
                <Checkbox status={form.track_batches ? 'checked' : 'unchecked'} onPress={() => update('track_batches', !form.track_batches)} />
                <Text>Suivre les lots / dates d’expiration</Text>
              </Pressable>
            </View>
          </List.Accordion>

          <List.Accordion
            title="Prix de gros"
            description={wholesalePreview && form.sale_price ? `${formatF(wholesalePreview)} dès ${form.wholesale_min_qty || 10}` : 'Facultatif'}
            left={(p) => <List.Icon {...p} icon="tag-outline" color={colors.primary} />}
            {...sectionProps('wholesale')}
          >
            <View style={styles.sectionBody}>
              <SegmentedButtons
                value={form.wholesale_discount_type}
                onValueChange={(v) => update('wholesale_discount_type', v as typeof form.wholesale_discount_type)}
                buttons={[
                  { value: 'price', label: 'Prix' },
                  { value: 'percent', label: 'Remise %' },
                  { value: 'amount', label: 'Remise F' },
                ]}
                style={styles.block}
              />
              <View style={[styles.row, styles.block]}>
                <TextInput label="À partir de" mode="outlined" keyboardType="number-pad" value={form.wholesale_min_qty} onChangeText={(v) => update('wholesale_min_qty', v)} right={<TextInput.Affix text="pcs" />} outlineStyle={styles.outline} style={styles.flex} />
                {form.wholesale_discount_type === 'price' ? (
                  <TextInput label="Prix de gros" mode="outlined" keyboardType="decimal-pad" value={form.wholesale_price} onChangeText={(v) => update('wholesale_price', v)} right={<TextInput.Affix text="F" />} outlineStyle={styles.outline} style={styles.flex} />
                ) : (
                  <TextInput
                    label="Remise"
                    mode="outlined"
                    keyboardType="decimal-pad"
                    value={form.wholesale_discount_value}
                    onChangeText={(v) => update('wholesale_discount_value', v)}
                    right={<TextInput.Affix text={form.wholesale_discount_type === 'percent' ? '%' : 'F'} />}
                    outlineStyle={styles.outline}
                    style={styles.flex}
                  />
                )}
              </View>
              {wholesalePreview && form.sale_price ? (
                <Text style={styles.preview}>
                  Détail {formatF(Number(form.sale_price))} → gros dès {form.wholesale_min_qty || 10} : {formatF(wholesalePreview)}
                </Text>
              ) : (
                <Text style={styles.hint}>Ex. 10 000 F l’unité, dès 10 pièces → 9 300 F</Text>
              )}
            </View>
          </List.Accordion>
        </View>
      </ScrollView>

      {/* Confirmation animée */}
      <Animated.View
        pointerEvents="none"
        style={[
          styles.toast,
          { top: 12, opacity: toast, transform: [{ translateY: toast.interpolate({ inputRange: [0, 1], outputRange: [-20, 0] }) }] },
        ]}
      >
        <Icon source="check-circle" size={18} color="#4ADE80" />
        <Text style={styles.toastText} numberOfLines={1}>« {lastSaved} » enregistré</Text>
      </Animated.View>

      {/* Barre d'action fixe */}
      <View style={[styles.footer, { paddingBottom: 12 + insets.bottom }]}>
        <Button
          mode="outlined"
          onPress={() => void handleSave('next')}
          loading={saving === 'next'}
          disabled={Boolean(saving)}
          style={styles.footerBtn}
          contentStyle={styles.footerBtnContent}
        >
          + Autre
        </Button>
        <Button
          mode="contained"
          onPress={() => void handleSave('close')}
          loading={saving === 'close'}
          disabled={Boolean(saving)}
          style={[styles.footerBtn, styles.flex]}
          contentStyle={styles.footerBtnContent}
        >
          Enregistrer
        </Button>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  loader: { marginTop: 48 },
  content: { padding: 16, paddingBottom: 24 },
  block: { marginBottom: 12 },
  row: { flexDirection: 'row', gap: 10 },
  flex: { flex: 1 },
  outline: { borderRadius: 12 },
  chips: { gap: 6, paddingTop: 8 },
  chip: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  chipSelected: { backgroundColor: colors.secondary, borderColor: colors.secondary },
  chipSelectedText: { color: '#fff', fontWeight: '700' },
  newHint: { color: colors.primary, fontSize: 12, marginTop: 4, fontWeight: '600' },
  hint: { color: colors.textMuted, fontSize: 12, marginTop: 4, marginBottom: 12 },
  preview: { color: colors.success, fontWeight: '700' },
  photoEmpty: { flexDirection: 'row', gap: 10, marginBottom: 16 },
  photoBtn: {
    flex: 1, alignItems: 'center', justifyContent: 'center', gap: 6, paddingVertical: 22,
    borderRadius: 16, borderWidth: 2, borderStyle: 'dashed', borderColor: colors.primary + '55', backgroundColor: colors.primary + '0D',
  },
  pressed: { opacity: 0.7, transform: [{ scale: 0.98 }] },
  photoBtnText: { fontWeight: '700', color: colors.text },
  thumbs: { gap: 10, paddingBottom: 16, paddingTop: 6, alignItems: 'flex-start' },
  thumb: { width: 76, height: 76, borderRadius: 12, backgroundColor: '#E5E7EB' },
  thumbMain: { width: 104, height: 104, borderWidth: 2, borderColor: colors.primary },
  mainBadge: { fontSize: 11, fontWeight: '700', color: colors.primary, marginTop: 4, textAlign: 'center' },
  removeThumb: {
    position: 'absolute', top: -6, right: -6, width: 22, height: 22, borderRadius: 11,
    backgroundColor: 'rgba(15,27,36,0.8)', alignItems: 'center', justifyContent: 'center',
  },
  addThumbCol: { gap: 8 },
  addThumb: {
    width: 48, height: 48, borderRadius: 12, borderWidth: 1.5, borderStyle: 'dashed',
    borderColor: colors.primary + '77', alignItems: 'center', justifyContent: 'center',
  },
  sections: { gap: 10, marginTop: 4 },
  accordion: { backgroundColor: colors.surface, borderRadius: 14, borderWidth: 1, borderColor: colors.border },
  accordionTitle: { fontWeight: '700', color: colors.text },
  accordionDesc: { fontSize: 12, color: colors.textMuted },
  sectionBody: { backgroundColor: colors.surface, paddingHorizontal: 14, paddingTop: 12, paddingBottom: 6, borderRadius: 14, marginTop: -6 },
  checkboxRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 8, marginLeft: -8 },
  toast: {
    position: 'absolute', alignSelf: 'center', flexDirection: 'row', alignItems: 'center', gap: 8,
    backgroundColor: '#0F1B24', paddingHorizontal: 16, paddingVertical: 10, borderRadius: 999, maxWidth: '90%',
  },
  toastText: { color: '#fff', fontWeight: '600' },
  footer: {
    flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16, paddingTop: 12,
    backgroundColor: colors.surface, borderTopWidth: 1, borderTopColor: colors.border,
  },
  footerBtn: { borderRadius: 999 },
  footerBtnContent: { height: 48 },
});
