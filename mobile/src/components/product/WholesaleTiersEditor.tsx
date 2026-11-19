import { Pressable, StyleSheet, Text, View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { TextInput } from 'react-native-paper';
import { colors, radius, spacing, type } from '../../theme/colors';
import { MAX_WHOLESALE_TIERS, type WholesaleDiscountType } from '../../utils/pricing';
import { addTier, convertTiers, type TierCheck, type TierDraft } from '../../utils/wholesaleTiers';
import { formatMoney } from '../../utils/format';
import { tap } from '../../utils/haptics';
import { Button, Segmented } from '../ui/kit';

type Props = {
  salePrice: string;
  tiers: TierDraft[];
  type: WholesaleDiscountType;
  checks: TierCheck[];
  onChange: (tiers: TierDraft[]) => void;
  onTypeChange: (type: WholesaleDiscountType) => void;
};

/** Jusqu'à 5 prix de gros dégressifs : « dès 2 → -5 % », « dès 5 → -10 % »… */
export default function WholesaleTiersEditor({ salePrice, tiers, type, checks, onChange, onTypeChange }: Props) {
  const retail = Number(salePrice || 0);
  const valid = tiers
    .map((t, i) => ({ qty: Number(t.min_qty), price: checks[i]?.price, error: checks[i]?.error }))
    .filter((t) => t.qty && t.price && !t.error)
    .sort((a, b) => a.qty - b.qty);

  const update = (key: string, patch: Partial<TierDraft>) =>
    onChange(tiers.map((t) => (t.key === key ? { ...t, ...patch } : t)));

  const changeType = (next: WholesaleDiscountType) => {
    if (next === type) return;
    onChange(convertTiers(tiers, checks, next, salePrice));
    onTypeChange(next);
  };

  return (
    <View>
      <Text style={styles.intro} maxFontSizeMultiplier={1.5}>
        Plus le client achète, moins il paie l’unité. Le bon prix s’applique tout seul en caisse et sur la boutique.
      </Text>
      <Segmented
        value={type}
        onChange={changeType}
        options={[
          { value: 'percent', label: 'Remise %' },
          { value: 'amount', label: 'Remise F' },
          { value: 'price', label: 'Prix fixe' },
        ]}
        style={{ marginBottom: spacing.md }}
      />

      {tiers.map((tier, index) => {
        const check = checks[index];
        const pct = check?.price && retail > check.price ? Math.round((1 - check.price / retail) * 100) : 0;
        const helper = check?.error
          ? check.error
          : check?.price
            ? `= ${formatMoney(check.price)} / pièce${type !== 'percent' && pct ? ` (-${pct} %)` : ''}`
            : ' ';
        return (
          <View key={tier.key} style={[styles.tier, check?.error ? styles.tierError : null]}>
            <View style={styles.tierNum} accessibilityElementsHidden importantForAccessibility="no">
              <Text style={styles.tierNumText}>{index + 1}</Text>
            </View>
            <TextInput
              mode="outlined"
              dense
              label="Dès"
              keyboardType="number-pad"
              value={tier.min_qty}
              onChangeText={(v) => update(tier.key, { min_qty: v.replace(/[^0-9]/g, '') })}
              right={<TextInput.Affix text="pcs" />}
              style={styles.qty}
              outlineStyle={styles.outline}
              accessibilityLabel={`Palier ${index + 1}, quantité minimum`}
              maxFontSizeMultiplier={1.3}
            />
            <View style={{ flex: 1, minWidth: 0 }}>
              <TextInput
                mode="outlined"
                dense
                label={type === 'percent' ? 'Remise' : type === 'amount' ? 'Remise / pc' : 'Prix / pc'}
                keyboardType="decimal-pad"
                value={tier.value}
                onChangeText={(v) => update(tier.key, { value: v.replace(',', '.') })}
                right={<TextInput.Affix text={type === 'percent' ? '%' : 'F'} />}
                error={Boolean(check?.error)}
                style={styles.input}
                outlineStyle={styles.outline}
                accessibilityLabel={`Palier ${index + 1}, ${type === 'percent' ? 'remise en pourcentage' : type === 'amount' ? 'remise en francs par pièce' : 'prix par pièce'}`}
                accessibilityHint={helper.trim() || undefined}
                maxFontSizeMultiplier={1.3}
              />
              <Text
                style={[styles.helper, check?.error ? { color: colors.error } : null]}
                numberOfLines={1}
                maxFontSizeMultiplier={1.3}
              >
                {helper}
              </Text>
            </View>
            <Pressable
              onPress={() => { tap(); onChange(tiers.filter((t) => t.key !== tier.key)); }}
              accessibilityRole="button"
              accessibilityLabel={`Supprimer le palier ${index + 1}`}
              hitSlop={6}
              style={styles.remove}
            >
              <MaterialCommunityIcons name="trash-can-outline" size={20} color={colors.textMuted} />
            </Pressable>
          </View>
        );
      })}

      {tiers.length < MAX_WHOLESALE_TIERS ? (
        <Button
          variant="outline"
          icon="plus"
          size="sm"
          label={`${tiers.length ? 'Ajouter un palier' : 'Ajouter un prix de gros'}  ${tiers.length}/${MAX_WHOLESALE_TIERS}`}
          onPress={() => onChange(addTier(tiers))}
          style={{ alignSelf: 'flex-start', borderStyle: 'dashed' }}
        />
      ) : null}

      {valid.length > 0 && retail > 0 ? (
        <View style={styles.ladder} accessible accessibilityLabel={`Échelle des prix : 1 pièce ${formatMoney(retail)}, ${valid.map((t) => `dès ${t.qty} ${formatMoney(t.price)}`).join(', ')}`}>
          {[{ qty: 1, price: retail }, ...valid].map((t, i) => (
            <View key={t.qty} style={[styles.step, i > 0 && styles.stepOn]}>
              <Text style={styles.stepQty}>{i === 0 ? '1 pièce' : `Dès ${t.qty}`}</Text>
              <Text style={[styles.stepPrice, i > 0 && { color: colors.success }]}>{formatMoney(t.price)}</Text>
            </View>
          ))}
        </View>
      ) : tiers.length === 0 ? (
        <Text style={styles.example}>Exemple : 1 000 F l’unité → -5 % dès 2, -10 % dès 5, -15 % dès 10.</Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  intro: { ...type.small, color: colors.textMuted, marginBottom: spacing.md },
  tier: {
    flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm, padding: spacing.sm + 2,
    borderRadius: radius.md, backgroundColor: colors.surfaceAlt, marginBottom: spacing.sm,
  },
  tierError: { backgroundColor: colors.errorSoft },
  tierNum: {
    width: 24, height: 24, borderRadius: 12, marginTop: 14, backgroundColor: colors.primary,
    alignItems: 'center', justifyContent: 'center',
  },
  tierNumText: { color: '#fff', fontSize: 12, fontWeight: '800' },
  qty: { width: 104, backgroundColor: colors.surface },
  input: { backgroundColor: colors.surface },
  outline: { borderRadius: radius.sm + 2 },
  helper: { fontSize: 12, fontWeight: '700', color: colors.success, marginTop: 3, marginLeft: 2 },
  remove: { width: 40, height: 44, marginTop: 4, alignItems: 'center', justifyContent: 'center' },
  ladder: {
    flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginTop: spacing.md,
    padding: spacing.sm + 2, borderRadius: radius.md, backgroundColor: colors.successSoft,
  },
  step: {
    minWidth: 76, paddingVertical: 6, paddingHorizontal: 10, borderRadius: radius.sm,
    backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, alignItems: 'center',
  },
  stepOn: { borderColor: `${colors.success}55` },
  stepQty: { fontSize: 11, fontWeight: '700', color: colors.textMuted },
  stepPrice: { fontSize: 14, fontWeight: '800', color: colors.text },
  example: { ...type.small, color: colors.textMuted, marginTop: spacing.md },
});
