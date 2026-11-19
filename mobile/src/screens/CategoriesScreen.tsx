import { useCallback, useEffect, useState } from 'react';
import { FlatList, Pressable, RefreshControl, StyleSheet, Text, View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import Page, { PageHeader } from '../components/ui/Page';
import { Button, EmptyState, Fab, ListItem, LoadingView, Notice, SearchField, Segmented } from '../components/ui/kit';
import { Field } from '../components/ui/forms';
import PickerField from '../components/ui/PickerField';
import Sheet from '../components/ui/Sheet';
import { createCategory, createTag, fetchCategories, fetchTags, type Category, type Tag } from '../api/categories';
import { getApiErrorMessage } from '../api/errors';
import { colors, radius, spacing, type } from '../theme/colors';
import { success as hapticSuccess, tap } from '../utils/haptics';
import { assertWritable } from '../subscription/lock';

type Tab = 'categories' | 'tags';
const TAG_COLORS = ['#0D9488', '#1565C0', '#7C3AED', '#DB2777', '#DC2626', '#EA580C', '#CA8A04', '#16A34A', '#0B1F3A'];

export default function CategoriesScreen() {
  const [tab, setTab] = useState<Tab>('categories');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [categories, setCategories] = useState<Category[]>([]);
  const [tags, setTags] = useState<Tag[]>([]);
  const [open, setOpen] = useState(false);
  const [name, setName] = useState('');
  const [parent, setParent] = useState<number | null>(null);
  const [color, setColor] = useState(TAG_COLORS[0]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (q?: string) => {
    try {
      const [c, t] = await Promise.all([fetchCategories(q), fetchTags(q)]);
      setCategories(c);
      setTags(t);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    const t = setTimeout(() => { void load(search.trim() || undefined); }, search ? 280 : 0);
    return () => clearTimeout(t);
  }, [search, load]);

  const start = () => {
    if (!assertWritable()) return;
    setName('');
    setParent(null);
    setError(null);
    setOpen(true);
  };

  const save = async () => {
    if (!name.trim()) return setError('Le nom est obligatoire.');
    setSaving(true);
    setError(null);
    try {
      if (tab === 'categories') await createCategory({ name: name.trim(), parent });
      else await createTag({ name: name.trim(), color });
      hapticSuccess();
      setOpen(false);
      await load(search.trim() || undefined);
    } catch (err) {
      setError(getApiErrorMessage(err, 'Enregistrement impossible.'));
    } finally {
      setSaving(false);
    }
  };

  const isCat = tab === 'categories';

  return (
    <Page
      scroll={false}
      header={(
        <PageHeader title="Catégories & tags" subtitle="Organisez votre catalogue">
          <Segmented
            value={tab}
            onChange={setTab}
            options={[{ value: 'categories', label: `Catégories (${categories.length})` }, { value: 'tags', label: `Tags (${tags.length})` }]}
            style={{ marginBottom: spacing.sm }}
          />
          <SearchField value={search} onChangeText={setSearch} />
        </PageHeader>
      )}
    >
      {loading ? <LoadingView /> : isCat ? (
        <FlatList
          data={categories}
          keyExtractor={(i) => String(i.id)}
          contentContainerStyle={styles.list}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); void load(search.trim() || undefined); }} tintColor={colors.primary} />}
          ItemSeparatorComponent={() => <View style={{ height: spacing.sm }} />}
          ListEmptyComponent={<EmptyState icon="shape-outline" title="Aucune catégorie" message="Ex. Vêtements, Chaussures, Boissons…" action="Créer une catégorie" onAction={start} />}
          renderItem={({ item }) => (
            <ListItem
              icon={item.parent ? 'subdirectory-arrow-right' : 'folder-outline'}
              iconColor="#5D4037"
              title={item.name}
              subtitle={item.parent_name ? `Dans « ${item.parent_name} »` : 'Catégorie principale'}
              style={styles.item}
            />
          )}
        />
      ) : (
        <FlatList
          data={tags}
          keyExtractor={(i) => String(i.id)}
          contentContainerStyle={[styles.list, styles.tagWrap]}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); void load(search.trim() || undefined); }} tintColor={colors.primary} />}
          ListEmptyComponent={<EmptyState icon="tag-outline" title="Aucun tag" message="Ex. Nouveauté, Promo, Bio…" action="Créer un tag" onAction={start} />}
          renderItem={({ item }) => (
            <View style={[styles.tag, { backgroundColor: `${item.color || colors.primary}1F`, borderColor: `${item.color || colors.primary}55` }]}>
              <View style={[styles.tagDot, { backgroundColor: item.color || colors.primary }]} />
              <Text style={[styles.tagText, { color: item.color || colors.primary }]}>{item.name}</Text>
            </View>
          )}
        />
      )}
      <Fab label={isCat ? 'Catégorie' : 'Tag'} onPress={start} />

      <Sheet
        visible={open}
        title={isCat ? 'Nouvelle catégorie' : 'Nouveau tag'}
        onClose={() => setOpen(false)}
        footer={<Button label="Créer" icon="check" onPress={() => void save()} loading={saving} style={{ flex: 1 }} />}
      >
        {error ? <View style={{ marginBottom: spacing.md }}><Notice tone="error" message={error} /></View> : null}
        <Field label="Nom" required value={name} onChangeText={setName} autoFocus autoCapitalize="sentences" />
        {isCat ? (
          <PickerField
            label="Catégorie parente"
            icon="folder-outline"
            allowClear
            placeholder="Aucune (catégorie principale)"
            value={parent}
            onChange={(v) => setParent(v as number | null)}
            options={categories.filter((c) => !c.parent).map((c) => ({ value: c.id, label: c.name }))}
          />
        ) : (
          <>
            <Text style={styles.label}>Couleur</Text>
            <View style={styles.colors}>
              {TAG_COLORS.map((c) => (
                <Pressable
                  key={c}
                  onPress={() => { tap(); setColor(c); }}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: color === c }}
                  accessibilityLabel={`Couleur ${c}`}
                  style={[styles.swatch, { backgroundColor: c }, color === c && styles.swatchOn]}
                >
                  {color === c ? <MaterialCommunityIcons name="check" size={18} color="#fff" /> : null}
                </Pressable>
              ))}
            </View>
          </>
        )}
      </Sheet>
    </Page>
  );
}

const styles = StyleSheet.create({
  list: { padding: spacing.md, paddingBottom: 110, flexGrow: 1 },
  item: { borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border },
  tagWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, alignContent: 'flex-start' },
  tag: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 40, paddingHorizontal: 14, borderRadius: radius.pill, borderWidth: 1 },
  tagDot: { width: 10, height: 10, borderRadius: 5 },
  tagText: { fontSize: 14, fontWeight: '800' },
  label: { ...type.caption, color: colors.textMuted, marginBottom: spacing.sm },
  colors: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  swatch: { width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center' },
  swatchOn: { borderWidth: 3, borderColor: '#fff', transform: [{ scale: 1.08 }] },
});
