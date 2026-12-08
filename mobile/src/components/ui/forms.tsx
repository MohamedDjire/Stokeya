import { useState, type ComponentProps, type ReactNode } from 'react';
import { Pressable, StyleSheet, Switch, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { HelperText, TextInput } from 'react-native-paper';
import { colors, radius, spacing, type } from '../../theme/colors';
import { tap } from '../../utils/haptics';
import type { IconName } from './kit';

type FieldProps = Omit<ComponentProps<typeof TextInput>, 'mode' | 'error'> & {
  error?: string | null;
  helper?: string | null;
  suffix?: string;
  required?: boolean;
  containerStyle?: StyleProp<ViewStyle>;
};

/** Champ de saisie standard (contour arrondi, aide et erreur lues par le lecteur d'écran). */
export function Field({ label, error, helper, suffix, required, containerStyle, style, ...rest }: FieldProps) {
  const text = typeof label === 'string' ? `${label}${required ? ' *' : ''}` : label;
  return (
    <View style={[styles.field, containerStyle]}>
      <TextInput
        mode="outlined"
        label={text}
        error={Boolean(error)}
        outlineStyle={styles.outline}
        style={[styles.input, style]}
        right={suffix ? <TextInput.Affix text={suffix} /> : rest.right}
        accessibilityLabel={typeof label === 'string' ? label : undefined}
        accessibilityHint={error || helper || undefined}
        maxFontSizeMultiplier={1.5}
        {...rest}
      />
      {error ? (
        <HelperText type="error" visible style={styles.helper}>{error}</HelperText>
      ) : helper ? (
        <HelperText type="info" visible style={styles.helper}>{helper}</HelperText>
      ) : null}
    </View>
  );
}

/** Ligne interrupteur : titre + description, toute la ligne est cliquable. */
export function SwitchRow({
  title, description, value, onValueChange, icon, leading, disabled,
}: { title: string; description?: string; value: boolean; onValueChange: (v: boolean) => void; icon?: IconName; leading?: ReactNode; disabled?: boolean }) {
  return (
    <Pressable
      onPress={() => { if (!disabled) { tap(); onValueChange(!value); } }}
      accessibilityRole="switch"
      accessibilityState={{ checked: value, disabled }}
      accessibilityLabel={title}
      accessibilityHint={description}
      style={({ pressed }) => [styles.switchRow, pressed && { opacity: 0.8 }, disabled && { opacity: 0.5 }]}
    >
      {leading ?? (icon ? <MaterialCommunityIcons name={icon} size={22} color={colors.primary} /> : null)}
      <View style={{ flex: 1 }}>
        <Text style={styles.switchTitle} maxFontSizeMultiplier={1.5}>{title}</Text>
        {description ? <Text style={styles.switchDesc} maxFontSizeMultiplier={1.5}>{description}</Text> : null}
      </View>
      <Switch
        value={value}
        onValueChange={(v) => { tap(); onValueChange(v); }}
        disabled={disabled}
        trackColor={{ true: colors.primary, false: colors.borderStrong }}
        thumbColor="#fff"
        importantForAccessibility="no"
        accessibilityElementsHidden
      />
    </Pressable>
  );
}

/** Bloc de formulaire repliable avec icône, titre et résumé. */
export function FormSection({
  title, summary, icon, children, defaultOpen = false, collapsible = true, style,
}: {
  title: string;
  summary?: string;
  icon?: IconName;
  children: ReactNode;
  defaultOpen?: boolean;
  collapsible?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const [open, setOpen] = useState(defaultOpen || !collapsible);
  return (
    <View style={[styles.section, style]}>
      <Pressable
        onPress={collapsible ? () => { tap(); setOpen((o) => !o); } : undefined}
        disabled={!collapsible}
        accessibilityRole={collapsible ? 'button' : 'header'}
        accessibilityState={collapsible ? { expanded: open } : undefined}
        accessibilityLabel={summary ? `${title}, ${summary}` : title}
        style={styles.sectionHead}
      >
        {icon ? (
          <View style={styles.sectionIcon}>
            <MaterialCommunityIcons name={icon} size={20} color={colors.primary} />
          </View>
        ) : null}
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={styles.sectionTitle} maxFontSizeMultiplier={1.4}>{title}</Text>
          {summary ? <Text style={styles.sectionSummary} numberOfLines={open ? 3 : 1} maxFontSizeMultiplier={1.4}>{summary}</Text> : null}
        </View>
        {collapsible ? (
          <MaterialCommunityIcons name={open ? 'chevron-up' : 'chevron-down'} size={24} color={colors.textMuted} />
        ) : null}
      </Pressable>
      {open ? <View style={styles.sectionBody}>{children}</View> : null}
    </View>
  );
}

/** Choix rapide parmi des puces (catégorie, marque, unité…) avec saisie libre. */
export function Row({ children, gap = spacing.sm + 2 }: { children: ReactNode; gap?: number }) {
  return <View style={[styles.row, { gap }]}>{children}</View>;
}

const styles = StyleSheet.create({
  field: { marginBottom: spacing.sm + 4 },
  input: { backgroundColor: colors.surface, fontSize: 15 },
  outline: { borderRadius: radius.md },
  helper: { paddingHorizontal: 4, marginTop: -2 },
  switchRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md - 4, minHeight: 56, paddingVertical: spacing.sm },
  switchTitle: { ...type.bodyStrong, color: colors.text },
  switchDesc: { ...type.small, color: colors.textMuted, marginTop: 1 },
  section: {
    backgroundColor: colors.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border,
    overflow: 'hidden', marginBottom: spacing.sm + 4,
  },
  sectionHead: { flexDirection: 'row', alignItems: 'center', gap: spacing.md - 4, padding: spacing.md, minHeight: 64 },
  sectionIcon: { width: 38, height: 38, borderRadius: radius.sm + 2, backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center' },
  sectionTitle: { ...type.heading, color: colors.text },
  sectionSummary: { ...type.small, color: colors.textMuted, marginTop: 1 },
  sectionBody: { paddingHorizontal: spacing.md, paddingBottom: spacing.md },
  row: { flexDirection: 'row' },
});
