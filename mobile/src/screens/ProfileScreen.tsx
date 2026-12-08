import { useEffect, useMemo, useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import Page, { PageHeader } from '../components/ui/Page';
import { Badge, Button, Card, Chip, LoadingView, Notice, SectionHeader } from '../components/ui/kit';
import { Field, FormSection, Row } from '../components/ui/forms';
import { useAppDispatch, useAppSelector } from '../store/hooks';
import { logout, setUser } from '../store/authSlice';
import { fetchMe, updateProfile } from '../api/auth';
import { cacheUser } from '../api/client';
import { fetchCompany, updateCompany, uploadCompanyLogo, type Company } from '../api/company';
import CompanyAvatar from '../components/brand/CompanyAvatar';
import PickerField from '../components/ui/PickerField';
import { COUNTRIES, OPERATORS, knownCountry } from '../payments/operators';
import { AssistantGlyph } from '../components/brand/AssistantMark';
import { pickPhotos } from '../utils/pickImage';
import { tap } from '../utils/haptics';
import { registerForOrderPush, sendTestNotification, type PushStatus } from '../orders/push';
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
  const [companyForm, setCompanyForm] = useState({ name: '', phone: '', address: '', country: 'SN', currency: 'XOF', tax_rate: '0' });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState<null | 'profile' | 'company' | 'logo'>(null);
  const [message, setMessage] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);

  useEffect(() => {
    fetchCompany()
      .then((c) => {
        setCompany(c);
        setCompanyForm({ name: c.name, phone: c.phone || '', address: c.address || '', country: knownCountry(c.country) || 'SN', currency: c.currency || 'XOF', tax_rate: String(c.tax_rate ?? '0') });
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
        country: companyForm.country,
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

  /** Change le logo de l'entreprise : il apparaît ensuite sur l'icône de profil et la boutique. */
  const changeLogo = async () => {
    if (!isAdmin || saving) return;
    tap();
    const [photo] = await pickPhotos({ square: true });
    if (!photo) return;
    setSaving('logo');
    setMessage(null);
    try {
      const updated = await uploadCompanyLogo({
        uri: photo.uri,
        name: photo.name || 'logo.jpg',
        type: photo.mimeType || 'image/jpeg',
        webFile: photo.file,
      });
      setCompany(updated);
      const me = await fetchMe().catch(() => null);
      if (me) {
        dispatch(setUser(me));
        void cacheUser(me);
      }
      hapticSuccess();
      setMessage({ tone: 'success', text: 'Logo de l’entreprise mis à jour.' });
    } catch (err) {
      setMessage({ tone: 'error', text: getApiErrorMessage(err, 'Envoi du logo impossible.') });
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

  const [push, setPush] = useState<PushStatus | null>(null);
  const testNotifications = async () => {
    tap();
    const status = await registerForOrderPush();
    setPush(status);
    const sent = await sendTestNotification().catch(() => false);
    if (!sent) setPush({ ok: false, message: 'Autorisez les notifications de Stokeya dans les réglages du téléphone.' });
  };

  return (
    <Page keyboard header={<PageHeader title="Mon compte" subtitle={user?.email} />}>
      <Card style={styles.identity}>
        <Pressable
          onPress={() => void changeLogo()}
          disabled={!isAdmin}
          accessibilityRole="button"
          accessibilityLabel={isAdmin ? 'Changer le logo de l’entreprise' : 'Logo de l’entreprise'}
          style={({ pressed }) => [pressed && { opacity: 0.8, transform: [{ scale: 0.97 }] }]}
        >
          <CompanyAvatar size={72} />
          {isAdmin ? (
            <View style={styles.logoEdit}>
              <MaterialCommunityIcons name={saving === 'logo' ? 'progress-upload' : 'camera'} size={14} color="#fff" />
            </View>
          ) : null}
        </Pressable>
        <View style={{ flex: 1 }}>
          <Text style={styles.name}>{user?.full_name || 'Utilisateur'}</Text>
          <Text style={styles.muted}>{company?.name || user?.email}</Text>
          {isAdmin ? <Text style={styles.hint}>Touchez le logo pour le changer</Text> : null}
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
          <PickerField
            label="Pays (opérateurs Mobile Money proposés)"
            value={companyForm.country}
            disabled={!isAdmin}
            searchable
            onChange={(v) => { if (v) setCompanyForm({ ...companyForm, country: String(v) }); }}
            options={COUNTRIES.map((c) => ({ value: c.code, label: `${c.flag}  ${c.name}`, subtitle: c.operators.map((o) => OPERATORS[o].label).join(' · ') }))}
          />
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

      {Platform.OS !== 'web' ? (
        <FormSection icon="bell-ring-outline" title="Notifications" summary="Alerte sonore à chaque commande">
          <Text style={styles.body}>Une notification avec son arrive à chaque nouvelle commande, même quand l’app est fermée. Elle reste affichée tant que vous ne l’effacez pas.</Text>
          {push ? <View style={{ marginTop: spacing.sm }}><Notice tone={push.ok ? 'success' : 'warning'} message={push.message} /></View> : null}
          <Button label="Tester les notifications" icon="bell-ring-outline" variant="secondary" onPress={() => void testNotifications()} style={{ marginTop: spacing.md }} />
        </FormSection>
      ) : null}

      <SectionHeader title="Raccourcis" />
      <View style={styles.links}>
        {isAdmin ? <Button label="Utilisateurs" icon="account-group-outline" variant="outline" onPress={() => navigation.navigate('Users')} style={{ flex: 1 }} /> : null}
        <Button label="Abonnement" icon="crown-outline" variant="outline" onPress={() => navigation.navigate('Subscription')} style={{ flex: 1 }} />
      </View>
      <Card onPress={() => navigation.navigate('Assistant')} accessibilityLabel="Aide et assistant Stokeya" style={styles.assistant}>
        <AssistantGlyph size={28} />
        <View style={{ flex: 1 }}>
          <Text style={styles.assistantTitle}>Aide & assistant</Text>
          <Text style={styles.muted}>Réponses instantanées sur Stokeya</Text>
        </View>
        <MaterialCommunityIcons name="chevron-right" size={22} color={colors.textSubtle} />
      </Card>
      <Notice tone="info" message="Un seul compte pour l’application mobile, Windows et le site web." />
      <Button label="Se déconnecter" icon="logout" variant="danger" onPress={() => void signOut()} style={{ marginTop: spacing.lg }} />
    </Page>
  );
}

const styles = StyleSheet.create({
  identity: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  logoEdit: {
    position: 'absolute', right: -4, bottom: -4, width: 26, height: 26, borderRadius: 13,
    backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: '#fff',
  },
  assistant: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, marginTop: spacing.sm, marginBottom: spacing.sm },
  assistantTitle: { ...type.bodyStrong, color: colors.text },
  name: { ...type.title, color: colors.text },
  muted: { ...type.small, color: colors.textMuted },
  hint: { ...type.caption, color: colors.primaryDark, marginTop: 2 },
  body: { ...type.body, color: colors.text },
  perms: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  links: { flexDirection: 'row', gap: spacing.sm, marginBottom: spacing.sm },
});
