/**
 * Kit d'interface Stokeya : briques réutilisées par tous les écrans pour une app cohérente,
 * lisible et accessible (zones tactiles ≥ 48, libellés lecteurs d'écran, texte agrandissable).
 */
import { useEffect, useRef, useState, type ComponentProps, type ReactNode } from 'react';
import {
  ActivityIndicator,
  Animated,
  Easing,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type StyleProp,
  type TextStyle,
  type PressableProps,
  type ViewStyle,
} from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { TOUCH, colors, radius, shadow, spacing, type } from '../../theme/colors';
import { tap } from '../../utils/haptics';
import { initials } from '../../utils/format';

export type IconName = ComponentProps<typeof MaterialCommunityIcons>['name'];

/* ───────────── Retour tactile animé ───────────── */

/**
 * Pressable avec léger rebond à l'appui (ressort natif) : même sensation
 * sur tous les boutons et cartes de l'app.
 */
export function PressableScale({
  children, style, wrapperStyle, scaleTo = 0.97, disabled, onPressIn, onPressOut, ...rest
}: Omit<PressableProps, 'style' | 'children'> & {
  children: PressableProps['children'];
  style?: PressableProps['style'];
  /** Placement (flex, marges, alignSelf) appliqué au conteneur animé. */
  wrapperStyle?: StyleProp<ViewStyle>;
  scaleTo?: number;
}) {
  const scale = useRef(new Animated.Value(1)).current;
  const to = (v: number) => Animated.spring(scale, { toValue: v, useNativeDriver: true, speed: 40, bounciness: v === 1 ? 6 : 0 }).start();
  return (
    <Animated.View style={[wrapperStyle, { transform: [{ scale }] }]}>
      <Pressable
        {...rest}
        disabled={disabled}
        onPressIn={(e) => { if (!disabled) to(scaleTo); onPressIn?.(e); }}
        onPressOut={(e) => { to(1); onPressOut?.(e); }}
        style={style}
      >
        {children}
      </Pressable>
    </Animated.View>
  );
}

/** Sépare le placement (flex, marges…) du style visuel pour l'animation d'appui. */
const LAYOUT_KEYS = new Set([
  'flex', 'flexGrow', 'flexShrink', 'flexBasis', 'alignSelf', 'margin', 'marginTop', 'marginBottom', 'marginLeft',
  'marginRight', 'marginHorizontal', 'marginVertical', 'marginStart', 'marginEnd', 'width', 'minWidth', 'maxWidth',
  'position', 'top', 'left', 'right', 'bottom', 'zIndex',
]);
function splitLayout(style: StyleProp<ViewStyle>): { outer: ViewStyle; inner: ViewStyle } {
  const flat = (StyleSheet.flatten(style) || {}) as Record<string, unknown>;
  const outer: Record<string, unknown> = {};
  const inner: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(flat)) (LAYOUT_KEYS.has(k) ? outer : inner)[k] = v;
  if (outer.flex != null || outer.width != null || outer.flexGrow != null || outer.flexBasis != null) {
    inner.flexGrow = 1;
  }
  return { outer: outer as ViewStyle, inner: inner as ViewStyle };
}

/* ───────────── Typographie ───────────── */

export function T({
  variant = 'body', color, style, children, numberOfLines, center,
}: {
  variant?: keyof typeof type;
  color?: string;
  style?: StyleProp<TextStyle>;
  children: ReactNode;
  numberOfLines?: number;
  center?: boolean;
}) {
  return (
    <Text
      numberOfLines={numberOfLines}
      maxFontSizeMultiplier={1.6}
      style={[type[variant], { color: color || colors.text }, center && { textAlign: 'center' }, style]}
    >
      {children}
    </Text>
  );
}

/* ───────────── Boutons ───────────── */

type ButtonVariant = 'primary' | 'secondary' | 'outline' | 'ghost' | 'danger' | 'dark';

export function Button({
  label, onPress, icon, variant = 'primary', loading, disabled, style, size = 'md', accessibilityHint, fullWidth,
}: {
  label: string;
  onPress: () => void;
  icon?: IconName;
  variant?: ButtonVariant;
  loading?: boolean;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
  size?: 'sm' | 'md' | 'lg';
  accessibilityHint?: string;
  fullWidth?: boolean;
}) {
  const palette = {
    primary: { bg: colors.primary, fg: '#fff', border: colors.primary },
    secondary: { bg: colors.primarySoft, fg: colors.primaryDark, border: colors.primarySoft },
    outline: { bg: colors.surface, fg: colors.text, border: colors.borderStrong },
    ghost: { bg: 'transparent', fg: colors.primaryDark, border: 'transparent' },
    danger: { bg: colors.errorSoft, fg: colors.error, border: colors.errorSoft },
    dark: { bg: colors.secondary, fg: '#fff', border: colors.secondary },
  }[variant];
  const height = size === 'lg' ? 56 : size === 'sm' ? 40 : TOUCH;
  const off = disabled || loading;
  const { outer, inner } = splitLayout(style);
  return (
    <PressableScale
      wrapperStyle={[fullWidth && { alignSelf: 'stretch' }, outer]}
      onPress={() => { tap(); onPress(); }}
      disabled={off}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled: Boolean(off), busy: Boolean(loading) }}
      hitSlop={size === 'sm' ? 4 : 0}
      style={({ pressed }) => [
        styles.btn,
        { height, backgroundColor: palette.bg, borderColor: palette.border },
        variant === 'primary' && !off && shadow(1),
        pressed && styles.btnPressed,
        off && styles.disabled,
        inner,
      ]}
    >
      {loading ? (
        <ActivityIndicator color={palette.fg} size="small" />
      ) : (
        <>
          {icon ? <MaterialCommunityIcons name={icon} size={size === 'sm' ? 18 : 20} color={palette.fg} /> : null}
          <Text
            numberOfLines={1}
            maxFontSizeMultiplier={1.3}
            style={[styles.btnText, size === 'sm' && styles.btnTextSm, { color: palette.fg }]}
          >
            {label}
          </Text>
        </>
      )}
    </PressableScale>
  );
}

/* ───────────── Cartes ───────────── */

export function Card({
  children, onPress, style, accessibilityLabel, accessibilityHint, padded = true, selected,
}: {
  children: ReactNode;
  onPress?: () => void;
  style?: StyleProp<ViewStyle>;
  accessibilityLabel?: string;
  accessibilityHint?: string;
  padded?: boolean;
  selected?: boolean;
}) {
  const base = [styles.card, padded && styles.cardPad, selected && styles.cardSelected, style];
  if (!onPress) return <View style={base}>{children}</View>;
  const { outer, inner } = splitLayout(base);
  return (
    <PressableScale
      scaleTo={0.985}
      wrapperStyle={outer}
      onPress={() => { tap(); onPress(); }}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityHint={accessibilityHint}
      accessibilityState={selected != null ? { selected } : undefined}
      style={({ pressed }) => [inner, pressed && styles.cardPressed]}
    >
      {children}
    </PressableScale>
  );
}

export function SectionHeader({
  title, action, onAction, style,
}: { title: string; action?: string; onAction?: () => void; style?: StyleProp<ViewStyle> }) {
  return (
    <View style={[styles.section, style]}>
      <Text style={styles.sectionTitle} accessibilityRole="header" maxFontSizeMultiplier={1.4}>{title}</Text>
      {action && onAction ? (
        <Pressable onPress={onAction} accessibilityRole="button" accessibilityLabel={action} hitSlop={12} style={styles.sectionAction}>
          <Text style={styles.sectionActionText}>{action}</Text>
          <MaterialCommunityIcons name="chevron-right" size={18} color={colors.primaryDark} />
        </Pressable>
      ) : null}
    </View>
  );
}

/** Ligne de liste : icône ou image, titre, sous-titre, valeur et chevron. */
export function ListItem({
  title, subtitle, meta, icon, iconColor = colors.primary, image, avatar, leading, right, onPress, onLongPress,
  accessibilityLabel, chevron = Boolean(onPress), style, danger,
}: {
  /** Élément libre à gauche (logo d'opérateur, emblème…), prioritaire sur `icon`. */
  leading?: ReactNode;
  title: string;
  subtitle?: string | null;
  meta?: string | null;
  icon?: IconName;
  iconColor?: string;
  image?: string | null;
  avatar?: string;
  right?: ReactNode;
  onPress?: () => void;
  onLongPress?: () => void;
  accessibilityLabel?: string;
  chevron?: boolean;
  style?: StyleProp<ViewStyle>;
  danger?: boolean;
}) {
  const content = (
    <>
      {leading ? leading : image ? (
        <Image source={{ uri: image }} style={styles.itemImage} accessibilityIgnoresInvertColors />
      ) : avatar != null ? (
        <Avatar name={avatar} />
      ) : icon ? (
        <View style={[styles.itemIcon, { backgroundColor: `${iconColor}1A` }]}>
          <MaterialCommunityIcons name={icon} size={22} color={iconColor} />
        </View>
      ) : null}
      <View style={styles.itemBody}>
        <Text style={[styles.itemTitle, danger && { color: colors.error }]} numberOfLines={2} maxFontSizeMultiplier={1.5}>{title}</Text>
        {subtitle ? <Text style={styles.itemSubtitle} numberOfLines={2} maxFontSizeMultiplier={1.5}>{subtitle}</Text> : null}
        {meta ? <Text style={styles.itemMeta} numberOfLines={1} maxFontSizeMultiplier={1.5}>{meta}</Text> : null}
      </View>
      {right}
      {chevron ? <MaterialCommunityIcons name="chevron-right" size={22} color={colors.textSubtle} /> : null}
    </>
  );
  if (!onPress && !onLongPress) return <View style={[styles.item, style]}>{content}</View>;
  return (
    <Pressable
      onPress={onPress ? () => { tap(); onPress(); } : undefined}
      onLongPress={onLongPress}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel || [title, subtitle, meta].filter(Boolean).join(', ')}
      style={({ pressed }) => [styles.item, pressed && styles.itemPressed, style]}
    >
      {content}
    </Pressable>
  );
}

export function Avatar({ name, size = 44, color = colors.primary }: { name: string; size?: number; color?: string }) {
  return (
    <View style={[styles.avatar, { width: size, height: size, borderRadius: size / 2, backgroundColor: `${color}1F` }]}>
      <Text style={[styles.avatarText, { color, fontSize: size * 0.36 }]} maxFontSizeMultiplier={1.2}>{initials(name)}</Text>
    </View>
  );
}

/* ───────────── Statistiques et badges ───────────── */

export function StatTile({
  label, value, icon, color = colors.primary, hint, onPress, style,
}: {
  label: string;
  value: string | number;
  icon: IconName;
  color?: string;
  hint?: string;
  onPress?: () => void;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <Card
      onPress={onPress}
      style={[styles.stat, style]}
      accessibilityLabel={`${label} : ${value}${hint ? `, ${hint}` : ''}`}
    >
      <View style={[styles.statIcon, { backgroundColor: `${color}1A` }]}>
        <MaterialCommunityIcons name={icon} size={20} color={color} />
      </View>
      <Text style={styles.statValue} numberOfLines={1} adjustsFontSizeToFit maxFontSizeMultiplier={1.3}>{value}</Text>
      <Text style={styles.statLabel} numberOfLines={1} maxFontSizeMultiplier={1.4}>{label}</Text>
      {hint ? <Text style={[styles.statHint, { color }]} numberOfLines={1}>{hint}</Text> : null}
    </Card>
  );
}

type Tone = 'neutral' | 'primary' | 'success' | 'warning' | 'error' | 'info' | 'dark';

const TONES: Record<Tone, { bg: string; fg: string }> = {
  neutral: { bg: colors.secondarySoft, fg: colors.textMuted },
  primary: { bg: colors.primarySoft, fg: colors.primaryDark },
  success: { bg: colors.successSoft, fg: colors.success },
  warning: { bg: colors.warningSoft, fg: colors.warning },
  error: { bg: colors.errorSoft, fg: colors.error },
  info: { bg: colors.infoSoft, fg: colors.info },
  dark: { bg: colors.secondary, fg: '#fff' },
};

export function Badge({ label, tone = 'neutral', icon, style }: { label: string; tone?: Tone; icon?: IconName; style?: StyleProp<ViewStyle> }) {
  const t = TONES[tone];
  return (
    <View style={[styles.badge, { backgroundColor: t.bg }, style]}>
      {icon ? <MaterialCommunityIcons name={icon} size={12} color={t.fg} /> : null}
      <Text style={[styles.badgeText, { color: t.fg }]} numberOfLines={1} maxFontSizeMultiplier={1.3}>{label}</Text>
    </View>
  );
}

/** Puce de filtre sélectionnable (lecteur d'écran : état « sélectionné »). */
export function Chip({
  label, selected, onPress, icon, count,
}: { label: string; selected?: boolean; onPress: () => void; icon?: IconName; count?: number }) {
  return (
    <Pressable
      onPress={() => { tap(); onPress(); }}
      accessibilityRole="button"
      accessibilityState={{ selected: Boolean(selected) }}
      accessibilityLabel={count != null ? `${label}, ${count}` : label}
      hitSlop={{ top: 6, bottom: 6 }}
      style={({ pressed }) => [styles.chip, selected && styles.chipOn, pressed && styles.pressed]}
    >
      {icon ? <MaterialCommunityIcons name={icon} size={16} color={selected ? '#fff' : colors.textMuted} /> : null}
      <Text style={[styles.chipText, selected && styles.chipTextOn]} numberOfLines={1} maxFontSizeMultiplier={1.3}>{label}</Text>
      {count != null ? (
        <View style={[styles.chipCount, selected && styles.chipCountOn]}>
          <Text style={[styles.chipCountText, selected && { color: colors.primaryDark }]}>{count}</Text>
        </View>
      ) : null}
    </Pressable>
  );
}

export function ChipRow({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={[styles.chipRow, style]}
      keyboardShouldPersistTaps="handled"
    >
      {children}
    </ScrollView>
  );
}

/** Sélecteur segmenté (2 à 4 options). */
export function Segmented<V extends string>({
  value, options, onChange, style,
}: { value: V; options: Array<{ value: V; label: string; icon?: IconName }>; onChange: (v: V) => void; style?: StyleProp<ViewStyle> }) {
  const [w, setW] = useState(0);
  const index = Math.max(0, options.findIndex((o) => o.value === value));
  const pos = useRef(new Animated.Value(index)).current;
  useEffect(() => {
    Animated.spring(pos, { toValue: index, useNativeDriver: true, speed: 20, bounciness: 4 }).start();
  }, [index, pos]);
  const n = Math.max(options.length, 1);
  // largeur intérieure (padding 4) moins les espaces (gap 4) entre options
  const itemW = w > 0 ? (w - 8 - 4 * (n - 1)) / n : 0;
  return (
    <View style={[styles.segment, style]} accessibilityRole="tablist" onLayout={(e) => setW(e.nativeEvent.layout.width)}>
      {itemW > 0 ? (
        <Animated.View
          pointerEvents="none"
          style={[
            styles.segmentThumb,
            {
              width: itemW,
              transform: [{
                translateX: n > 1
                  ? pos.interpolate({ inputRange: options.map((_, i) => i), outputRange: options.map((_, i) => i * (itemW + 4)) })
                  : 0,
              }],
            },
          ]}
        />
      ) : null}
      {options.map((o) => {
        const on = o.value === value;
        return (
          <Pressable
            key={o.value}
            onPress={() => { if (!on) { tap(); onChange(o.value); } }}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            accessibilityLabel={o.label}
            style={[styles.segmentItem, on && itemW === 0 && styles.segmentOn]}
          >
            {o.icon ? <MaterialCommunityIcons name={o.icon} size={18} color={on ? colors.primaryDark : colors.textMuted} /> : null}
            <Text style={[styles.segmentText, on && styles.segmentTextOn]} numberOfLines={1} maxFontSizeMultiplier={1.3}>{o.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/* ───────────── Saisie ───────────── */

export function SearchField({
  value, onChangeText, placeholder = 'Rechercher…', onSubmit, autoFocus, right, style,
}: {
  value: string;
  onChangeText: (v: string) => void;
  placeholder?: string;
  onSubmit?: () => void;
  autoFocus?: boolean;
  right?: ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <View style={[styles.search, style]}>
      <MaterialCommunityIcons name="magnify" size={20} color={colors.textMuted} />
      <TextInput
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={colors.textSubtle}
        onSubmitEditing={onSubmit}
        returnKeyType="search"
        autoFocus={autoFocus}
        autoCorrect={false}
        autoCapitalize="none"
        accessibilityLabel={placeholder}
        style={styles.searchInput}
        maxFontSizeMultiplier={1.4}
      />
      {value ? (
        <Pressable onPress={() => onChangeText('')} accessibilityRole="button" accessibilityLabel="Effacer la recherche" hitSlop={10} style={styles.searchClear}>
          <MaterialCommunityIcons name="close-circle" size={18} color={colors.textSubtle} />
        </Pressable>
      ) : null}
      {right}
    </View>
  );
}

/* ───────────── États ───────────── */

export function EmptyState({
  icon = 'package-variant', title, message, action, onAction, compact,
}: { icon?: IconName; title: string; message?: string; action?: string; onAction?: () => void; compact?: boolean }) {
  return (
    <View style={[styles.empty, compact && { paddingVertical: spacing.lg }]} accessibilityRole="summary">
      <View style={styles.emptyIcon}>
        <MaterialCommunityIcons name={icon} size={34} color={colors.primary} />
      </View>
      <Text style={styles.emptyTitle} maxFontSizeMultiplier={1.5}>{title}</Text>
      {message ? <Text style={styles.emptyText} maxFontSizeMultiplier={1.5}>{message}</Text> : null}
      {action && onAction ? <Button label={action} onPress={onAction} icon="plus" style={{ marginTop: spacing.md }} /> : null}
    </View>
  );
}

/** Bloc gris qui « respire » le temps du chargement. */
export function Skeleton({ width = '100%', height = 14, radius: r = 6, style }: {
  width?: ViewStyle['width']; height?: number; radius?: number; style?: StyleProp<ViewStyle>;
}) {
  const v = useRef(new Animated.Value(0.55)).current;
  useEffect(() => {
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(v, { toValue: 1, duration: 650, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
      Animated.timing(v, { toValue: 0.55, duration: 650, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
    ]));
    loop.start();
    return () => loop.stop();
  }, [v]);
  return <Animated.View style={[{ width, height, borderRadius: r, backgroundColor: colors.secondarySoft, opacity: v }, style]} />;
}

/**
 * Chargement : squelette de liste (par défaut) qui annonce la mise en page,
 * ou simple indicateur (`variant="spinner"`, ex. caméra).
 */
export function LoadingView({ label = 'Chargement…', variant = 'list', rows = 5 }: {
  label?: string; variant?: 'list' | 'spinner'; rows?: number;
}) {
  if (variant === 'spinner') {
    return (
      <View style={styles.loading} accessibilityRole="progressbar" accessibilityLabel={label}>
        <ActivityIndicator size="large" color={colors.primary} />
        <Text style={styles.loadingText}>{label}</Text>
      </View>
    );
  }
  return (
    <View style={styles.skeletonWrap} accessible accessibilityRole="progressbar" accessibilityLabel={label}>
      {Array.from({ length: rows }).map((_, i) => (
        <View key={i} style={styles.skeletonCard}>
          <Skeleton width={44} height={44} radius={radius.md} />
          <View style={{ flex: 1, gap: 8 }}>
            <Skeleton width={i % 2 ? '55%' : '70%'} height={14} />
            <Skeleton width={i % 2 ? '35%' : '45%'} height={11} />
          </View>
          <Skeleton width={56} height={14} />
        </View>
      ))}
    </View>
  );
}

/** Bandeau d'information / d'avertissement dans une page. */
export function Notice({
  tone = 'info', icon, title, message, action, onAction,
}: { tone?: Tone; icon?: IconName; title?: string; message: string; action?: string; onAction?: () => void }) {
  const t = TONES[tone];
  return (
    <View style={[styles.notice, { backgroundColor: t.bg }]} accessibilityRole="alert">
      <MaterialCommunityIcons name={icon || (tone === 'error' ? 'alert-circle' : tone === 'warning' ? 'alert' : tone === 'success' ? 'check-circle' : 'information')} size={20} color={t.fg} />
      <View style={{ flex: 1 }}>
        {title ? <Text style={[styles.noticeTitle, { color: t.fg }]}>{title}</Text> : null}
        <Text style={[styles.noticeText, { color: tone === 'dark' ? '#fff' : colors.text }]}>{message}</Text>
      </View>
      {action && onAction ? (
        <Pressable onPress={onAction} accessibilityRole="button" hitSlop={10}>
          <Text style={[styles.noticeAction, { color: t.fg }]}>{action}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

export function Divider({ style }: { style?: StyleProp<ViewStyle> }) {
  return <View style={[styles.divider, style]} />;
}

/** Ligne libellé / valeur (fiches détail, récapitulatifs). */
export function KeyValue({ label, value, strong, color }: { label: string; value: string; strong?: boolean; color?: string }) {
  return (
    <View style={styles.kv} accessible accessibilityLabel={`${label} : ${value}`}>
      <Text style={styles.kvLabel} maxFontSizeMultiplier={1.5}>{label}</Text>
      <Text style={[styles.kvValue, strong && styles.kvStrong, color ? { color } : null]} maxFontSizeMultiplier={1.5}>{value}</Text>
    </View>
  );
}

/** Bouton flottant principal (créer…). */
export function Fab({ label, icon = 'plus', onPress, bottom = spacing.md }: { label: string; icon?: IconName; onPress: () => void; bottom?: number }) {
  return (
    <PressableScale
      scaleTo={0.94}
      wrapperStyle={[styles.fabWrap, { bottom }]}
      onPress={() => { tap(); onPress(); }}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => [styles.fab, shadow(3), pressed && { backgroundColor: colors.primaryDark }]}
    >
      <MaterialCommunityIcons name={icon} size={22} color="#fff" />
      <Text style={styles.fabText} maxFontSizeMultiplier={1.2}>{label}</Text>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  pressed: { opacity: 0.75, transform: [{ scale: 0.98 }] },
  btnPressed: { opacity: 0.88 },
  disabled: { opacity: 0.45 },
  btn: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.sm,
    paddingHorizontal: spacing.md + 2, borderRadius: radius.md, borderWidth: 1.5,
  },
  btnText: { fontSize: 15, fontWeight: '700', letterSpacing: 0.1 },
  btnTextSm: { fontSize: 13 },

  card: {
    backgroundColor: colors.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border,
  },
  cardPad: { padding: spacing.md },
  cardSelected: { borderColor: colors.primary, borderWidth: 2 },
  cardPressed: { backgroundColor: colors.surfaceAlt, transform: [{ scale: 0.99 }] },

  section: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: spacing.lg, marginBottom: spacing.sm },
  sectionTitle: { ...type.overline, color: colors.textMuted, textTransform: 'uppercase' },
  sectionAction: { flexDirection: 'row', alignItems: 'center', minHeight: 32 },
  sectionActionText: { fontSize: 13, fontWeight: '700', color: colors.primaryDark },

  item: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.md - 4, minHeight: 64,
    paddingVertical: spacing.sm + 4, paddingHorizontal: spacing.md,
    backgroundColor: colors.surface,
  },
  itemPressed: { backgroundColor: colors.surfaceAlt },
  itemIcon: { width: 44, height: 44, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center' },
  itemImage: { width: 52, height: 52, borderRadius: radius.md, backgroundColor: colors.secondarySoft },
  itemBody: { flex: 1, minWidth: 0 },
  itemTitle: { ...type.bodyStrong, color: colors.text },
  itemSubtitle: { ...type.small, color: colors.textMuted, marginTop: 2 },
  itemMeta: { ...type.caption, color: colors.textSubtle, marginTop: 3 },
  avatar: { alignItems: 'center', justifyContent: 'center' },
  avatarText: { fontWeight: '800' },

  stat: { flex: 1, minWidth: 150, gap: 2 },
  statIcon: { width: 36, height: 36, borderRadius: radius.sm + 2, alignItems: 'center', justifyContent: 'center', marginBottom: spacing.sm },
  statValue: { fontSize: 20, lineHeight: 26, fontWeight: '800', color: colors.text, letterSpacing: -0.3 },
  statLabel: { ...type.small, color: colors.textMuted },
  statHint: { ...type.caption, marginTop: 2 },

  badge: {
    flexDirection: 'row', alignItems: 'center', gap: 4, alignSelf: 'flex-start',
    paddingHorizontal: 8, paddingVertical: 3, borderRadius: radius.pill,
  },
  badgeText: { fontSize: 11, fontWeight: '800', letterSpacing: 0.2 },

  chipRow: { gap: spacing.sm, paddingVertical: 2, paddingRight: spacing.md },
  chip: {
    flexDirection: 'row', alignItems: 'center', gap: 6, height: 38, paddingHorizontal: 14,
    borderRadius: radius.pill, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border,
  },
  chipOn: { backgroundColor: colors.secondary, borderColor: colors.secondary },
  chipText: { fontSize: 13, fontWeight: '700', color: colors.text },
  chipTextOn: { color: '#fff' },
  chipCount: { minWidth: 20, height: 20, borderRadius: 10, paddingHorizontal: 5, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.secondarySoft },
  chipCountOn: { backgroundColor: '#fff' },
  chipCountText: { fontSize: 11, fontWeight: '800', color: colors.textMuted },

  segment: { flexDirection: 'row', backgroundColor: colors.secondarySoft, borderRadius: radius.md, padding: 4, gap: 4 },
  segmentItem: {
    flex: 1, minHeight: 40, borderRadius: radius.sm + 2, flexDirection: 'row', gap: 6,
    alignItems: 'center', justifyContent: 'center', paddingHorizontal: spacing.sm,
  },
  segmentOn: { backgroundColor: colors.surface, ...shadow(1) },
  segmentThumb: { position: 'absolute', top: 4, bottom: 4, left: 4, borderRadius: radius.md - 3, backgroundColor: colors.surface, ...shadow(1) },
  segmentText: { fontSize: 14, fontWeight: '700', color: colors.textMuted },
  segmentTextOn: { color: colors.text },

  search: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minHeight: TOUCH,
    paddingHorizontal: spacing.md - 2, borderRadius: radius.md, backgroundColor: colors.background,
    borderWidth: 1, borderColor: colors.border,
  },
  searchInput: { flex: 1, fontSize: 15, color: colors.text, paddingVertical: 10, minWidth: 0 },
  searchClear: { padding: 4 },

  empty: { alignItems: 'center', paddingVertical: spacing.xxl, paddingHorizontal: spacing.lg },
  emptyIcon: { width: 72, height: 72, borderRadius: 36, backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center', marginBottom: spacing.md },
  emptyTitle: { ...type.heading, color: colors.text, textAlign: 'center' },
  emptyText: { ...type.small, color: colors.textMuted, textAlign: 'center', marginTop: spacing.xs, maxWidth: 320 },

  skeletonWrap: { padding: spacing.md, gap: spacing.sm + 2 },
  skeletonCard: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.md - 4, padding: spacing.md,
    borderRadius: radius.lg, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border,
  },
  loading: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: spacing.xl, gap: spacing.md },
  loadingText: { ...type.small, color: colors.textMuted },

  notice: { flexDirection: 'row', gap: spacing.sm + 2, padding: spacing.md - 2, borderRadius: radius.md, alignItems: 'flex-start' },
  noticeTitle: { fontSize: 14, fontWeight: '800', marginBottom: 2 },
  noticeText: { ...type.small },
  noticeAction: { fontSize: 13, fontWeight: '800', paddingTop: 1 },

  divider: { height: StyleSheet.hairlineWidth, backgroundColor: colors.border },

  kv: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: spacing.sm, gap: spacing.md },
  kvLabel: { ...type.small, color: colors.textMuted, flexShrink: 1 },
  kvValue: { ...type.bodyStrong, color: colors.text, textAlign: 'right', flexShrink: 1 },
  kvStrong: { fontSize: 18, fontWeight: '800' },

  fabWrap: { position: 'absolute', right: spacing.md },
  fab: {
    height: 56, borderRadius: 28, paddingHorizontal: spacing.lg - 4,
    backgroundColor: colors.primary, flexDirection: 'row', alignItems: 'center', gap: spacing.sm,
  },
  fabText: { color: '#fff', fontSize: 15, fontWeight: '800' },
});

export const ui = { styles };
