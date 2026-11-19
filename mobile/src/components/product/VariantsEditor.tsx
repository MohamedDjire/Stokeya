import { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput as RNTextInput, View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import type { ProductAttribute } from '../../api/auth';
import { colors, radius, spacing, type } from '../../theme/colors';
import { tap } from '../../utils/haptics';
import { Chip, ChipRow } from '../ui/kit';

export type VariantDraft = { key: string; name: string; values: string[]; input: string };

const PRESETS: Array<{ name: string; values: string[] }> = [
  { name: 'Tailles', values: ['S', 'M', 'L', 'XL'] },
  { name: 'Couleurs', values: [] },
  { name: 'Pointures', values: ['39', '40', '41', '42', '43'] },
  { name: 'Contenance', values: [] },
];

let seq = 0;
const newKey = () => `variant-${(seq += 1)}`;

export function variantsFromApi(attrs?: ProductAttribute[] | null): VariantDraft[] {
  return (attrs || []).map((a) => ({ key: newKey(), name: a.name || '', values: [...(a.values || [])], input: '' }));
}

const split = (text: string) => text.split(/[,;|]/).map((v) => v.trim()).filter(Boolean);

export function variantsToApi(drafts: VariantDraft[]): ProductAttribute[] {
  return drafts
    .map((d) => ({ name: d.name.trim(), values: Array.from(new Set([...d.values, ...split(d.input)])) }))
    .filter((a) => a.name && a.values.length > 0);
}

/** Variantes boutique (tailles, couleurs, pointures…) — le client choisit sur la fiche produit. */
export default function VariantsEditor({ value, onChange }: { value: VariantDraft[]; onChange: (v: VariantDraft[]) => void }) {
  const update = (key: string, patch: Partial<VariantDraft>) =>
    onChange(value.map((v) => (v.key === key ? { ...v, ...patch } : v)));

  const commit = (key: string) => {
    const draft = value.find((v) => v.key === key);
    if (!draft) return;
    const extra = split(draft.input);
    if (!extra.length) return;
    update(key, { values: Array.from(new Set([...draft.values, ...extra])), input: '' });
  };

  const presets = PRESETS.filter((p) => !value.some((v) => v.name.toLowerCase() === p.name.toLowerCase()));

  return (
    <View>
      {value.map((draft) => (
        <View key={draft.key} style={styles.block}>
          <View style={styles.head}>
            <RNTextInput
              value={draft.name}
              onChangeText={(t) => update(draft.key, { name: t })}
              placeholder="Nom (ex. Couleurs)"
              placeholderTextColor={colors.textSubtle}
              style={styles.name}
              accessibilityLabel="Nom de la variante"
              maxFontSizeMultiplier={1.4}
            />
            <Pressable
              onPress={() => { tap(); onChange(value.filter((v) => v.key !== draft.key)); }}
              accessibilityRole="button"
              accessibilityLabel={`Supprimer la variante ${draft.name || ''}`}
              hitSlop={8}
              style={styles.iconBtn}
            >
              <MaterialCommunityIcons name="trash-can-outline" size={20} color={colors.textMuted} />
            </Pressable>
          </View>
          {draft.values.length ? (
            <View style={styles.values}>
              {draft.values.map((v) => (
                <Pressable
                  key={v}
                  onPress={() => { tap(); update(draft.key, { values: draft.values.filter((x) => x !== v) }); }}
                  accessibilityRole="button"
                  accessibilityLabel={`${v}, toucher pour retirer`}
                  style={styles.value}
                >
                  <Text style={styles.valueText}>{v}</Text>
                  <MaterialCommunityIcons name="close" size={14} color={colors.textMuted} />
                </Pressable>
              ))}
            </View>
          ) : null}
          <ValueInput
            value={draft.input}
            onChange={(t) => {
              if (/[,;]$/.test(t)) {
                const extra = split(t);
                update(draft.key, { values: Array.from(new Set([...draft.values, ...extra])), input: '' });
              } else {
                update(draft.key, { input: t });
              }
            }}
            onSubmit={() => commit(draft.key)}
          />
        </View>
      ))}
      <Text style={styles.addLabel}>Ajouter une variante</Text>
      <ChipRow>
        {presets.map((p) => (
          <Chip
            key={p.name}
            icon="plus"
            label={p.name}
            onPress={() => onChange([...value, { key: newKey(), name: p.name, values: p.values, input: '' }])}
          />
        ))}
        <Chip icon="plus" label="Autre" onPress={() => onChange([...value, { key: newKey(), name: '', values: [], input: '' }])} />
      </ChipRow>
    </View>
  );
}

function ValueInput({ value, onChange, onSubmit }: { value: string; onChange: (v: string) => void; onSubmit: () => void }) {
  const [focused, setFocused] = useState(false);
  return (
    <View style={[styles.inputRow, focused && styles.inputFocused]}>
      <RNTextInput
        value={value}
        onChangeText={onChange}
        onSubmitEditing={onSubmit}
        onFocus={() => setFocused(true)}
        onBlur={() => { setFocused(false); onSubmit(); }}
        blurOnSubmit={false}
        returnKeyType="done"
        placeholder="Ajouter une valeur (ex. Rouge) puis Entrée"
        placeholderTextColor={colors.textSubtle}
        style={styles.input}
        accessibilityLabel="Ajouter une valeur"
        maxFontSizeMultiplier={1.4}
      />
      {value.trim() ? (
        <Pressable onPress={onSubmit} accessibilityRole="button" accessibilityLabel="Ajouter la valeur" hitSlop={8} style={styles.iconBtn}>
          <MaterialCommunityIcons name="plus-circle" size={24} color={colors.primary} />
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  block: { padding: spacing.sm + 4, borderRadius: radius.md, backgroundColor: colors.surfaceAlt, marginBottom: spacing.sm + 2, borderWidth: 1, borderColor: colors.border },
  head: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  name: { flex: 1, ...type.bodyStrong, color: colors.text, minHeight: 44, paddingHorizontal: 4 },
  iconBtn: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  values: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginVertical: spacing.sm },
  value: {
    flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: 34, paddingHorizontal: 12, borderRadius: radius.pill,
    backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border,
  },
  valueText: { fontSize: 13, fontWeight: '700', color: colors.text },
  inputRow: {
    flexDirection: 'row', alignItems: 'center', minHeight: 44, borderRadius: radius.sm + 2, paddingHorizontal: spacing.sm + 4,
    backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border,
  },
  inputFocused: { borderColor: colors.primary },
  input: { flex: 1, fontSize: 14, color: colors.text, paddingVertical: 8 },
  addLabel: { ...type.caption, color: colors.textMuted, marginBottom: spacing.sm, marginTop: spacing.xs },
});
