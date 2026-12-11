import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import Page, { PageHeader } from '../components/ui/Page';
import { Button, Card, ListItem, Notice, SectionHeader, StatTile } from '../components/ui/kit';
import { downloadImportTemplate, importProducts, type ImportResult, type PickedFile } from '../api/products';
import { getApiErrorMessage } from '../api/errors';
import { cacheInvalidate } from '../api/cache';
import type { AppStackParamList } from '../navigation/types';
import { colors, radius, spacing, type } from '../theme/colors';
import { formatNumber } from '../utils/format';
import { success as hapticSuccess } from '../utils/haptics';

type Props = NativeStackScreenProps<AppStackParamList, 'ProductImport'>;

const STEPS = [
  { icon: 'download' as const, title: 'Téléchargez le modèle', text: 'Ou utilisez votre propre fichier Excel / CSV.' },
  { icon: 'table-edit' as const, title: 'Remplissez une ligne par produit', text: 'Nom et prix de vente suffisent.' },
  { icon: 'upload' as const, title: 'Importez le fichier', text: 'Les catégories et marques sont créées automatiquement.' },
];

export default function ProductImportScreen({ navigation }: Props) {
  const [file, setFile] = useState<PickedFile | null>(null);
  const [importing, setImporting] = useState(false);
  const [result, setResult] = useState<ImportResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [templateState, setTemplateState] = useState<'idle' | 'loading' | 'saved'>('idle');

  const getTemplate = async () => {
    setError(null);
    setTemplateState('loading');
    try {
      const res = await downloadImportTemplate();
      setTemplateState(res === 'cancelled' ? 'idle' : 'saved');
      if (res !== 'cancelled') hapticSuccess();
    } catch (err) {
      setTemplateState('idle');
      setError(getApiErrorMessage(err));
    }
  };

  const pick = async () => {
    const res = await DocumentPicker.getDocumentAsync({
      type: [
        'text/csv', 'text/comma-separated-values', 'application/vnd.ms-excel',
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'application/pdf', 'text/plain',
      ],
      copyToCacheDirectory: true,
    });
    if (res.canceled || !res.assets?.length) return;
    const a = res.assets[0];
    setFile({ uri: a.uri, name: a.name, mimeType: a.mimeType, file: (a as unknown as { file?: Blob }).file });
    setResult(null);
    setError(null);
  };

  const run = async () => {
    if (!file) return;
    setImporting(true);
    setError(null);
    try {
      const res = await importProducts(file);
      cacheInvalidate('products:');
      hapticSuccess();
      setResult(res);
    } catch (err) {
      setError(getApiErrorMessage(err, 'Import impossible. Vérifiez le format du fichier.'));
    } finally {
      setImporting(false);
    }
  };

  return (
    <Page
      header={<PageHeader title="Importer des produits" subtitle="Excel, CSV ou PDF" />}
      footer={!result ? (
        <Button label={importing ? 'Import en cours…' : 'Lancer l’import'} icon="database-import" onPress={() => void run()} loading={importing} disabled={!file} style={{ flex: 1 }} />
      ) : (
        <Button label="Voir mes produits" icon="package-variant" onPress={() => navigation.goBack()} style={{ flex: 1 }} />
      )}
    >
      {!result ? (
        <>
          <Card>
            {STEPS.map((s, i) => (
              <View key={s.title} style={[styles.step, i > 0 && styles.stepBorder]}>
                <View style={styles.stepNum}><Text style={styles.stepNumText}>{i + 1}</Text></View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.stepTitle}>{s.title}</Text>
                  <Text style={styles.stepText}>{s.text}</Text>
                </View>
                <MaterialCommunityIcons name={s.icon} size={22} color={colors.primary} />
              </View>
            ))}
            <Button label={templateState === 'saved' ? 'Modèle enregistré ✓' : 'Télécharger le modèle'} icon="file-download-outline" variant="secondary" loading={templateState === 'loading'} onPress={() => void getTemplate()} style={{ marginTop: spacing.md }} />
          </Card>

          <SectionHeader title="Votre fichier" />
          <Card onPress={() => void pick()} accessibilityLabel={file ? `Fichier ${file.name}. Changer` : 'Choisir un fichier'} style={[styles.drop, file && styles.dropOn]}>
            <MaterialCommunityIcons name={file ? 'file-check-outline' : 'file-upload-outline'} size={40} color={colors.primary} />
            <Text style={styles.dropTitle} numberOfLines={1}>{file ? file.name : 'Choisir un fichier'}</Text>
            <Text style={styles.dropText}>{file ? 'Touchez pour changer' : 'CSV, Excel (.xlsx) ou PDF avec un tableau'}</Text>
          </Card>
          {error ? <View style={{ marginTop: spacing.md }}><Notice tone="error" message={error} /></View> : null}

          <SectionHeader title="Colonnes reconnues" />
          <Text style={styles.cols}>
            <Text style={styles.colsStrong}>nom</Text> et <Text style={styles.colsStrong}>prix_vente</Text> (obligatoires), prix_achat, sku, description, categorie, marque, unite, tva, stock_min, code_barres, stock, prix_gros.
          </Text>
        </>
      ) : (
        <>
          <View style={styles.success}>
            <MaterialCommunityIcons name="check-decagram" size={48} color={colors.success} />
            <Text style={styles.successTitle}>{formatNumber(result.created)} produit(s) importé(s)</Text>
            <Text style={styles.stepText}>{formatNumber(result.total_rows)} ligne(s) lue(s)</Text>
          </View>
          <View style={styles.kpis}>
            <StatTile label="Créés" value={formatNumber(result.created)} icon="plus-circle-outline" color={colors.success} style={styles.kpi} />
            <StatTile label="Ignorés" value={formatNumber(result.skipped)} icon="skip-next-circle-outline" color={colors.warning} style={styles.kpi} />
          </View>
          {result.errors.length ? (
            <>
              <SectionHeader title={`À vérifier (${result.errors.length})`} />
              <View style={styles.group}>
                {result.errors.slice(0, 50).map((e, i) => <ListItem key={i} icon="alert-circle-outline" iconColor={colors.warning} title={e} />)}
              </View>
            </>
          ) : null}
          <Button label="Importer un autre fichier" variant="ghost" icon="refresh" onPress={() => { setResult(null); setFile(null); }} style={{ marginTop: spacing.md }} />
        </>
      )}
    </Page>
  );
}

const styles = StyleSheet.create({
  step: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: spacing.sm + 2 },
  stepBorder: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  stepNum: { width: 28, height: 28, borderRadius: 14, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center' },
  stepNumText: { color: '#fff', fontWeight: '800' },
  stepTitle: { ...type.bodyStrong, color: colors.text },
  stepText: { ...type.small, color: colors.textMuted },
  drop: { alignItems: 'center', gap: spacing.xs, paddingVertical: spacing.xl, borderStyle: 'dashed', borderWidth: 2, borderColor: `${colors.primary}55` },
  dropOn: { backgroundColor: colors.primarySoft, borderStyle: 'solid' },
  dropTitle: { ...type.heading, color: colors.text, marginTop: spacing.sm, maxWidth: '90%' },
  dropText: { ...type.small, color: colors.textMuted },
  cols: { ...type.small, color: colors.textMuted, lineHeight: 20 },
  colsStrong: { fontWeight: '800', color: colors.text },
  success: { alignItems: 'center', padding: spacing.lg, gap: spacing.xs },
  successTitle: { ...type.title, color: colors.text, textAlign: 'center' },
  kpis: { flexDirection: 'row', gap: spacing.sm },
  kpi: { flex: 1 },
  group: { borderRadius: radius.lg, overflow: 'hidden', borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
});
