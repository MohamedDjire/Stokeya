import type { ComponentProps, ReactNode } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type ViewStyle,
} from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import { StatusBar } from 'expo-status-bar';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { CONTENT_MAX_WIDTH, TOUCH, colors, spacing, type } from '../../theme/colors';
import { tap } from '../../utils/haptics';
import { useBottomInset } from '../../hooks/useBottomInset';

type IconName = ComponentProps<typeof MaterialCommunityIcons>['name'];

export type HeaderAction = {
  icon: IconName;
  /** Libellé lu par VoiceOver / TalkBack (obligatoire). */
  label: string;
  onPress: () => void;
  badge?: number;
  color?: string;
  disabled?: boolean;
};

type HeaderProps = {
  title: string;
  subtitle?: string;
  /** Afficher le bouton retour (par défaut : si la navigation peut revenir). */
  back?: boolean;
  onBack?: () => void;
  actions?: HeaderAction[];
  /** Élément libre à gauche du titre (logo…). */
  leading?: ReactNode;
  /** Éléments libres à droite, après les actions (avatar de profil…). */
  trailing?: ReactNode;
  /** Contenu supplémentaire sous le titre (recherche, filtres…). */
  children?: ReactNode;
  tone?: 'light' | 'dark';
};

export function IconAction({ action, tone = 'light' }: { action: HeaderAction; tone?: 'light' | 'dark' }) {
  const color = action.color || (tone === 'dark' ? '#fff' : colors.secondary);
  return (
    <Pressable
      onPress={() => { tap(); action.onPress(); }}
      disabled={action.disabled}
      accessibilityRole="button"
      accessibilityLabel={action.label}
      accessibilityState={{ disabled: action.disabled }}
      hitSlop={4}
      style={({ pressed }) => [
        styles.iconBtn,
        tone === 'dark' && styles.iconBtnDark,
        pressed && styles.pressed,
        action.disabled && styles.disabled,
      ]}
    >
      <MaterialCommunityIcons name={action.icon} size={22} color={color} />
      {action.badge ? (
        <View style={styles.badge} accessibilityElementsHidden importantForAccessibility="no">
          <Text style={styles.badgeText}>{action.badge > 99 ? '99+' : action.badge}</Text>
        </View>
      ) : null}
    </Pressable>
  );
}

/** En-tête d'écran unifié : retour, titre, sous-titre et actions accessibles. */
export function PageHeader({
  title, subtitle, back, onBack, actions = [], leading, trailing, children, tone = 'light',
}: HeaderProps) {
  const navigation = useNavigation();
  const insets = useSafeAreaInsets();
  const showBack = back ?? navigation.canGoBack();
  const dark = tone === 'dark';

  return (
    <View style={[styles.header, dark && styles.headerDark, { paddingTop: insets.top + spacing.sm }]}>
      <StatusBar style={dark ? 'light' : 'dark'} />
      <View style={styles.inner}>
        <View style={styles.row}>
          {showBack ? (
            <IconAction
              tone={tone}
              action={{
                icon: Platform.OS === 'ios' ? 'chevron-left' : 'arrow-left',
                label: 'Retour',
                onPress: onBack || (() => navigation.goBack()),
              }}
            />
          ) : null}
          {leading}
          <View style={styles.titles}>
            <Text
              style={[styles.title, dark && styles.titleDark]}
              numberOfLines={1}
              accessibilityRole="header"
              maxFontSizeMultiplier={1.4}
            >
              {title}
            </Text>
            {subtitle ? (
              <Text style={[styles.subtitle, dark && styles.subtitleDark]} numberOfLines={1} maxFontSizeMultiplier={1.4}>
                {subtitle}
              </Text>
            ) : null}
          </View>
          <View style={styles.actions}>
            {actions.map((a) => <IconAction key={a.label} action={a} tone={tone} />)}
            {trailing}
          </View>
        </View>
        {children ? <View style={styles.extra}>{children}</View> : null}
      </View>
    </View>
  );
}

type PageProps = {
  header?: ReactNode;
  children: ReactNode;
  /** Contenu défilant (par défaut) ; false pour une FlatList plein écran. */
  scroll?: boolean;
  refreshing?: boolean;
  onRefresh?: () => void;
  /** Barre fixe en bas (boutons principaux). */
  footer?: ReactNode;
  contentStyle?: ViewStyle;
  keyboard?: boolean;
};

/** Squelette d'écran : fond, largeur max (tablette / Windows), défilement, clavier, pied fixe. */
export default function Page({
  header, children, scroll = true, refreshing, onRefresh, footer, contentStyle, keyboard = false,
}: PageProps) {
  const bottomInset = useBottomInset();
  const body = scroll ? (
    <ScrollView
      style={styles.flex}
      contentContainerStyle={[styles.content, !footer && { paddingBottom: spacing.xl + bottomInset }, contentStyle]}
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="on-drag"
      refreshControl={onRefresh ? (
        <RefreshControl refreshing={Boolean(refreshing)} onRefresh={onRefresh} tintColor={colors.primary} colors={[colors.primary]} />
      ) : undefined}
    >
      <View style={styles.inner}>{children}</View>
    </ScrollView>
  ) : (
    <View style={[styles.flex, styles.innerFlex]}>{children}</View>
  );

  const content = (
    <>
      {body}
      {footer ? (
        <View style={[styles.footer, { paddingBottom: spacing.md + bottomInset }]}>
          <View style={[styles.inner, styles.footerRow]}>{footer}</View>
        </View>
      ) : null}
    </>
  );

  return (
    <View style={styles.page}>
      {header}
      {keyboard ? (
        <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          {content}
        </KeyboardAvoidingView>
      ) : content}
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.background },
  flex: { flex: 1 },
  inner: { width: '100%', maxWidth: CONTENT_MAX_WIDTH, alignSelf: 'center' },
  innerFlex: { width: '100%', maxWidth: CONTENT_MAX_WIDTH, alignSelf: 'center' },
  content: { padding: spacing.md, paddingBottom: spacing.lg },
  header: {
    backgroundColor: colors.surface,
    paddingHorizontal: spacing.sm,
    paddingBottom: spacing.sm,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  headerDark: { backgroundColor: colors.secondary, borderBottomColor: colors.secondary },
  row: { flexDirection: 'row', alignItems: 'center', minHeight: TOUCH, gap: spacing.xs },
  titles: { flex: 1, minWidth: 0, paddingHorizontal: spacing.xs },
  title: { ...type.title, color: colors.text },
  titleDark: { color: '#fff' },
  subtitle: { ...type.small, color: colors.textMuted, marginTop: 1 },
  subtitleDark: { color: 'rgba(255,255,255,0.75)' },
  actions: { flexDirection: 'row', alignItems: 'center', gap: 2 },
  extra: { paddingHorizontal: spacing.sm, paddingTop: spacing.sm },
  iconBtn: {
    width: TOUCH - 4, height: TOUCH - 4, borderRadius: (TOUCH - 4) / 2,
    alignItems: 'center', justifyContent: 'center',
  },
  iconBtnDark: { backgroundColor: 'rgba(255,255,255,0.1)' },
  pressed: { opacity: 0.6, transform: [{ scale: 0.94 }] },
  disabled: { opacity: 0.35 },
  badge: {
    position: 'absolute', top: 4, right: 2, minWidth: 18, height: 18, borderRadius: 9, paddingHorizontal: 4,
    backgroundColor: colors.error, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: '#fff',
  },
  badgeText: { color: '#fff', fontSize: 10, fontWeight: '800' },
  footer: {
    backgroundColor: colors.surface,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
    paddingHorizontal: spacing.md,
    paddingTop: spacing.md,
  },
  footerRow: { flexDirection: 'row', gap: spacing.sm, alignItems: 'center' },
});
