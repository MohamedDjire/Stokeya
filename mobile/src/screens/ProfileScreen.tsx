import { useEffect, useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import Page, { PageHeader } from '../components/ui/Page';
import { Avatar, Badge, Button, Card, Chip, LoadingView, Notice, SectionHeader } from '../components/ui/kit';
import { Field, FormSection, Row } from '../components/ui/forms';
import { useAppDispatch, useAppSelector } from '../store/hooks';
import { logout, setUser } from '../store/authSlice';
import { updateProfile } from '../api/auth';
import { fetchCompany, updateCompany, type Company } from '../api/company';
import { getApiErrorMessage } from '../api/errors';
import { PERMISSION_LABELS } from '../utils/permissions';
import { confirmAsync } from '../utils/alert';
import { success as hapticSuccess } from '../utils/haptics';
import { colors, spacing, type } from '../theme/colors';
import type { AppStackParamList } from '../navigation/types';

export default function ProfileScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<AppStackParamList>>();
  const dispatch = useAppDispatch();
  const { user } = useAppSelector((s) => s.auth);
  const isAdmin = Boolean(user?.is_company_admin);

  const initialProfile = useMemo(() => ({
    first_name: user?.first_name || '',
    last_name: user?.last_name || '',
    phone: user?.phone || '',
  }), [user]);
  const [profile, setProfile] = useState(initialProfile);
  const [company, setCompany] = useState<Company | null>(null);
  const [companyForm, setCompanyForm] = useState({ name: '', phone: '', address: '', currency: 'XOF', tax_rate: '0' });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState<null | 'profile' | 'company'>(null);
  const [message, setMessage] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);

  useEffect(() => {
    fetchCompany()
      .then((c) => {
        setCompany(c);
        setCompanyForm({ name: c.name, phone: c.phone || '', address: c.address || '', currency: c.currency || 'XOF', tax_rate: String(c.tax_rate ?? '0') });
      })
      .catch(() => undefined)
      .finally(() => setLoading(false));
  }, []);

  const profileDirty = JSON.stringify(profile) !== JSON.stringify(initialProfile);

  const saveProfile = async () => {
    setSaving('profile');
    setMessage(null);
    try {
      dispatch(setUser(await updateProfile(profile)));
      hapticSuccess();
      setMessage({ tone: 'success', text: 'Profil mis à jour.' });
    } catch (err) {
      setMessage({ tone: 'error', text: getApiErrorMessage(err, 'Mise à jour du profil impossible.') });
    } finally {
      setSaving(null);
    }
  };

  const saveCompany = async () => {
    setSaving('company');
    setMessage(null);
    try {
      setCompany(await updateCompany({
        name: companyForm.name.trim(),
        phone: companyForm.phone.trim(),
        address: companyForm.address.trim(),
        currency: companyForm.currency.trim() || 'XOF',
        tax_rate: companyForm.tax_rate || '0',
      }));
      hapticSuccess();
      setMessage({ tone: 'success', text: 'Informations de l’entreprise enregistrées.' });
    } catch (err) {
      setMessage({ tone: 'error', text: getApiErrorMessage(err, 'Mise à jour impossible.') });
    } finally {
      setSaving(null);
    }
  };

  const signOut = async () => {
    if (await confirmAsync('Se déconnecter ?', 'Vous devrez saisir à nouveau vos identifiants.', 'Se déconnecter', true)) {
      dispatch(logout());
    }
  };

  const permissions = user?.permissions || [];

  return (
    <Page keyboard header={<PageHeader title="Mon compte" subtitle={user?.email} />}>
      <Card style={styles.identity}>
        <Avatar name={user?.full_name || user?.email || '?'} size={64} />
        <View style={{ flex: 1 }}>
          <Text style={styles.name}>{user?.full_name || 'Utilisateur'}</Text>
          <Text style={styles.muted}>{company?.name || user?.email}</Text>
          <Badge label={isAdmin ? 'Administrateur' : 'Collaborateur'} tone={isAdmin ? 'primary' : 'neutral'} icon={isAdmin ? 'shield-crown' : 'account'} style={{ marginTop: 6 }} />
        </View>
      </Card>

      {message ? <View style={{ marginTop: spacing.md }}><Notice tone={message.tone} message={message.text} /></View> : null}

      <SectionHeader title="Mes informations" />
      <FormSection icon="account-edit-outline" title="Profil" summary={[profile.first_name, profile.last_name].filter(Boolean).join(' ') || 'Nom et téléphone'} defaultOpen>
        <Row>
          <Field label="Prénom" value={profile.first_name} onChangeText={(v) => setProfile({ ...profile, first_name: v })} containerStyle={{ flex: 1 }} autoComplete="given-name" />
          <Field label="Nom" value={profile.last_name} onChangeText={(v) => setProfile({ ...profile, last_name: v })} containerStyle={{ flex: 1 }} autoComplete="family-name" />
        </Row>
        <Field label="Téléphone" keyboardType="phone-pad" value={profile.phone} onChangeText={(v) => setProfile({ ...profile, phone: v })} autoComplete="tel" />
        <Button label="Enregistrer" icon="check" onPress={() => void saveProfile()} loading={saving === 'profile'} disabled={!profileDirty} />
      </FormSection>

      {loading ? <LoadingView /> : company ? (
        <FormSection icon="domain" title="Entreprise" summary={company.name}>
          {!isAdmin ? <View style={{ marginBottom: spacing.md }}><Notice tone="info" message="Seul l’administrateur peut modifier ces informations." /></View> : null}
          <Field label="Nom de l’entreprise" value={companyForm.name} editable={isAdmin} onChangeText={(v) => setCompanyForm({ ...companyForm, name: v })} />
          <Field label="Téléphone" keyboardType="phone-pad" value={companyForm.phone} editable={isAdmin} onChangeText={(v) => setCompanyForm({ ...companyForm, phone: v })} />
          <Field label="Adresse" value={companyForm.address} editable={isAdmin} onChangeText={(v) => setCompanyForm({ ...companyForm, address: v })} />
          <Row>
            <Field label="Devise" value={companyForm.currency} editable={isAdmin} onChangeText={(v) => setCompanyForm({ ...companyForm, currency: v.toUpperCase() })} containerStyle={{ flex: 1 }} />
            <Field label="TVA" keyboardType="decimal-pad" suffix="%" value={companyForm.tax_rate} editable={isAdmin} onChangeText={(v) => setCompanyForm({ ...companyForm, tax_rate: v })} containerStyle={{ flex: 1 }} />
          </Row>
          {isAdmin ? <Button label="Enregistrer" icon="check" onPress={() => void saveCompany()} loading={saving === 'company'} /> : null}
        </FormSection>
      ) : null}

      <FormSection icon="shield-key-outline" title="Accès" summary={permissions.includes('ALL') ? 'Accès complet' : `${permissions.length} autorisation(s)`}>
        {permissions.includes('ALL') ? (
          <Text style={styles.body}>Vous avez accès à tous les modules.</Text>
        ) : permissions.length ? (
          <View style={styles.perms}>
            {permissions.map((code) => <Chip key={code} label={PERMISSION_LABELS[code] || code} onPress={() => undefined} />)}
          </View>
        ) : (
          <Text style={styles.muted}>Aucune autorisation spécifique. Demandez à votre administrateur.</Text>
        )}
      </FormSection>

      <SectionHeader title="Raccourcis" />
      <View style={styles.links}>
        {isAdmin ? <Button label="Utilisateurs" icon="account-group-outline" variant="outline" onPress={() => navigation.navigate('Users')} style={{ flex: 1 }} /> : null}
        <Button label="Mon pack" icon="crown-outline" variant="outline" onPress={() => navigation.navigate('Subscription')} style={{ flex: 1 }} />
      </View>
      <Button label="Aide & assistant" icon="robot-happy-outline" variant="secondary" onPress={() => navigation.navigate('Assistant')} style={{ marginTop: spacing.sm }} />
      <Notice tone="info" message="Un seul compte pour l’application mobile, Windows et le site web." />
      <Button label="Se déconnecter" icon="logout" variant="danger" onPress={() => void signOut()} style={{ marginTop: spacing.lg }} />
    </Page>
  );
}

const styles = StyleSheet.create({
  identity: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  name: { ...type.title, color: colors.text },
  muted: { ...type.small, color: colors.textMuted },
  body: { ...type.body, color: colors.text },
  perms: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  links: { flexDirection: 'row', gap: spacing.sm, marginBottom: spacing.sm },
});
