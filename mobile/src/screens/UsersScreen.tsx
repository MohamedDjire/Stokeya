import { useCallback, useEffect, useState } from 'react';
import { FlatList, RefreshControl, StyleSheet, Switch, View } from 'react-native';
import { TextInput } from 'react-native-paper';
import Page, { PageHeader } from '../components/ui/Page';
import { Badge, Button, EmptyState, Fab, ListItem, LoadingView, Notice } from '../components/ui/kit';
import { Field, Row } from '../components/ui/forms';
import PickerField from '../components/ui/PickerField';
import Sheet from '../components/ui/Sheet';
import { createUser, fetchRoles, fetchUsers, updateUser, type CompanyUser, type Role } from '../api/users';
import { getApiErrorMessage } from '../api/errors';
import { colors, radius, spacing } from '../theme/colors';
import { success as hapticSuccess, tap } from '../utils/haptics';
import { assertWritable } from '../subscription/lock';

const empty = { email: '', password: '', first_name: '', last_name: '', phone: '', role_code: '' };

export default function UsersScreen() {
  const [users, setUsers] = useState<CompanyUser[]>([]);
  const [roles, setRoles] = useState<Role[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState(empty);
  const [showPw, setShowPw] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);

  const load = useCallback(async () => {
    try {
      const [u, r] = await Promise.all([fetchUsers(), fetchRoles()]);
      setUsers(u);
      setRoles(r.filter((role) => role.code !== 'company_admin'));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  const create = async () => {
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) return setError('Adresse e-mail invalide.');
    if (form.password.length < 8) return setError('Mot de passe : 8 caractères minimum.');
    if (!form.role_code) return setError('Choisissez un rôle.');
    setSaving(true);
    setError(null);
    try {
      await createUser({ ...form, email: form.email.trim().toLowerCase() });
      hapticSuccess();
      setOpen(false);
      setForm(empty);
      setNotice({ tone: 'success', text: 'Utilisateur créé. Communiquez-lui son e-mail et son mot de passe.' });
      await load();
    } catch (err) {
      setError(getApiErrorMessage(err, 'Création impossible (limite de votre pack ?).'));
    } finally {
      setSaving(false);
    }
  };

  const toggle = async (u: CompanyUser) => {
    tap();
    try {
      const updated = await updateUser(u.id, { is_active: !u.is_active });
      setUsers((prev) => prev.map((x) => (x.id === updated.id ? updated : x)));
    } catch (err) {
      setNotice({ tone: 'error', text: getApiErrorMessage(err, 'Action impossible.') });
    }
  };

  return (
    <Page scroll={false} header={<PageHeader title="Utilisateurs" subtitle={`${users.length} compte(s) · équipe et droits`} />}>
      {notice ? <View style={{ padding: spacing.md, paddingBottom: 0 }}><Notice tone={notice.tone} message={notice.text} action="OK" onAction={() => setNotice(null)} /></View> : null}
      {loading ? <LoadingView /> : (
        <FlatList
          data={users}
          keyExtractor={(i) => String(i.id)}
          contentContainerStyle={styles.list}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); void load(); }} tintColor={colors.primary} />}
          ItemSeparatorComponent={() => <View style={{ height: spacing.sm }} />}
          ListEmptyComponent={<EmptyState icon="account-group-outline" title="Aucun utilisateur" />}
          renderItem={({ item }) => (
            <ListItem
              avatar={item.full_name || item.email}
              title={item.full_name || item.email}
              subtitle={item.email}
              meta={item.is_company_admin ? 'Administrateur' : item.roles.map((r) => r.name).join(', ') || 'Sans rôle'}
              style={[styles.item, !item.is_active && { opacity: 0.6 }]}
              right={item.is_company_admin ? <Badge label="Admin" tone="primary" icon="shield-crown" /> : (
                <Switch
                  value={item.is_active}
                  onValueChange={() => void toggle(item)}
                  trackColor={{ true: colors.primary, false: colors.borderStrong }}
                  thumbColor="#fff"
                  accessibilityLabel={`${item.is_active ? 'Désactiver' : 'Activer'} ${item.full_name || item.email}`}
                />
              )}
            />
          )}
        />
      )}
      <Fab label="Utilisateur" icon="account-plus" onPress={() => { if (assertWritable()) { setError(null); setOpen(true); } }} />

      <Sheet
        visible={open}
        title="Nouvel utilisateur"
        subtitle="Il pourra se connecter sur mobile, Windows et web"
        onClose={() => setOpen(false)}
        footer={<Button label="Créer le compte" icon="check" onPress={() => void create()} loading={saving} style={{ flex: 1 }} />}
      >
        {error ? <View style={{ marginBottom: spacing.md }}><Notice tone="error" message={error} /></View> : null}
        <Row>
          <Field label="Prénom" value={form.first_name} onChangeText={(v) => setForm({ ...form, first_name: v })} containerStyle={{ flex: 1 }} />
          <Field label="Nom" value={form.last_name} onChangeText={(v) => setForm({ ...form, last_name: v })} containerStyle={{ flex: 1 }} />
        </Row>
        <Field label="E-mail" required keyboardType="email-address" autoCapitalize="none" value={form.email} onChangeText={(v) => setForm({ ...form, email: v })} />
        <Field label="Téléphone" keyboardType="phone-pad" value={form.phone} onChangeText={(v) => setForm({ ...form, phone: v })} />
        <Field
          label="Mot de passe provisoire"
          required
          value={form.password}
          onChangeText={(v) => setForm({ ...form, password: v })}
          secureTextEntry={!showPw}
          helper="8 caractères minimum"
          right={<TextInput.Icon icon={showPw ? 'eye-off-outline' : 'eye-outline'} onPress={() => setShowPw((s) => !s)} accessibilityLabel={showPw ? 'Masquer' : 'Afficher'} />}
        />
        <PickerField
          label="Rôle"
          icon="badge-account-outline"
          value={form.role_code || null}
          onChange={(v) => setForm({ ...form, role_code: String(v || '') })}
          options={roles.map((r) => ({ value: r.code, label: r.name, subtitle: r.description }))}
        />
      </Sheet>
    </Page>
  );
}

const styles = StyleSheet.create({
  list: { padding: spacing.md, paddingBottom: 110, flexGrow: 1 },
  item: { borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border },
});
