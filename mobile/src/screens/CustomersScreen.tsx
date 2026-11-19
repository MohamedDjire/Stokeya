import { useCallback, useEffect, useState } from 'react';
import { FlatList, Linking, Modal, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Page, { PageHeader } from '../components/ui/Page';
import { Avatar, Badge, Button, Card, EmptyState, Fab, KeyValue, ListItem, LoadingView, Notice, SearchField, SectionHeader, StatTile } from '../components/ui/kit';
import { Field, Row } from '../components/ui/forms';
import Sheet from '../components/ui/Sheet';
import {
  addCustomerNote,
  backfillCustomerStats,
  createCustomer,
  CUSTOMER_STATUS_LABELS,
  fetchCrmDashboard,
  fetchCustomerProfile,
  fetchCustomersEnriched,
  LOYALTY_LEVEL_LABELS,
  type CrmDashboard,
  type Customer,
  type CustomerProfile,
} from '../api/customers';
import { getApiErrorMessage } from '../api/errors';
import { colors, radius, spacing, type } from '../theme/colors';
import { formatDate, formatMoney, formatMoneyCompact, formatNumber } from '../utils/format';
import { success as hapticSuccess } from '../utils/haptics';
import { assertWritable } from '../subscription/lock';

const STATUS_TONE: Record<string, 'success' | 'neutral' | 'info' | 'warning'> = {
  actif: 'success', inactif: 'neutral', nouveau: 'info', a_risque: 'warning',
};

function whatsappLink(phone: string) {
  const digits = phone.replace(/\D/g, '');
  return `https://wa.me/${digits}`;
}

export default function CustomersScreen() {
  const insets = useSafeAreaInsets();
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [dashboard, setDashboard] = useState<CrmDashboard | null>(null);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [creating, setCreating] = useState(false);
  const [form, setForm] = useState({ name: '', phone: '', email: '', city: '' });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [profile, setProfile] = useState<CustomerProfile | null>(null);
  const [profileLoading, setProfileLoading] = useState(false);
  const [note, setNote] = useState('');

  const load = useCallback(async (q?: string) => {
    try {
      const [dash, list] = await Promise.all([fetchCrmDashboard().catch(() => null), fetchCustomersEnriched({ search: q || undefined })]);
      setDashboard(dash);
      setCustomers(list);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    const t = setTimeout(() => { void load(search.trim() || undefined); }, search ? 300 : 0);
    return () => clearTimeout(t);
  }, [search, load]);

  const create = async () => {
    if (!form.name.trim()) return setError('Le nom est obligatoire.');
    setSaving(true);
    setError(null);
    try {
      await createCustomer({ ...form, name: form.name.trim() });
      hapticSuccess();
      setCreating(false);
      setForm({ name: '', phone: '', email: '', city: '' });
      await load(search.trim() || undefined);
    } catch (err) {
      setError(getApiErrorMessage(err, 'Impossible de créer le client.'));
    } finally {
      setSaving(false);
    }
  };

  const openProfile = async (id: number) => {
    setProfileLoading(true);
    setProfile({ id } as CustomerProfile);
    try {
      setProfile(await fetchCustomerProfile(id));
      setNote('');
    } catch {
      setProfile(null);
    } finally {
      setProfileLoading(false);
    }
  };

  const submitNote = async () => {
    if (!profile || !note.trim()) return;
    await addCustomerNote(profile.id, note.trim());
    setProfile(await fetchCustomerProfile(profile.id));
    setNote('');
    hapticSuccess();
  };

  return (
    <Page
      scroll={false}
      header={(
        <PageHeader
          title="Clients"
          subtitle={`${formatNumber(dashboard?.total_customers ?? customers.length)} client(s)`}
          actions={[{ icon: 'calculator-variant-outline', label: 'Recalculer les statistiques', onPress: () => { void backfillCustomerStats().then(() => load(search.trim() || undefined)); } }]}
        >
          <SearchField value={search} onChangeText={setSearch} placeholder="Nom, téléphone, e-mail" />
        </PageHeader>
      )}
    >
      {loading ? <LoadingView /> : (
        <FlatList
          data={customers}
          keyExtractor={(i) => String(i.id)}
          contentContainerStyle={styles.list}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); void load(search.trim() || undefined); }} tintColor={colors.primary} />}
          ItemSeparatorComponent={() => <View style={{ height: spacing.sm }} />}
          ListHeaderComponent={dashboard && !search ? (
            <View style={styles.kpis}>
              <StatTile label="Chiffre d’affaires" value={formatMoneyCompact(dashboard.revenue)} icon="cash-multiple" style={styles.kpi} />
              <StatTile label="Nouveaux ce mois" value={formatNumber(dashboard.new_this_month)} icon="account-plus-outline" color={colors.info} style={styles.kpi} />
              <StatTile label="Clients VIP" value={formatNumber(dashboard.vip_count)} icon="star-outline" color={colors.accent} style={styles.kpi} />
              <StatTile label="Fidélisation" value={`${dashboard.retention_rate}%`} icon="heart-outline" color={colors.coral} style={styles.kpi} />
            </View>
          ) : undefined}
          ListEmptyComponent={<EmptyState icon="account-group-outline" title={search ? 'Aucun résultat' : 'Aucun client'} message={search ? undefined : 'Enregistrez vos clients pour suivre leurs achats, crédits et fidélité.'} action={search ? undefined : 'Ajouter un client'} onAction={search ? undefined : () => setCreating(true)} />}
          renderItem={({ item }) => (
            <ListItem
              avatar={item.name}
              title={item.name}
              subtitle={`${item.phone || 'Sans téléphone'} · ${formatNumber(item.orders_count ?? item.sales_count ?? 0)} achat(s)`}
              meta={item.total_spent ? `Total dépensé : ${formatMoney(item.total_spent)}` : undefined}
              right={item.status ? <Badge label={CUSTOMER_STATUS_LABELS[item.status] || item.status} tone={STATUS_TONE[item.status] || 'neutral'} /> : undefined}
              onPress={() => void openProfile(item.id)}
              style={styles.item}
            />
          )}
        />
      )}
      <Fab label="Client" icon="account-plus" onPress={() => { if (assertWritable()) { setError(null); setCreating(true); } }} />

      <Sheet
        visible={creating}
        title="Nouveau client"
        onClose={() => setCreating(false)}
        footer={<Button label="Enregistrer" icon="check" onPress={() => void create()} loading={saving} style={{ flex: 1 }} />}
      >
        {error ? <View style={{ marginBottom: spacing.md }}><Notice tone="error" message={error} /></View> : null}
        <Field label="Nom complet" required value={form.name} onChangeText={(v) => setForm({ ...form, name: v })} autoCapitalize="words" autoFocus />
        <Field label="Téléphone" keyboardType="phone-pad" value={form.phone} onChangeText={(v) => setForm({ ...form, phone: v })} />
        <Row>
          <Field label="E-mail" keyboardType="email-address" autoCapitalize="none" value={form.email} onChangeText={(v) => setForm({ ...form, email: v })} containerStyle={{ flex: 1 }} />
          <Field label="Ville" value={form.city} onChangeText={(v) => setForm({ ...form, city: v })} containerStyle={{ flex: 1 }} />
        </Row>
      </Sheet>

      <Modal visible={!!profile} animationType="slide" onRequestClose={() => setProfile(null)} presentationStyle="fullScreen">
        <View style={styles.modal}>
          <PageHeader title={profile?.name || 'Fiche client'} subtitle={profile?.phone || undefined} back onBack={() => setProfile(null)} />
          {profileLoading || !profile?.name ? <LoadingView /> : (
            <ScrollView contentContainerStyle={[styles.modalBody, { paddingBottom: spacing.xl + insets.bottom }]}>
              <Card style={styles.profileHead}>
                <Avatar name={profile.name} size={60} />
                <View style={{ flex: 1 }}>
                  <Text style={styles.profileName}>{profile.name}</Text>
                  <Text style={styles.profileMeta}>{[profile.city, profile.email].filter(Boolean).join(' · ') || 'Aucune information'}</Text>
                  <View style={styles.badges}>
                    {profile.status ? <Badge label={CUSTOMER_STATUS_LABELS[profile.status] || profile.status} tone={STATUS_TONE[profile.status] || 'neutral'} /> : null}
                    {profile.loyalty_level ? <Badge label={LOYALTY_LEVEL_LABELS[profile.loyalty_level] || profile.loyalty_level} tone="warning" icon="star" /> : null}
                  </View>
                </View>
              </Card>
              {profile.phone ? (
                <View style={styles.contact}>
                  <Button label="Appeler" icon="phone" variant="outline" onPress={() => void Linking.openURL(`tel:${profile.phone}`)} style={{ flex: 1 }} />
                  <Button label="WhatsApp" icon="whatsapp" variant="secondary" onPress={() => void Linking.openURL(whatsappLink(profile.phone))} style={{ flex: 1 }} />
                </View>
              ) : null}

              <View style={styles.kpis}>
                <StatTile label="Valeur client" value={formatMoneyCompact(profile.ltv)} icon="cash" style={styles.kpi} />
                <StatTile label="Achats" value={formatNumber(profile.orders_count ?? 0)} icon="receipt-text-outline" color={colors.info} style={styles.kpi} />
                <StatTile label="Points fidélité" value={formatNumber(profile.loyalty_points)} icon="star-circle-outline" color={colors.accent} style={styles.kpi} />
                <StatTile label="Score" value={`${profile.score ?? 0}/100`} icon="speedometer" color={colors.secondary} hint={profile.score_label} style={styles.kpi} />
              </View>

              {(profile.recommendations || []).length ? (
                <>
                  <SectionHeader title="Conseils" />
                  {(profile.recommendations || []).map((r) => (
                    <View key={r} style={{ marginBottom: spacing.sm }}><Notice tone="info" icon="lightbulb-on-outline" message={r} /></View>
                  ))}
                </>
              ) : null}

              {(profile.preferred_products || []).length ? (
                <>
                  <SectionHeader title="Produits préférés" />
                  <Card padded={false}>
                    {(profile.preferred_products || []).slice(0, 5).map((p) => (
                      <ListItem key={p.product_id} icon="heart-outline" iconColor={colors.coral} title={p.name} subtitle={`Acheté ${p.times} fois`} />
                    ))}
                  </Card>
                </>
              ) : null}

              <SectionHeader title="Historique d’achats" />
              <Card padded={false}>
                {(profile.order_history || []).length ? (profile.order_history || []).slice(0, 10).map((o) => (
                  <ListItem key={`${o.source}-${o.id}`} icon={o.source === 'shop' ? 'web' : 'receipt-text-outline'} title={o.reference} subtitle={formatDate(o.created_at)} right={<Text style={styles.orderTotal}>{formatMoney(o.total)}</Text>} />
                )) : <EmptyState compact icon="receipt-text-outline" title="Aucun achat" />}
              </Card>

              <SectionHeader title="Notes privées" />
              <Card>
                {(profile.notes || []).map((n) => (
                  <View key={n.id} style={styles.note}>
                    <MaterialCommunityIcons name="note-text-outline" size={16} color={colors.textMuted} />
                    <View style={{ flex: 1 }}>
                      <Text style={styles.noteText}>{n.content}</Text>
                      <Text style={styles.noteDate}>{formatDate(n.created_at, true)}</Text>
                    </View>
                  </View>
                ))}
                <Field label="Nouvelle note" value={note} onChangeText={setNote} multiline />
                <Button label="Ajouter la note" icon="plus" variant="secondary" onPress={() => void submitNote()} disabled={!note.trim()} />
              </Card>
              {profile.birth_date ? <KeyValue label="Anniversaire" value={formatDate(profile.birth_date)} /> : null}
            </ScrollView>
          )}
        </View>
      </Modal>
    </Page>
  );
}

const styles = StyleSheet.create({
  list: { padding: spacing.md, paddingBottom: 110, flexGrow: 1 },
  kpis: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginBottom: spacing.md },
  kpi: { flexBasis: '46%', flexGrow: 1, minWidth: 140 },
  item: { borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border },
  modal: { flex: 1, backgroundColor: colors.background },
  modalBody: { padding: spacing.md, width: '100%', maxWidth: 920, alignSelf: 'center' },
  profileHead: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, marginBottom: spacing.md },
  profileName: { ...type.title, color: colors.text },
  profileMeta: { ...type.small, color: colors.textMuted, marginTop: 2 },
  badges: { flexDirection: 'row', gap: 6, marginTop: spacing.sm, flexWrap: 'wrap' },
  contact: { flexDirection: 'row', gap: spacing.sm, marginBottom: spacing.md },
  orderTotal: { fontSize: 14, fontWeight: '800', color: colors.text },
  note: { flexDirection: 'row', gap: spacing.sm, marginBottom: spacing.md },
  noteText: { ...type.body, color: colors.text },
  noteDate: { ...type.caption, color: colors.textSubtle, fontWeight: '500', marginTop: 2 },
});
