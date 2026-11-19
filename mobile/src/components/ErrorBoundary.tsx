import { Component, type ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { colors, spacing, type } from '../theme/colors';
import { Button } from './ui/kit';

/** Filet de sécurité : en cas d'erreur inattendue, un écran clair plutôt qu'un écran blanc. */
export default class ErrorBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  componentDidCatch(error: Error) {
    if (__DEV__) console.error('[Stokeya] Erreur non gérée', error);
  }

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <View style={styles.wrap} accessibilityRole="alert">
        <View style={styles.icon}><MaterialCommunityIcons name="alert-circle-outline" size={44} color={colors.error} /></View>
        <Text style={styles.title}>Un problème est survenu</Text>
        <Text style={styles.text}>Vos données sont en sécurité. Réessayez ; si le problème continue, contactez le support Stokeya.</Text>
        {__DEV__ ? <Text style={styles.debug} numberOfLines={4}>{this.state.error.message}</Text> : null}
        <Button label="Réessayer" icon="refresh" onPress={() => this.setState({ error: null })} style={{ marginTop: spacing.lg, alignSelf: 'stretch' }} />
      </View>
    );
  }
}

const styles = StyleSheet.create({
  wrap: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: spacing.xl, backgroundColor: colors.background },
  icon: { width: 88, height: 88, borderRadius: 44, backgroundColor: colors.errorSoft, alignItems: 'center', justifyContent: 'center', marginBottom: spacing.lg },
  title: { ...type.title, color: colors.text, textAlign: 'center' },
  text: { ...type.body, color: colors.textMuted, textAlign: 'center', marginTop: spacing.sm, maxWidth: 360 },
  debug: { ...type.small, color: colors.error, marginTop: spacing.md, textAlign: 'center' },
});
