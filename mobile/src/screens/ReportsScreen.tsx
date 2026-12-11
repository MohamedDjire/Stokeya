import { useCallback, useEffect, useState } from 'react';
import { Platform, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { AppStackParamList } from '../navigation/types';
import { BarChart, LineChart, PieChart } from 'react-native-chart-kit';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import Page, { PageHeader } from '../components/ui/Page';
import PickerField from '../components/ui/PickerField';
import Sheet from '../components/ui/Sheet';
import { Card, ListItem, LoadingView, Notice, SectionHeader, Segmented, StatTile } from '../components/ui/kit';
import {
  exportAnalyticsExcel,
  fetchAnalytics,
  fetchAnalyticsFilters,
  type Analytics,
  type AnalyticsFilters,
} from '../api/reports';
import { colors, radius, spacing, type } from '../theme/colors';
import { Alert } from '../utils/alert';
import { formatMoney, formatMoneyCompact, formatNumber } from '../utils/format';
import { useResponsive } from '../hooks/useResponsive';

const PIE_COLORS = ['#0D9488', '#1D4ED8', '#F59E0B', '#7C3AED', '#16A34A', '#DC2626'];

const chartConfig = {
  backgroundGradientFrom: colors.surface,
  backgroundGradientTo: colors.surface,
  decimalPlaces: 0,
  color: (o = 1) => `rgba(13, 148, 136, ${o})`,
  labelColor: () => colors.textMuted,
  propsForDots: { r: '0' },
  propsForBackgroundLines: { stroke: colors.border, strokeDasharray: '4' },
  fillShadowGradientFrom: colors.primary,
  fillShadowGradientFromOpacity: 0.2,
  fillShadowGradientTo: colors.primary,
  fillShadowGradientToOpacity: 0,
};

function compact(n: number) {
  if (Math.abs(n) >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (Math.abs(n) >= 1_000) return `${Math.round(n / 1000)}k`;
  return `${Math.round(n)}`;
}

function thinLabels(labels: string[], keep = 6) {
  if (labels.length <= keep) return labels;
  const step = Math.ceil(labels.length / keep);
  return labels.map((l, i) => (i % step === 0 ? l : ''));
}

type Period = 'week' | 'month' | 'year';

export default function ReportsScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<AppStackParamList>>();
  const { contentWidth } = useResponsive();
  const chartWidth = contentWidth - spacing.md * 4;
  const [period, setPeriod] = useState<Period>('month');
  const [data, setData] = useState<Analytics | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [failed, setFailed] = useState(false);
  const [filters, setFilters] = useState<AnalyticsFilters>({ branches: [], sellers: [] });
  const [branch, setBranch] = useState<number | null>(null);
  const [seller, setSeller] = useState<number | null>(null);
  const [exportOpen, setExportOpen] = useState(false);
  const [exporting, setExporting] = useState<null | 'pdf' | 'xlsx'>(null);

  useEffect(() => { fetchAnalyticsFilters().then(setFilters).catch(() => undefined); }, []);

  const load = useCallback(() => {
    fetchAnalytics(period, { branch, seller })
      .then((d) => { setData(d); setFailed(false); })
      .catch(() => setFailed(true))
      .finally(() => { setLoading(false); setRefreshing(false); });
  }, [period, branch, seller]);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  const branchName = branch ? filters.branches.find((b) => b.id === branch)?.name : 'Toutes boutiques';
  const sellerName = seller ? filters.sellers.find((s) => s.id === seller)?.name : 'Tous vendeurs';

  const exportExcel = async () => {
    setExporting('xlsx');
    try {
      await exportAnalyticsExcel({ period, branch, seller });
      setExportOpen(false);
    } catch {
      Alert.alert('Export', 'Impossible de générer le fichier Excel.');
    } finally {
      setExporting(null);
    }
  };

  const exportPdf = async () => {
    if (!data) return;
    setExporting('pdf');
    try {
      const html = buildReportHtml(data, { branchName, sellerName });
      if (Platform.OS === 'web') {
        await Print.printAsync({ html });
      } else {
        const { uri } = await Print.printToFileAsync({ html });
        if (await Sharing.isAvailableAsync()) await Sharing.shareAsync(uri, { mimeType: 'application/pdf', dialogTitle: 'Rapport Stokeya', UTI: 'com.adobe.pdf' });
      }
      setExportOpen(false);
    } catch {
      Alert.alert('Export', 'Impossible de générer le PDF.');
    } finally {
      setExporting(null);
    }
  };

  const changePeriod = (p: Period) => { setLoading(true); setPeriod(p); };
  const trendData = data?.sales_trend.revenue.length ? data.sales_trend.revenue : [0];
  const profit = data ? data.revenue_vs_expenses.profit.reduce((s, v) => s + Number(v || 0), 0) : 0;
  const pieData = (data?.payment_methods || []).map((p, i) => ({
    name: p.label, amount: p.total, color: PIE_COLORS[i % PIE_COLORS.length], legendFontColor: colors.text, legendFontSize: 12,
  }));

  return (
    <Page
      refreshing={refreshing}
      onRefresh={() => { setRefreshing(true); load(); }}
      header={(
        <PageHeader
          title="Rapports"
          subtitle={`${branchName} · ${sellerName}`}
          actions={[{ icon: 'download', label: 'Exporter le rapport', onPress: () => setExportOpen(true), disabled: !data }]}
        >
          <Segmented
            value={period}
            onChange={changePeriod}
            options={[{ value: 'week', label: '7 jours' }, { value: 'month', label: '30 jours' }, { value: 'year', label: 'Année' }]}
          />
        </PageHeader>
      )}
    >
      {(filters.branches.length > 1 || filters.sellers.length > 1) ? (
        <View style={styles.filters}>
          {filters.branches.length > 1 ? (
            <View style={{ flex: 1, minWidth: 160 }}>
              <PickerField label="Boutique" icon="storefront-outline" allowClear placeholder="Toutes" value={branch} onChange={(v) => { setLoading(true); setBranch(v as number | null); }} options={filters.branches.map((b) => ({ value: b.id, label: b.name }))} />
            </View>
          ) : null}
          {filters.sellers.length > 1 ? (
            <View style={{ flex: 1, minWidth: 160 }}>
              <PickerField label="Vendeur" icon="account-outline" allowClear placeholder="Tous" value={seller} onChange={(v) => { setLoading(true); setSeller(v as number | null); }} options={filters.sellers.map((s) => ({ value: s.id, label: s.name }))} />
            </View>
          ) : null}
        </View>
      ) : null}

      <ListItem
        icon="receipt-text-outline"
        iconColor="#EF6C00"
        title="Historique des ventes"
        subtitle="Toutes les ventes : caisse et boutique en ligne"
        onPress={() => navigation.navigate('SalesHistory')}
        style={styles.historyLink}
      />

      {failed && !data ? <Notice tone="warning" message="Statistiques indisponibles. Vérifiez votre connexion puis tirez pour réessayer." /> : null}

      {loading || !data ? (failed ? null : <LoadingView label="Calcul des statistiques…" />) : (
        <>
          <View style={styles.kpis}>
            <StatTile label="Chiffre d’affaires" value={formatMoneyCompact(data.kpis.revenue)} icon="cash-multiple" hint={`${data.kpis.revenue_growth >= 0 ? '▲' : '▼'} ${Math.abs(data.kpis.revenue_growth)} %`} color={data.kpis.revenue_growth >= 0 ? colors.success : colors.error} style={styles.kpi} />
            <StatTile label="Ventes" value={formatNumber(data.kpis.sales_count)} icon="receipt-text-outline" hint={`${data.kpis.sales_growth >= 0 ? '▲' : '▼'} ${Math.abs(data.kpis.sales_growth)} %`} color={data.kpis.sales_growth >= 0 ? colors.success : colors.error} style={styles.kpi} />
            <StatTile label="Panier moyen" value={formatMoneyCompact(data.kpis.average_basket)} icon="basket-outline" color={colors.info} style={styles.kpi} />
            <StatTile label="Bénéfice (6 mois)" value={formatMoneyCompact(profit)} icon="trending-up" color={profit >= 0 ? colors.success : colors.error} style={styles.kpi} />
          </View>
          {data.low_stock_count > 0 ? <View style={{ marginTop: spacing.md }}><Notice tone="warning" message={`${data.low_stock_count} produit(s) en stock faible.`} /></View> : null}

          <SectionHeader title="Chiffre d’affaires" />
          <Card>
            <LineChart
              data={{ labels: thinLabels(data.sales_trend.labels), datasets: [{ data: trendData }] }}
              width={chartWidth}
              height={210}
              chartConfig={chartConfig}
              withInnerLines
              withOuterLines={false}
              bezier
              fromZero
              formatYLabel={(y) => compact(Number(y))}
              style={styles.chart}
            />
          </Card>

          <SectionHeader title="Recettes et dépenses · 6 mois" />
          <Card>
            <LineChart
              data={{
                labels: data.revenue_vs_expenses.labels,
                datasets: [
                  { data: data.revenue_vs_expenses.revenue.length ? data.revenue_vs_expenses.revenue : [0], color: (o = 1) => `rgba(15, 118, 110, ${o})` },
                  { data: data.revenue_vs_expenses.expenses.length ? data.revenue_vs_expenses.expenses : [0], color: (o = 1) => `rgba(198, 40, 40, ${o})` },
                ],
                legend: ['Recettes', 'Dépenses'],
              }}
              width={chartWidth}
              height={220}
              chartConfig={{ ...chartConfig, fillShadowGradientFromOpacity: 0 }}
              bezier
              fromZero
              withOuterLines={false}
              formatYLabel={(y) => compact(Number(y))}
              style={styles.chart}
            />
          </Card>

          {pieData.length ? (
            <>
              <SectionHeader title="Modes de paiement" />
              <Card>
                <PieChart data={pieData} width={chartWidth} height={190} chartConfig={chartConfig} accessor="amount" backgroundColor="transparent" paddingLeft="4" absolute />
              </Card>
            </>
          ) : null}

          {data.category_breakdown.length ? (
            <>
              <SectionHeader title="Par catégorie" />
              <Card>
                <BarChart
                  data={{ labels: data.category_breakdown.map((c) => c.name.slice(0, 9)), datasets: [{ data: data.category_breakdown.map((c) => c.revenue) }] }}
                  width={chartWidth}
                  height={220}
                  chartConfig={{ ...chartConfig, formatYLabel: (y: string) => compact(Number(y)) }}
                  fromZero
                  yAxisLabel=""
                  yAxisSuffix=""
                  withInnerLines={false}
                  style={styles.chart}
                  verticalLabelRotation={20}
                />
              </Card>
            </>
          ) : null}

          <SectionHeader title="Meilleures ventes" />
          <Card>
            {data.top_products.length === 0 ? (
              <Text style={styles.muted}>Aucune vente sur la période.</Text>
            ) : data.top_products.map((p, i) => {
              const max = data.top_products[0].revenue || 1;
              return (
                <View key={p.id} style={styles.top} accessible accessibilityLabel={`${i + 1}. ${p.name}, ${formatMoney(p.revenue)}, ${p.quantity} vendus`}>
                  <View style={styles.topHead}>
                    <Text style={styles.topName} numberOfLines={1}>{i + 1}. {p.name}</Text>
                    <Text style={styles.topValue}>{formatMoney(p.revenue)}</Text>
                  </View>
                  <View style={styles.track}><View style={[styles.fill, { width: `${(p.revenue / max) * 100}%` }]} /></View>
                  <Text style={styles.muted}>{formatNumber(p.quantity)} vendu(s)</Text>
                </View>
              );
            })}
          </Card>
        </>
      )}

      <Sheet visible={exportOpen} title="Exporter le rapport" subtitle={`${branchName} · ${sellerName}`} onClose={() => setExportOpen(false)}>
        <ListItem icon="file-pdf-box" iconColor={colors.error} title={Platform.OS === 'web' ? 'Imprimer / PDF' : 'Rapport PDF'} subtitle="Mise en page prête à partager" onPress={() => void exportPdf()} right={exporting === 'pdf' ? <Text style={styles.muted}>…</Text> : undefined} />
        <ListItem icon="microsoft-excel" iconColor="#1D6F42" title="Fichier Excel" subtitle="Toutes les données, pour votre comptable" onPress={() => void exportExcel()} right={exporting === 'xlsx' ? <Text style={styles.muted}>…</Text> : undefined} />
      </Sheet>
    </Page>
  );
}

function buildReportHtml(d: Analytics, ctx: { branchName?: string; sellerName?: string }) {
  const periodLabel = d.period === 'week' ? '7 derniers jours' : d.period === 'year' ? 'Année en cours' : '30 derniers jours';
  const row = (cells: (string | number)[], tag = 'td') =>
    `<tr>${cells.map((c) => `<${tag}>${c}</${tag}>`).join('')}</tr>`;
  const money = (n: number) => `${Number(n).toLocaleString('fr-FR')} XOF`;

  const trendRows = d.sales_trend.labels
    .map((l, i) => row([l, money(d.sales_trend.revenue[i]), d.sales_trend.counts[i]]))
    .join('');
  const reRows = d.revenue_vs_expenses.labels
    .map((l, i) => row([l, money(d.revenue_vs_expenses.revenue[i]), money(d.revenue_vs_expenses.expenses[i]), money(d.revenue_vs_expenses.profit[i])]))
    .join('');
  const topRows = d.top_products.map((p) => row([p.name, p.quantity, money(p.revenue)])).join('');
  const payRows = d.payment_methods.map((p) => row([p.label, money(p.total), p.count])).join('');
  const catRows = d.category_breakdown.map((c) => row([c.name, money(c.revenue)])).join('');

  return `
  <html><head><meta charset="utf-8" /><style>
    body { font-family: -apple-system, Roboto, sans-serif; color: #1A1A2E; padding: 24px; }
    h1 { color: #0D9488; margin-bottom: 4px; }
    .meta { color: #6B7280; font-size: 12px; margin-bottom: 16px; }
    h2 { color: #0D9488; font-size: 15px; margin-top: 24px; border-bottom: 2px solid #E5E7EB; padding-bottom: 4px; }
    table { width: 100%; border-collapse: collapse; margin-top: 8px; font-size: 12px; }
    th { background: #0D9488; color: #fff; padding: 6px; text-align: left; }
    td { padding: 6px; border-bottom: 1px solid #E5E7EB; }
    .kpis { display: flex; flex-wrap: wrap; gap: 12px; margin-top: 12px; }
    .kpi { flex: 1; min-width: 130px; background: #F0F4F8; border-radius: 8px; padding: 12px; }
    .kpi .v { font-size: 18px; font-weight: 700; }
    .kpi .l { color: #6B7280; font-size: 11px; }
  </style></head><body>
    <h1>Rapport statistique — Stokeya</h1>
    <div class="meta">Période : ${periodLabel} · Boutique : ${ctx.branchName || 'Toutes'} · Vendeur : ${ctx.sellerName || 'Tous'}</div>
    <div class="kpis">
      <div class="kpi"><div class="l">Chiffre d'affaires</div><div class="v">${money(d.kpis.revenue)}</div><div class="l">${d.kpis.revenue_growth >= 0 ? '▲' : '▼'} ${Math.abs(d.kpis.revenue_growth)}%</div></div>
      <div class="kpi"><div class="l">Ventes</div><div class="v">${d.kpis.sales_count}</div><div class="l">${d.kpis.sales_growth >= 0 ? '▲' : '▼'} ${Math.abs(d.kpis.sales_growth)}%</div></div>
      <div class="kpi"><div class="l">Panier moyen</div><div class="v">${money(d.kpis.average_basket)}</div></div>
      <div class="kpi"><div class="l">Produits actifs</div><div class="v">${d.kpis.active_products}</div></div>
    </div>
    <h2>Évolution du chiffre d'affaires</h2>
    <table>${row(['Période', 'CA', 'Nb ventes'], 'th')}${trendRows}</table>
    <h2>Recettes vs Dépenses (6 mois)</h2>
    <table>${row(['Mois', 'Recettes', 'Dépenses', 'Bénéfice'], 'th')}${reRows}</table>
    <h2>Top produits</h2>
    <table>${row(['Produit', 'Qté', 'CA'], 'th')}${topRows || row(['Aucune vente', '', ''])}</table>
    <h2>Modes de paiement</h2>
    <table>${row(['Mode', 'Montant', 'Nb'], 'th')}${payRows || row(['—', '', ''])}</table>
    <h2>CA par catégorie</h2>
    <table>${row(['Catégorie', 'CA'], 'th')}${catRows || row(['—', ''])}</table>
  </body></html>`;
}

const styles = StyleSheet.create({
  historyLink: { marginBottom: spacing.md, borderRadius: radius.md, backgroundColor: colors.surface },
  filters: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  kpis: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  kpi: { flexBasis: '46%', flexGrow: 1, minWidth: 140 },
  chart: { marginLeft: -spacing.md, borderRadius: radius.md },
  muted: { ...type.small, color: colors.textMuted },
  top: { marginBottom: spacing.md },
  topHead: { flexDirection: 'row', justifyContent: 'space-between', gap: spacing.sm, marginBottom: 6 },
  topName: { flex: 1, ...type.bodyStrong, color: colors.text },
  topValue: { ...type.bodyStrong, color: colors.text },
  track: { height: 8, borderRadius: 4, backgroundColor: colors.secondarySoft, overflow: 'hidden', marginBottom: 4 },
  fill: { height: '100%', borderRadius: 4, backgroundColor: colors.primary },
});
