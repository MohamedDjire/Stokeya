import { useState } from 'react';
import { View } from 'react-native';
import { TextInput } from 'react-native-paper';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import AuthLayout from '../components/AuthLayout';
import { Button, Notice } from '../components/ui/kit';
import { Field } from '../components/ui/forms';
import { confirmPasswordReset } from '../api/auth';
import { getApiErrorMessage } from '../api/errors';
import { spacing } from '../theme/colors';
import { Alert } from '../utils/alert';
import type { AuthStackParamList } from '../navigation/types';

type Props = NativeStackScreenProps<AuthStackParamList, 'ResetPassword'>;

export default function ResetPasswordScreen({ navigation, route }: Props) {
  const { uid, token } = route.params;
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [show, setShow] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const tooShort = password.length > 0 && password.length < 8;
  const mismatch = confirm.length > 0 && confirm !== password;
  const valid = password.length >= 8 && confirm === password;

  const submit = async () => {
    if (!valid) return;
    setLoading(true);
    setError('');
    try {
      await confirmPasswordReset({ uid, token, new_password: password, new_password_confirm: confirm });
      Alert.alert('Mot de passe modifié', 'Vous pouvez maintenant vous connecter.', [
        { text: 'Se connecter', onPress: () => navigation.navigate('Login') },
      ]);
    } catch (err) {
      setError(getApiErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  const eye = (
    <TextInput.Icon
      icon={show ? 'eye-off-outline' : 'eye-outline'}
      onPress={() => setShow((v) => !v)}
      accessibilityLabel={show ? 'Masquer le mot de passe' : 'Afficher le mot de passe'}
    />
  );

  return (
    <AuthLayout title="Nouveau mot de passe" subtitle="8 caractères minimum, avec chiffres et lettres de préférence." onBack={() => navigation.goBack()}>
      {error ? <View style={{ marginBottom: spacing.md }}><Notice tone="error" message={error} /></View> : null}
      <Field label="Nouveau mot de passe" value={password} onChangeText={setPassword} secureTextEntry={!show} textContentType="newPassword" error={tooShort ? '8 caractères minimum.' : null} right={eye} />
      <Field label="Confirmer" value={confirm} onChangeText={setConfirm} secureTextEntry={!show} textContentType="newPassword" error={mismatch ? 'Les mots de passe ne correspondent pas.' : null} onSubmitEditing={() => void submit()} />
      <Button label="Enregistrer" icon="check" size="lg" onPress={() => void submit()} loading={loading} disabled={!valid} />
    </AuthLayout>
  );
}
