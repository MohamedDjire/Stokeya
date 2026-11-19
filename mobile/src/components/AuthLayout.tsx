import type { ReactNode } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import StokeyaLogo from './StokeyaLogo';
import { IconAction } from './ui/Page';
import { colors, radius, shadow, spacing, type } from '../theme/colors';

/** Mise en page des écrans d'accès : bandeau de marque + carte de formulaire centrée. */
export default function AuthLayout({
  title, subtitle, children, footer, onBack,
}: { title: string; subtitle?: string; children: ReactNode; footer?: ReactNode; onBack?: () => void }) {
  const insets = useSafeAreaInsets();
  return (
    <View style={styles.page}>
      <StatusBar style="light" />
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView
          contentContainerStyle={[styles.scroll, { paddingTop: insets.top + spacing.md, paddingBottom: insets.bottom + spacing.xl }]}
          keyboardShouldPersistTaps="handled"
        >
          <View style={styles.hero}>
            {onBack ? (
              <View style={styles.back}>
                <IconAction tone="dark" action={{ icon: 'arrow-left', label: 'Retour', onPress: onBack }} />
              </View>
            ) : null}
            <StokeyaLogo size={52} light tagline="Stock, caisse et boutique en ligne" />
          </View>
          <View style={[styles.card, shadow(3)]}>
            <Text style={styles.title} accessibilityRole="header" maxFontSizeMultiplier={1.4}>{title}</Text>
            {subtitle ? <Text style={styles.subtitle} maxFontSizeMultiplier={1.5}>{subtitle}</Text> : null}
            <View style={{ marginTop: spacing.lg }}>{children}</View>
          </View>
          {footer ? <View style={styles.footer}>{footer}</View> : null}
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.secondary },
  flex: { flex: 1 },
  scroll: { flexGrow: 1, paddingHorizontal: spacing.md, justifyContent: 'center' },
  hero: { alignItems: 'center', paddingVertical: spacing.xl, width: '100%', maxWidth: 480, alignSelf: 'center' },
  back: { position: 'absolute', left: 0, top: spacing.sm },
  card: {
    width: '100%', maxWidth: 480, alignSelf: 'center', backgroundColor: colors.surface,
    borderRadius: radius.xl, padding: spacing.lg,
  },
  title: { ...type.display, color: colors.text, fontSize: 24, lineHeight: 30 },
  subtitle: { ...type.body, color: colors.textMuted, marginTop: spacing.xs },
  footer: { width: '100%', maxWidth: 480, alignSelf: 'center', marginTop: spacing.lg, alignItems: 'center', gap: spacing.sm },
});
