import { useCallback, useEffect, useMemo, useState } from 'react';
import { FlatList, RefreshControl, StyleSheet, Text, View } from 'react-native';
import Page, { PageHeader } from '../components/ui/Page';
import { Button, Chip, ChipRow, EmptyState, Fab, ListItem, LoadingView, Notice } from '../components/ui/kit';
import { Field } from '../components/ui/forms';
import Sheet from '../components/ui/Sheet';
import { createExpense, createExpenseCategory, fetchExpenseCategories, fetchExpenses, type Expense, type ExpenseCategory } from '../api/expenses';
import { getApiErrorMessage } from '../api/errors';
import { colors, radius, shadow, spacing, type } from '../theme/colors';
import { formatDate, formatMoney } from '../utils/format';
import { success as hapticSuccess } from '../utils/haptics';
import { assertWritable } from '../subscription/lock';

const SUGGESTED = ['Loyer', 'Transport', 'Salaires', 'Électricité', 'Internet', 'Marketing'];

export default function ExpensesScreen() {
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [categories, setCategories] = useState<ExpenseCategory[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [open, setOpen] = useState(false);
  const [amount, setAmount] = useState('');
  const [description, setDescription] = useState('');
  const [categoryName, setCategoryName] = useState('');
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const [e, c] = await Promise.all([fetchExpenses(), fetchExpenseCategories()]);
      setExpenses(e);
      setCategories(c);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  const month = new Date().toISOString().slice(0, 7);
  const monthTotal = useMemo(
    () => expenses.filter((e) => e.date?.startsWith(month)).reduce((s, e) => s + Number(e.amount || 0), 0),
    [expenses, month],
  );
  const categoryChoices = useMemo(() => {
    const names = new Set(categories.map((c) => c.name));
    SUGGESTED.forEach((s) => names.add(s));
    return Array.from(names);
  }, [categories]);

  const start = () => {
    if (!assertWritable()) return;
    setAmount('');
    setDescription('');
    setCategoryName(categories[0]?.name || '');
    setDate(new Date().toISOString().slice(0, 10));
    setError(null);
    setOpen(true);
  };

  const save = async () => {
    if (!Number(amount)) return setError('Indiquez le montant.');
    if (!description.trim()) return setError('Décrivez la dépense.');
    setSaving(true);
    setError(null);
    try {
      const name = categoryName.trim() || 'Général';
      let category = categories.find((c) => c.name.toLowerCase() === name.toLowerCase());
      if (!category) category = await createExpenseCategory(name);
      await createExpense({ category: category.id, amount, description: description.trim(), date });
      hapticSuccess();
      setOpen(false);
      await load();
    } catch (err) {
      setError(getApiErrorMessage(err, 'Enregistrement impossible.'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Page scroll={false} header={<PageHeader title="Dépenses" subtitle="Charges et frais de l’entreprise" />}>
      {loading ? <LoadingView /> : (
        <FlatList
          data={expenses}
          keyExtractor={(i) => String(i.id)}
          contentContainerStyle={styles.list}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); void load(); }} tintColor={colors.primary} />}
          ItemSeparatorComponent={() => <View style={{ height: spacing.sm }} />}
          ListHeaderComponent={(
            <View style={[styles.total, shadow(1)]}>
              <Text style={styles.totalLabel}>Ce mois-ci</Text>
              <Text style={styles.totalValue}>{formatMoney(monthTotal)}</Text>
            </View>
          )}
          ListEmptyComponent={<EmptyState icon="cash-minus" title="Aucune dépense" message="Enregistrez vos charges pour connaître votre vrai bénéfice." action="Ajouter une dépense" onAction={start} />}
          renderItem={({ item }) => (
            <ListItem
              icon="cash-minus"
              iconColor={colors.error}
              title={item.description}
              subtitle={item.category_name}
              meta={formatDate(item.date)}
              right={<Text style={styles.amount}>−{formatMoney(item.amount)}</Text>}
              style={styles.item}
            />
          )}
        />
      )}
      <Fab label="Dépense" onPress={start} />

      <Sheet
        visible={open}
        title="Nouvelle dépense"
        onClose={() => setOpen(false)}
        footer={<Button label="Enregistrer" icon="check" onPress={() => void save()} loading={saving} style={{ flex: 1 }} />}
      >
        {error ? <View style={{ marginBottom: spacing.md }}><Notice tone="error" message={error} /></View> : null}
        <Field label="Montant" required keyboardType="number-pad" value={amount} onChangeText={(v) => setAmount(v.replace(/[^0-9.]/g, ''))} suffix="F" autoFocus />
        <Field label="Description" required value={description} onChangeText={setDescription} placeholder="Ex. Loyer de novembre" />
        <Text style={styles.label}>Catégorie</Text>
        <ChipRow style={{ marginBottom: spacing.md }}>
          {categoryChoices.map((c) => <Chip key={c} label={c} selected={categoryName === c} onPress={() => setCategoryName(c)} />)}
        </ChipRow>
        <Field label="Date" value={date} onChangeText={setDate} placeholder="AAAA-MM-JJ" helper="Format : année-mois-jour" />
      </Sheet>
    </Page>
  );
}

const styles = StyleSheet.create({
  list: { padding: spacing.md, paddingBottom: 110, flexGrow: 1 },
  total: { backgroundColor: colors.secondary, borderRadius: radius.xl, padding: spacing.lg, marginBottom: spacing.md },
  totalLabel: { ...type.caption, color: 'rgba(255,255,255,0.75)', textTransform: 'uppercase' },
  totalValue: { fontSize: 30, fontWeight: '800', color: '#fff', marginTop: 4 },
  item: { borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border },
  amount: { fontSize: 15, fontWeight: '800', color: colors.error },
  label: { ...type.caption, color: colors.textMuted, marginBottom: spacing.sm },
});
