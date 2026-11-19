import { useState } from 'react';
import { View } from 'react-native';
import { TextInput } from 'react-native-paper';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import AuthLayout from '../components/AuthLayout';
import { Button, Notice } from '../components/ui/kit';
import { Field } from '../components/ui/forms';
import { requestPasswordReset } from '../api/auth';
import { getApiErrorMessage } from '../api/errors';
import { spacing } from '../theme/colors';
import type { AuthStackParamList } from '../navigation/types';

type Props = NativeStackScreenProps<AuthStackParamList, 'ForgotPassword'>;

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function ForgotPasswordScreen({ navigation }: Props) {
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [sent, setSent] = useState<string | null>(null);
  const [resetInfo, setResetInfo] = useState<{ uid: string; token: string } | null>(null);
  const valid = EMAIL_RE.test(email.trim());

  const submit = async () => {
    if (!valid) return;
    setLoading(true);
    setError('');
    try {
      const res = await requestPasswordReset(email.trim().toLowerCase());
      if (res.reset) setResetInfo(res.reset);
      setSent(res.message || 'Si ce compte existe, un e-mail de réinitialisation vient d’être envoyé.');
    } catch (err) {
      setError(getApiErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthLayout
      title="Mot de passe oublié"
      subtitle="Indiquez l’e-mail de votre compte, nous vous aidons à en choisir un nouveau."
      onBack={() => navigation.goBack()}
    >
      {error ? <View style={{ marginBottom: spacing.md }}><Notice tone="error" message={error} /></View> : null}
      {sent ? <View style={{ marginBottom: spacing.md }}><Notice tone="success" title="Demande envoyée" message={sent} /></View> : null}
      <Field
        label="Adresse e-mail"
        value={email}
        onChangeText={setEmail}
        keyboardType="email-address"
        autoCapitalize="none"
        autoComplete="email"
        returnKeyType="send"
        onSubmitEditing={() => void submit()}
        left={<TextInput.Icon icon="email-outline" />}
      />
      {resetInfo ? (
        <Button
          label="Choisir un nouveau mot de passe"
          icon="lock-reset"
          size="lg"
          onPress={() => navigation.navigate('ResetPassword', resetInfo)}
        />
      ) : (
        <Button label="Envoyer" icon="send" size="lg" onPress={() => void submit()} loading={loading} disabled={!valid} />
      )}
      <Button label="Retour à la connexion" variant="ghost" onPress={() => navigation.goBack()} style={{ marginTop: spacing.sm }} />
    </AuthLayout>
  );
}
