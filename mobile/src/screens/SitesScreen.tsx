import { useCallback, useEffect, useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import Page, { PageHeader } from '../components/ui/Page';
import { Badge, Button, Card, EmptyState, ListItem, LoadingView, Notice, Segmented, T } from '../components/ui/kit';
import { Field } from '../components/ui/forms';
import Sheet from '../components/ui/Sheet';
import {
  createBranch,
  createWarehouse,
  fetchBranches,
  fetchWarehouses,
  updateBranch,
  type Branch,
  type Warehouse,
} from '../api/sites';
import { getApiErrorMessage } from '../api/errors';
import { fetchSubscription, hasFeature, type Subscription } from '../api/subscription';
import { colors, radius, spacing } from '../theme/colors';
import { success as hapticSuccess } from '../utils/haptics';
import type { AppStackParamList } from '../navigation/types';

type Tab = 'main' | 'pos' | 'warehouses';
type EditTarget = { kind: 'pos'; branch?: Branch } | { kind: 'warehouse' } | { kind: 'main'; branch: Branch } | null;

export default function SitesScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<AppStackParamList>>();
  const [tab, setTab] = useState<Tab>('main');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [branches, setBranches] = useState<Branch[]>([]);
  const [warehouses, setWarehouses] = useState<Warehouse[]>([]);
  const [subscription, setSubscription] = useState<Subscription | null>(null);
  const [edit, setEdit] = useState<EditTarget>(null);
  const [form, setForm] = useState({ name: '', phone: '', address: '' });
  const [error, setError] = useState<string | null>(null);

  const canOnlineShop = hasFeature(subscription, 'online_shop');
  const main = useMemo(() => branches.find((b) => b.is_main) || null, [branches]);
  const posList = useMemo(() => branches.filter((b) => !b.is_main), [branches]);
  const storage = useMemo(() => warehouses.filter((w) => !w.is_pos_stock), [warehouses]);

  const load = useCallback(async () => {
    try {
      const [b, w, sub] = await Promise.all([fetchBranches(), fetchWarehouses(), fetchSubscription().catch(() => null)]);
      setBranches(b);
      setWarehouses(w);
      setSubscription(sub);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  const open = (target: EditTarget) => {
    setError(null);
    if (target && 'branch' in target && target.branch) {
      setForm({ name: target.branch.name, phone: target.branch.phone || '', address: target.branch.address || '' });
    } else {
      setForm({ name: '', phone: '', address: '' });
    }
    setEdit(target);
  };

  const save = async () => {
    if (!edit || !form.name.trim()) {
      setError('Le nom est obligatoire.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      if (edit.kind === 'warehouse') {
        if (!main) throw new Error('Aucun site principal.');
        await createWarehouse({ name: form.name.trim(), branch: main.id, is_default: false, is_active: true, is_pos_stock: false });
      } else if (edit.branch) {
        await updateBranch(edit.branch.id, { name: form.name.trim(), phone: form.phone, address: form.address });
      } else {
        await createBranch({ name: form.name.trim(), phone: form.phone, address: form.address, is_active: true });
      }
      hapticSuccess();
      setEdit(null);
      await load();
    } catch (err) {
      setError(getApiErrorMessage(err, edit.kind === 'warehouse'
        ? 'Impossible de créer l’entrepôt : limite de votre pack atteinte ?'
        : 'Enregistrement impossible (limite de votre pack ?).'));
    } finally {
      setSaving(false);
    }
  };

  const sheetTitle = !edit ? '' : edit.kind === 'warehouse'
    ? 'Nouvel entrepôt'
    : edit.kind === 'main' ? 'Site principal' : edit.branch ? 'Modifier le point de vente' : 'Nouveau point de vente';

  return (
    <Page
      scroll
      refreshing={refreshing}
      onRefresh={() => { setRefreshing(true); void load(); }}
      header={(
        <PageHeader
          title="Sites"
          subtitle="Siège, points de vente et entrepôts"
          actions={canOnlineShop ? [{ icon: 'storefront-outline', label: 'Boutique en ligne', onPress: () => navigation.navigate('OnlineShop') }] : []}
        >
          <Segmented
            value={tab}
            onChange={setTab}
            options={[
              { value: 'main', label: 'Siège' },
              { value: 'pos', label: `Ventes (${posList.length})` },
              { value: 'warehouses', label: `Entrepôts (${storage.length})` },
            ]}
          />
        </PageHeader>
      )}
    >
      {loading ? <LoadingView /> : null}

      {!loading && tab === 'main' ? (
        main ? (
          <Card>
            <View style={styles.rowTop}>
              <T variant="heading" style={{ flex: 1 }}>{main.name}</T>
              <Badge label="Principal" tone="primary" icon="star" />
            </View>
            <ListItem icon="map-marker-outline" title={main.address || 'Adresse non renseignée'} style={styles.flatItem} />
            <ListItem icon="phone-outline" title={main.phone || 'Téléphone non renseigné'} style={styles.flatItem} />
            <Notice tone="info" message="Le siège ne peut pas être supprimé. Les commandes de la boutique en ligne y sont préparées." />
            <Button label="Modifier" icon="pencil-outline" variant="outline" onPress={() => open({ kind: 'main', branch: main })} style={{ marginTop: spacing.md }} />
          </Card>
        ) : (
          <EmptyState icon="store-off-outline" title="Aucun site principal" message="Contactez le support si ce message persiste." />
        )
      ) : null}

      {!loading && tab === 'pos' ? (
        <>
          <Button label="Nouveau point de vente" icon="plus" onPress={() => open({ kind: 'pos' })} style={{ marginBottom: spacing.md }} />
          {posList.length ? (
            <View style={styles.list}>
              {posList.map((b, i) => (
                <View key={b.id}>
                  {i > 0 ? <View style={styles.sep} /> : null}
                  <ListItem
                    icon="storefront-outline"
                    title={b.name}
                    subtitle={[b.phone, b.address].filter(Boolean).join(' · ') || 'Aucune coordonnée'}
                    right={b.is_active ? undefined : <Badge label="Inactif" tone="neutral" />}
                    onPress={() => open({ kind: 'pos', branch: b })}
                  />
                </View>
              ))}
            </View>
          ) : (
            <EmptyState icon="storefront-outline" title="Aucun point de vente" message="Ajoutez vos magasins secondaires pour suivre leur stock et leurs ventes séparément." />
          )}
        </>
      ) : null}

      {!loading && tab === 'warehouses' ? (
        <>
          <Button label="Nouvel entrepôt" icon="plus" onPress={() => open({ kind: 'warehouse' })} style={{ marginBottom: spacing.md }} />
          {storage.length ? (
            <View style={styles.list}>
              {storage.map((w, i) => (
                <View key={w.id}>
                  {i > 0 ? <View style={styles.sep} /> : null}
                  <ListItem
                    icon="warehouse"
                    iconColor={colors.accent}
                    title={w.name}
                    subtitle={`Stockage · ${w.branch_name}`}
                    meta={w.locations_count ? `${w.locations_count} emplacement(s)` : undefined}
                    right={w.is_default ? <Badge label="Par défaut" tone="primary" /> : undefined}
                  />
                </View>
              ))}
            </View>
          ) : (
            <EmptyState icon="warehouse" title="Aucun entrepôt de stockage" message="Séparez votre réserve de votre stock de vente." />
          )}
        </>
      ) : null}

      <Sheet
        visible={edit != null}
        title={sheetTitle}
        onClose={() => setEdit(null)}
        footer={(
          <>
            <Button label="Annuler" variant="outline" onPress={() => setEdit(null)} />
            <Button label="Enregistrer" icon="check" onPress={() => void save()} loading={saving} style={{ flex: 1 }} />
          </>
        )}
      >
        {error ? <View style={{ marginBottom: spacing.md }}><Notice tone="error" message={error} /></View> : null}
        <Field label="Nom" required value={form.name} onChangeText={(v) => setForm({ ...form, name: v })} autoFocus />
        {edit?.kind !== 'warehouse' ? (
          <>
            <Field label="Téléphone" keyboardType="phone-pad" value={form.phone} onChangeText={(v) => setForm({ ...form, phone: v })} />
            <Field label="Adresse" value={form.address} onChangeText={(v) => setForm({ ...form, address: v })} placeholder="Quartier, rue, repère…" />
          </>
        ) : null}
      </Sheet>
    </Page>
  );
}

const styles = StyleSheet.create({
  rowTop: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginBottom: spacing.sm },
  flatItem: { paddingHorizontal: 0, minHeight: 52, paddingVertical: 4 },
  list: { borderRadius: radius.lg, overflow: 'hidden', borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  sep: { height: StyleSheet.hairlineWidth, backgroundColor: colors.border, marginLeft: 72 },
});
