import { useCallback, useEffect, useState } from 'react';
import { FlatList, Linking, RefreshControl, StyleSheet, View } from 'react-native';
import Page, { PageHeader } from '../components/ui/Page';
import { Button, EmptyState, Fab, ListItem, LoadingView, Notice, SearchField } from '../components/ui/kit';
import { Field } from '../components/ui/forms';
import Sheet from '../components/ui/Sheet';
import { createSupplier, fetchSuppliers, updateSupplier, type Supplier } from '../api/suppliers';
import { getApiErrorMessage } from '../api/errors';
import { colors, radius, spacing } from '../theme/colors';
import { formatMoney } from '../utils/format';
import { success as hapticSuccess } from '../utils/haptics';
import { assertWritable } from '../subscription/lock';

const empty = { name: '', phone: '', email: '', address: '' };

export default function SuppliersScreen() {
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [editing, setEditing] = useState<Supplier | 'new' | null>(null);
  const [form, setForm] = useState(empty);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (q?: string) => {
    try {
      setSuppliers(await fetchSuppliers(q));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    const t = setTimeout(() => { void load(search.trim() || undefined); }, search ? 280 : 0);
    return () => clearTimeout(t);
  }, [search, load]);

  const open = (s: Supplier | 'new') => {
    if (!assertWritable()) return;
    setError(null);
    setForm(s === 'new' ? empty : { name: s.name, phone: s.phone || '', email: s.email || '', address: s.address || '' });
    setEditing(s);
  };

  const save = async () => {
    if (!form.name.trim()) return setError('Le nom est obligatoire.');
    setSaving(true);
    setError(null);
    try {
      if (editing === 'new') await createSupplier({ ...form, name: form.name.trim() });
      else if (editing) await updateSupplier(editing.id, { ...form, name: form.name.trim() });
      hapticSuccess();
      setEditing(null);
      await load(search.trim() || undefined);
    } catch (err) {
      setError(getApiErrorMessage(err, 'Enregistrement impossible.'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Page
      scroll={false}
      header={(
        <PageHeader title="Fournisseurs" subtitle={`${suppliers.length} fournisseur${suppliers.length > 1 ? 's' : ''}`}>
          <SearchField value={search} onChangeText={setSearch} placeholder="Nom ou téléphone" />
        </PageHeader>
      )}
    >
      {loading ? <LoadingView /> : (
        <FlatList
          data={suppliers}
          keyExtractor={(i) => String(i.id)}
          contentContainerStyle={styles.list}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); void load(search.trim() || undefined); }} tintColor={colors.primary} />}
          ItemSeparatorComponent={() => <View style={styles.sep} />}
          ListEmptyComponent={(
            <EmptyState icon="truck-outline" title={search ? 'Aucun résultat' : 'Aucun fournisseur'} message={search ? undefined : 'Ajoutez vos fournisseurs pour suivre vos achats et vos dettes.'} action={search ? undefined : 'Ajouter un fournisseur'} onAction={search ? undefined : () => open('new')} />
          )}
          renderItem={({ item }) => (
            <ListItem
              avatar={item.name}
              title={item.name}
              subtitle={[item.phone, item.email].filter(Boolean).join(' · ') || 'Aucun contact'}
              meta={`${item.orders_count} commande${item.orders_count > 1 ? 's' : ''}${Number(item.balance) ? ` · solde ${formatMoney(item.balance)}` : ''}`}
              onPress={() => open(item)}
              style={styles.item}
            />
          )}
        />
      )}
      <Fab label="Fournisseur" onPress={() => open('new')} />

      <Sheet
        visible={editing != null}
        title={editing === 'new' ? 'Nouveau fournisseur' : 'Modifier le fournisseur'}
        onClose={() => setEditing(null)}
        footer={(
          <>
            {editing && editing !== 'new' && editing.phone ? (
              <Button label="Appeler" variant="outline" icon="phone" onPress={() => void Linking.openURL(`tel:${editing.phone}`)} />
            ) : null}
            <Button label="Enregistrer" icon="check" onPress={() => void save()} loading={saving} style={{ flex: 1 }} />
          </>
        )}
      >
        {error ? <View style={{ marginBottom: spacing.md }}><Notice tone="error" message={error} /></View> : null}
        <Field label="Nom" required value={form.name} onChangeText={(v) => setForm({ ...form, name: v })} autoCapitalize="words" />
        <Field label="Téléphone" keyboardType="phone-pad" value={form.phone} onChangeText={(v) => setForm({ ...form, phone: v })} />
        <Field label="E-mail" keyboardType="email-address" autoCapitalize="none" value={form.email} onChangeText={(v) => setForm({ ...form, email: v })} />
        <Field label="Adresse" value={form.address} onChangeText={(v) => setForm({ ...form, address: v })} />
      </Sheet>
    </Page>
  );
}

const styles = StyleSheet.create({
  list: { padding: spacing.md, paddingBottom: 110, flexGrow: 1 },
  sep: { height: spacing.sm },
  item: { borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border },
});
