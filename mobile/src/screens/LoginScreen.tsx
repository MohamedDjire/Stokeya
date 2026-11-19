import { type ComponentRef, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput as RNTextInput, View } from 'react-native';
import { TextInput } from 'react-native-paper';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import AuthLayout from '../components/AuthLayout';
import { Button, Notice } from '../components/ui/kit';
import { Field } from '../components/ui/forms';
import { useAppDispatch, useAppSelector } from '../store/hooks';
import { clearError, login } from '../store/authSlice';
import { colors, spacing } from '../theme/colors';
import type { AuthStackParamList } from '../navigation/types';

type Props = NativeStackScreenProps<AuthStackParamList, 'Login'>;

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function LoginScreen({ navigation }: Props) {
  const dispatch = useAppDispatch();
  const { isLoading, error } = useAppSelector((s) => s.auth);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [touched, setTouched] = useState(false);
  const passwordRef = useRef<ComponentRef<typeof RNTextInput>>(null);

  const emailError = touched && email && !EMAIL_RE.test(email.trim()) ? 'Adresse e-mail invalide.' : null;
  const canSubmit = EMAIL_RE.test(email.trim()) && password.length > 0 && !isLoading;

  const submit = () => {
    setTouched(true);
    if (!canSubmit) return;
    dispatch(clearError());
    dispatch(login({ email: email.trim().toLowerCase(), password }));
  };

  return (
    <AuthLayout
      title="Bon retour 👋"
      subtitle="Connectez-vous pour gérer votre stock, votre caisse et votre boutique."
      footer={(
        <Pressable
          onPress={() => navigation.navigate('Register')}
          accessibilityRole="button"
          accessibilityLabel="Créer un compte entreprise"
          style={styles.footerLink}
        >
          <Text style={styles.footerText}>
            Pas encore de compte ? <Text style={styles.footerStrong}>Créer mon entreprise</Text>
          </Text>
        </Pressable>
      )}
    >
      {error ? <View style={{ marginBottom: spacing.md }}><Notice tone="error" message={error} /></View> : null}
      <Field
        label="Adresse e-mail"
        value={email}
        onChangeText={(v) => { setEmail(v); if (error) dispatch(clearError()); }}
        onBlur={() => setTouched(true)}
        keyboardType="email-address"
        autoCapitalize="none"
        autoComplete="email"
        textContentType="emailAddress"
        autoCorrect={false}
        returnKeyType="next"
        onSubmitEditing={() => passwordRef.current?.focus()}
        left={<TextInput.Icon icon="email-outline" />}
        error={emailError}
      />
      <Field
        ref={passwordRef as never}
        label="Mot de passe"
        value={password}
        onChangeText={(v) => { setPassword(v); if (error) dispatch(clearError()); }}
        secureTextEntry={!showPassword}
        autoComplete="password"
        textContentType="password"
        returnKeyType="go"
        onSubmitEditing={submit}
        left={<TextInput.Icon icon="lock-outline" />}
        right={(
          <TextInput.Icon
            icon={showPassword ? 'eye-off-outline' : 'eye-outline'}
            onPress={() => setShowPassword((v) => !v)}
            accessibilityLabel={showPassword ? 'Masquer le mot de passe' : 'Afficher le mot de passe'}
          />
        )}
      />
      <Pressable
        onPress={() => navigation.navigate('ForgotPassword')}
        accessibilityRole="link"
        hitSlop={8}
        style={styles.forgot}
      >
        <Text style={styles.forgotText}>Mot de passe oublié ?</Text>
      </Pressable>
      <Button label="Se connecter" icon="login" size="lg" onPress={submit} loading={isLoading} disabled={!canSubmit} />
    </AuthLayout>
  );
}

const styles = StyleSheet.create({
  forgot: { alignSelf: 'flex-end', minHeight: 40, justifyContent: 'center', marginBottom: spacing.md, marginTop: -spacing.xs },
  forgotText: { color: colors.primaryDark, fontWeight: '700', fontSize: 14 },
  footerLink: { minHeight: 48, justifyContent: 'center', paddingHorizontal: spacing.md },
  footerText: { color: 'rgba(255,255,255,0.8)', fontSize: 15, textAlign: 'center' },
  footerStrong: { color: '#fff', fontWeight: '800' },
});
