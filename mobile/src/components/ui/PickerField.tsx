import { useMemo, useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import Sheet from './Sheet';
import { EmptyState, ListItem, SearchField, type IconName } from './kit';
import { TOUCH, colors, radius, spacing, type } from '../../theme/colors';
import { tap } from '../../utils/haptics';

export type PickerOption<V> = { value: V; label: string; subtitle?: string; icon?: IconName; leading?: ReactNode };

/** Champ « liste déroulante » accessible : ouvre une feuille avec recherche si la liste est longue. */
export default function PickerField<V extends string | number>({
  label, value, options, onChange, placeholder = 'Choisir…', icon, error, searchable, allowClear, disabled,
}: {
  label: string;
  value: V | null | undefined;
  options: Array<PickerOption<V>>;
  onChange: (value: V | null) => void;
  placeholder?: string;
  icon?: IconName;
  error?: string | null;
  searchable?: boolean;
  allowClear?: boolean;
  disabled?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const selected = options.find((o) => o.value === value);
  const showSearch = searchable ?? options.length > 8;

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return options;
    return options.filter((o) => o.label.toLowerCase().includes(q) || o.subtitle?.toLowerCase().includes(q));
  }, [options, query]);

  return (
    <View style={styles.wrap}>
      <Pressable
        onPress={() => { if (!disabled) { tap(); setOpen(true); } }}
        accessibilityRole="button"
        accessibilityLabel={`${label} : ${selected ? selected.label : 'non choisi'}`}
        accessibilityHint="Ouvre la liste des choix"
        accessibilityState={{ disabled }}
        style={({ pressed }) => [styles.field, error ? styles.fieldError : null, pressed && styles.pressed, disabled && { opacity: 0.5 }]}
      >
        {selected?.leading ? selected.leading : icon ? <MaterialCommunityIcons name={icon} size={20} color={colors.textMuted} /> : null}
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={styles.label} maxFontSizeMultiplier={1.3}>{label}</Text>
          <Text style={[styles.value, !selected && styles.placeholder]} numberOfLines={1} maxFontSizeMultiplier={1.4}>
            {selected ? selected.label : placeholder}
          </Text>
        </View>
        <MaterialCommunityIcons name="chevron-down" size={22} color={colors.textMuted} />
      </Pressable>
      {error ? <Text style={styles.error}>{error}</Text> : null}

      <Sheet visible={open} title={label} onClose={() => { setOpen(false); setQuery(''); }}>
        {showSearch ? <SearchField value={query} onChangeText={setQuery} style={{ marginBottom: spacing.sm }} /> : null}
        {allowClear ? (
          <ListItem title="Aucun" icon="close-circle-outline" iconColor={colors.textMuted} chevron={false} onPress={() => { onChange(null); setOpen(false); }} />
        ) : null}
        {visible.map((o) => {
          const on = o.value === value;
          return (
            <ListItem
              key={String(o.value)}
              title={o.label}
              subtitle={o.subtitle}
              icon={o.icon}
              leading={o.leading}
              chevron={false}
              onPress={() => { onChange(o.value); setOpen(false); setQuery(''); }}
              right={on ? <MaterialCommunityIcons name="check-circle" size={22} color={colors.primary} /> : undefined}
              style={on ? { backgroundColor: colors.primarySoft } : undefined}
            />
          );
        })}
        {!visible.length ? <EmptyState compact icon="magnify" title="Aucun résultat" /> : null}
      </Sheet>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { marginBottom: spacing.sm + 4 },
  field: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.sm + 2, minHeight: TOUCH + 8, paddingHorizontal: spacing.md - 2,
    borderRadius: radius.md, borderWidth: 1, borderColor: colors.borderStrong, backgroundColor: colors.surface,
  },
  fieldError: { borderColor: colors.error },
  pressed: { backgroundColor: colors.surfaceAlt },
  label: { fontSize: 12, fontWeight: '600', color: colors.textMuted },
  value: { ...type.body, color: colors.text, marginTop: 1 },
  placeholder: { color: colors.textSubtle },
  error: { ...type.small, color: colors.error, marginTop: 4, marginLeft: 4 },
});
