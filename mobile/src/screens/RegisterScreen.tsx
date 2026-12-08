import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { TextInput } from 'react-native-paper';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import AuthLayout from '../components/AuthLayout';
import { Button, Notice, Segmented } from '../components/ui/kit';
import { Field, Row } from '../components/ui/forms';
import PickerField from '../components/ui/PickerField';
import OperatorLogo from '../components/brand/OperatorLogo';
import { COUNTRIES, OPERATORS, countryInfo, hasWave, mobileMoneyFor } from '../payments/operators';
import { detectCountry } from '../utils/detectCountry';
import { register } from '../api/auth';
import { getApiErrorMessage } from '../api/errors';
import { colors, radius, spacing, type } from '../theme/colors';
import { Alert } from '../utils/alert';
import { success as hapticSuccess } from '../utils/haptics';
import type { AuthStackParamList } from '../navigation/types';

type Props = NativeStackScreenProps<AuthStackParamList, 'Register'>;

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const initial = {
  company_name: '',
  first_name: '',
  last_name: '',
  email: '',
  phone: '',
  whatsapp: '',
  address: '',
  city: '',
  shop_slug: '',
  wave_number: '',
  mobile_money_operator: '',
  mobile_money_number: '',
  country: '',
  payment_timing: 'on_delivery' as 'on_delivery' | 'before_delivery' | 'both',
  password: '',
  password_confirm: '',
};

function passwordStrength(pw: string) {
  let score = 0;
  if (pw.length >= 8) score += 1;
  if (pw.length >= 12) score += 1;
  if (/[A-Z]/.test(pw) && /[a-z]/.test(pw)) score += 1;
  if (/\d/.test(pw)) score += 1;
  if (/[^A-Za-z0-9]/.test(pw)) score += 1;
  if (score <= 1) return { label: 'Faible', color: colors.error, pct: 0.25 };
  if (score <= 3) return { label: 'Correct', color: colors.warning, pct: 0.6 };
  return { label: 'Solide', color: colors.success, pct: 1 };
}

/** Inscription en 2 étapes : 1) entreprise et compte, 2) boutique et paiements. */
export default function RegisterScreen({ navigation }: Props) {
  const [form, setForm] = useState(initial);
  const [step, setStep] = useState<1 | 2>(1);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [touched, setTouched] = useState(false);

  const set = <K extends keyof typeof form>(key: K, value: (typeof form)[K]) =>
    setForm((prev) => ({ ...prev, [key]: value }));
  const [detecting, setDetecting] = useState(true);
  const [autoDetected, setAutoDetected] = useState(false);

  // Pays de l'utilisateur, détecté dès l'ouverture de l'inscription.
  useEffect(() => {
    let alive = true;
    detectCountry()
      .then((code) => {
        if (!alive || !code) return;
        setAutoDetected(true);
        setForm((prev) => (prev.country ? prev : { ...prev, country: code }));
      })
      .finally(() => { if (alive) setDetecting(false); });
    return () => { alive = false; };
  }, []);

  const country = countryInfo(form.country);
  const waveHere = hasWave(country.code);
  const operators = mobileMoneyFor(country.code);

  /** Changer de pays retire les choix qui n'existent pas dans le nouveau pays. */
  const changeCountry = (code: string) => setForm((prev) => ({
    ...prev,
    country: code,
    wave_number: hasWave(code) ? prev.wave_number : '',
    mobile_money_operator: mobileMoneyFor(code).includes(prev.mobile_money_operator as never) ? prev.mobile_money_operator : '',
  }));

  const errors = {
    company_name: !form.company_name.trim() ? 'Indiquez le nom de votre entreprise.' : null,
    email: !EMAIL_RE.test(form.email.trim()) ? 'Adresse e-mail invalide.' : null,
    password: form.password.length < 8 ? '8 caractères minimum.' : null,
    password_confirm: form.password_confirm && form.password !== form.password_confirm ? 'Les mots de passe ne correspondent pas.' : null,
  };
  const step1Valid = !errors.company_name && !errors.email && !errors.password && form.password === form.password_confirm;
  const show = (key: keyof typeof errors) => (touched ? errors[key] : null);
  const strength = form.password ? passwordStrength(form.password) : null;

  const next = () => {
    setTouched(true);
    if (step1Valid) setStep(2);
  };

  const submit = async () => {
    if (form.payment_timing === 'before_delivery' && !form.wave_number.trim() && !form.mobile_money_number.trim()) {
      setError(waveHere ? 'Le paiement avant livraison demande un numéro Wave ou Mobile Money.' : 'Le paiement avant livraison demande un numéro Mobile Money.');
      return;
    }
    if (form.mobile_money_number.trim() && !form.mobile_money_operator) {
      setError('Choisissez l’opérateur de votre numéro Mobile Money.');
      return;
    }
    setLoading(true);
    setError('');
    try {
      await register({ ...form, country: country.code, email: form.email.trim().toLowerCase(), company_name: form.company_name.trim() });
      hapticSuccess();
      Alert.alert('Bienvenue sur Stokeya 🎉', 'Votre entreprise est créée. Connectez-vous pour commencer.', [
        { text: 'Se connecter', onPress: () => navigation.navigate('Login') },
      ]);
    } catch (err) {
      setError(getApiErrorMessage(err, 'Inscription impossible.'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthLayout
      title={step === 1 ? 'Créer votre entreprise' : 'Votre boutique en ligne'}
      subtitle={step === 1 ? 'Étape 1 sur 2 · votre compte' : 'Étape 2 sur 2 · facultatif, modifiable plus tard'}
      onBack={() => (step === 2 ? setStep(1) : navigation.goBack())}
      footer={(
        <Pressable onPress={() => navigation.navigate('Login')} accessibilityRole="button" style={styles.footerLink}>
          <Text style={styles.footerText}>Déjà un compte ? <Text style={styles.footerStrong}>Se connecter</Text></Text>
        </Pressable>
      )}
    >
      <View style={styles.progress} accessibilityRole="progressbar" accessibilityValue={{ min: 1, max: 2, now: step }}>
        <View style={[styles.progressBar, { backgroundColor: colors.primary }]} />
        <View style={[styles.progressBar, step === 2 && { backgroundColor: colors.primary }]} />
      </View>

      {error ? <View style={{ marginBottom: spacing.md }}><Notice tone="error" message={error} /></View> : null}

      {step === 1 ? (
        <>
          <Field label="Nom de l’entreprise" required value={form.company_name} onChangeText={(v) => set('company_name', v)} error={show('company_name')} autoCapitalize="words" />
          <Row>
            <Field label="Prénom" value={form.first_name} onChangeText={(v) => set('first_name', v)} containerStyle={styles.flex} autoComplete="given-name" />
            <Field label="Nom" value={form.last_name} onChangeText={(v) => set('last_name', v)} containerStyle={styles.flex} autoComplete="family-name" />
          </Row>
          <Field
            label="Adresse e-mail"
            required
            value={form.email}
            onChangeText={(v) => set('email', v)}
            keyboardType="email-address"
            autoCapitalize="none"
            autoComplete="email"
            textContentType="emailAddress"
            error={show('email')}
          />
          <Field label="Téléphone" value={form.phone} onChangeText={(v) => set('phone', v)} keyboardType="phone-pad" autoComplete="tel" left={<TextInput.Icon icon="phone-outline" />} />
          <Field
            label="Mot de passe"
            required
            value={form.password}
            onChangeText={(v) => set('password', v)}
            secureTextEntry={!showPassword}
            textContentType="newPassword"
            autoComplete="new-password"
            error={show('password')}
            right={(
              <TextInput.Icon
                icon={showPassword ? 'eye-off-outline' : 'eye-outline'}
                onPress={() => setShowPassword((v) => !v)}
                accessibilityLabel={showPassword ? 'Masquer le mot de passe' : 'Afficher le mot de passe'}
              />
            )}
          />
          {strength ? (
            <View style={styles.strength} accessible accessibilityLabel={`Sécurité du mot de passe : ${strength.label}`}>
              <View style={styles.strengthTrack}>
                <View style={[styles.strengthFill, { width: `${strength.pct * 100}%`, backgroundColor: strength.color }]} />
              </View>
              <Text style={[styles.strengthText, { color: strength.color }]}>{strength.label}</Text>
            </View>
          ) : null}
          <Field
            label="Confirmer le mot de passe"
            required
            value={form.password_confirm}
            onChangeText={(v) => set('password_confirm', v)}
            secureTextEntry={!showPassword}
            textContentType="newPassword"
            error={errors.password_confirm}
          />
          <Button label="Continuer" icon="arrow-right" size="lg" onPress={next} />
        </>
      ) : (
        <>
          <Field label="WhatsApp" value={form.whatsapp} onChangeText={(v) => set('whatsapp', v)} keyboardType="phone-pad" helper="Bouton « Commander sur WhatsApp » de votre boutique." left={<TextInput.Icon icon="whatsapp" />} />
          <Row>
            <Field label="Ville" value={form.city} onChangeText={(v) => set('city', v)} containerStyle={styles.flex} />
            <Field label="Adresse" value={form.address} onChangeText={(v) => set('address', v)} containerStyle={styles.flex} />
          </Row>
          <Field
            label="Lien de la boutique"
            value={form.shop_slug}
            onChangeText={(v) => set('shop_slug', v.toLowerCase().replace(/[^a-z0-9-]/g, '-'))}
            autoCapitalize="none"
            helper={`stokeya.com/shop/${form.shop_slug || 'votre-boutique'}`}
          />
          <Text style={styles.label}>Quand vos clients paient-ils ?</Text>
          <Segmented
            value={form.payment_timing}
            onChange={(v) => set('payment_timing', v)}
            options={[
              { value: 'on_delivery', label: 'Livraison' },
              { value: 'before_delivery', label: 'Avant' },
              { value: 'both', label: 'Au choix' },
            ]}
            style={{ marginBottom: spacing.md }}
          />
          <Text style={styles.label}>Encaissements mobiles</Text>
          {autoDetected ? (
            // Pays détecté : verrouillé, seuls ses opérateurs sont proposés.
            <View style={styles.countryRow} accessible accessibilityLabel={`Pays : ${country.name}, détecté automatiquement`}>
              <Text style={styles.countryFlag}>{country.flag}</Text>
              <View style={{ flex: 1 }}>
                <Text style={styles.payTitle}>{country.name}</Text>
                <Text style={styles.paySub}>Pays détecté automatiquement</Text>
              </View>
              <Text style={styles.countryDial}>{country.dial}</Text>
            </View>
          ) : (
          <PickerField
            label={detecting ? 'Pays · détection…' : 'Votre pays'}
            value={country.code}
            onChange={(v) => { if (v) changeCountry(String(v)); }}
            searchable
            options={COUNTRIES.map((c) => ({
              value: c.code,
              label: `${c.flag}  ${c.name}`,
              subtitle: c.operators.map((o) => OPERATORS[o].label).join(' · '),
            }))}
          />
          )}
          {waveHere ? (
          <View style={styles.payCard}>
            <View style={styles.payHead}>
              <OperatorLogo code="wave" size={34} />
              <View style={{ flex: 1 }}>
                <Text style={styles.payTitle}>Wave</Text>
                <Text style={styles.paySub}>Numéro qui reçoit les paiements Wave</Text>
              </View>
            </View>
            <Field label="Numéro Wave" value={form.wave_number} onChangeText={(v) => set('wave_number', v)} keyboardType="phone-pad" autoComplete="tel" containerStyle={styles.payField} left={<TextInput.Affix text={country.dial} />} />
          </View>
          ) : null}
          <View style={styles.payCard}>
            <View style={styles.payHead}>
              {form.mobile_money_operator ? (
                <OperatorLogo code={form.mobile_money_operator} size={34} />
              ) : (
                <OperatorLogo code="mobile_money" size={34} />
              )}
              <View style={{ flex: 1 }}>
                <Text style={styles.payTitle}>Mobile Money</Text>
                <Text style={styles.paySub}>{operators.map((o) => OPERATORS[o].label).join(', ')}</Text>
              </View>
            </View>
            <PickerField
              label="Opérateur"
              placeholder="Choisir votre opérateur"
              value={form.mobile_money_operator || null}
              onChange={(v) => set('mobile_money_operator', (v || '') as string)}
              allowClear
              options={operators.map((code) => ({
                value: code,
                label: OPERATORS[code].label,
                subtitle: country.name,
                leading: <OperatorLogo code={code} size={40} />,
              }))}
            />
            <Field
              label={form.mobile_money_operator ? `Numéro ${OPERATORS[form.mobile_money_operator as keyof typeof OPERATORS]?.label || 'Mobile Money'}` : 'Numéro Mobile Money'}
              value={form.mobile_money_number}
              onChangeText={(v) => set('mobile_money_number', v)}
              keyboardType="phone-pad"
              containerStyle={styles.payField}
              left={<TextInput.Affix text={country.dial} />}
            />
          </View>
          <Button label="Créer mon entreprise" icon="check" size="lg" onPress={() => void submit()} loading={loading} />
          <Text style={styles.legal}>En continuant, vous acceptez les conditions d’utilisation de Stokeya.</Text>
        </>
      )}
    </AuthLayout>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  progress: { flexDirection: 'row', gap: 6, marginBottom: spacing.lg },
  progressBar: { flex: 1, height: 5, borderRadius: 3, backgroundColor: colors.border },
  label: { ...type.caption, color: colors.textMuted, marginBottom: spacing.sm },
  payCard: {
    borderWidth: 1, borderColor: colors.border, borderRadius: radius.lg, padding: spacing.md, paddingBottom: spacing.xs,
    backgroundColor: colors.surfaceAlt, marginBottom: spacing.md,
  },
  payHead: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm + 2, marginBottom: spacing.sm + 2 },
  payTitle: { ...type.bodyStrong, color: colors.text },
  paySub: { ...type.small, color: colors.textMuted },
  payField: { marginBottom: 0 },
  countryRow: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.sm + 2, padding: spacing.md, marginBottom: spacing.md,
    borderRadius: radius.lg, borderWidth: 1, borderColor: colors.primary, backgroundColor: colors.primarySoft,
  },
  countryFlag: { fontSize: 28 },
  countryDial: { ...type.bodyStrong, color: colors.primaryDark },
  strength: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginTop: -spacing.xs, marginBottom: spacing.md },
  strengthTrack: { flex: 1, height: 6, borderRadius: radius.pill, backgroundColor: colors.border, overflow: 'hidden' },
  strengthFill: { height: '100%', borderRadius: radius.pill },
  strengthText: { fontSize: 12, fontWeight: '800', minWidth: 56, textAlign: 'right' },
  legal: { ...type.small, color: colors.textMuted, textAlign: 'center', marginTop: spacing.md },
  footerLink: { minHeight: 48, justifyContent: 'center', paddingHorizontal: spacing.md },
  footerText: { color: 'rgba(255,255,255,0.8)', fontSize: 15, textAlign: 'center' },
  footerStrong: { color: '#fff', fontWeight: '800' },
});
