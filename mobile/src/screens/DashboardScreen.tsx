import { useCallback, useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { LineChart } from 'react-native-chart-kit';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useFocusEffect, useNavigation, type CompositeNavigationProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { BottomTabNavigationProp } from '@react-navigation/bottom-tabs';
import Page, { PageHeader } from '../components/ui/Page';
import { Card, ListItem, LoadingView, Notice, PressableScale, SectionHeader, Segmented, StatTile, type IconName } from '../components/ui/kit';
import Svg, { Circle, Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import CountUp from '../components/ui/CountUp';
import CompanyAvatar from '../components/brand/CompanyAvatar';
import { AssistantGlyph } from '../components/brand/AssistantMark';
import OfflineBanner from '../components/OfflineBanner';
import PendingOrdersCard from '../orders/PendingOrdersCard';
import { useOrders } from '../orders/OrdersProvider';
import FadeIn from '../components/ui/FadeIn';
import { StokeyaGlyph } from '../components/StokeyaLogo';
import { useAppSelector } from '../store/hooks';
import { fetchDashboard, type DashboardData } from '../api/auth';
import { fetchSubscription, hasPlanFeature, type Subscription } from '../api/subscription';
import { cacheInvalidate, cachePeek } from '../api/cache';
import { hasModuleAccess } from '../utils/permissions';
import { formatMoney, formatMoneyCompact, formatNumber } from '../utils/format';
import { tap } from '../utils/haptics';
import { useResponsive } from '../hooks/useResponsive';
import { colors, radius, shadow, spacing, type } from '../theme/colors';
import type { AppStackParamList, MainTabParamList } from '../navigation/types';

type Nav = CompositeNavigationProp<
  BottomTabNavigationProp<MainTabParamList>,
  NativeStackNavigationProp<AppStackParamList>
>;

type ChartTab = 'sales' | 'margin' | 'purchases' | 'stock';

function greeting() {
  const h = new Date().getHours();
  if (h < 12) return 'Bonjour';
  if (h < 18) return 'Bon après-midi';
  return 'Bonsoir';
}

export default function DashboardScreen() {
  const navigation = useNavigation<Nav>();
  const { user } = useAppSelector((s) => s.auth);
  const { contentWidth, isTablet } = useResponsive();
  const [data, setData] = useState<DashboardData | null>(() => cachePeek<DashboardData>('dashboard') ?? null);
  const [loading, setLoading] = useState(() => !cachePeek('dashboard'));
  const [refreshing, setRefreshing] = useState(false);
  const [failed, setFailed] = useState(false);
  const [chartTab, setChartTab] = useState<ChartTab>('sales');
  const [subscription, setSubscription] = useState<Subscription | null>(null);
  const { pendingCount, refresh: refreshOrders } = useOrders();

  const load = useCallback(async (force = false) => {
    if (force) cacheInvalidate('dashboard');
    try {
      const [dash, sub] = await Promise.all([fetchDashboard(), fetchSubscription().catch(() => null)]);
      setData(dash);
      setSubscription(sub);
      setFailed(false);
    } catch {
      setFailed(true);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  // Données fraîches à chaque retour sur l'accueil (après une vente, un ajout de stock…).
  useFocusEffect(useCallback(() => { void load(); void refreshOrders(); }, [load, refreshOrders]));

  const can = (m: string) => hasModuleAccess(user?.permissions, m);
  const shopEnabled = hasPlanFeature(subscription, 'online_shop');
  const overview = data?.stock_overview;
  const alerts = data?.alerts;
  const charts = data?.charts;

  const chartValues = useMemo(() => {
    const series = charts?.[chartTab === 'stock' ? 'stock_value' : chartTab] || [];
    return series.length ? series : [0];
  }, [charts, chartTab]);
  const chartTotal = chartValues.reduce((s, v) => s + Number(v || 0), 0);
  const chartLabels = (charts?.labels || []).map((l, i, arr) => (i % Math.ceil(arr.length / 5) === 0 ? l : ''));

  const quickActions: Array<{ label: string; icon: IconName; onPress: () => void; show: boolean; color: string }> = [
    { label: 'Vendre', icon: 'cash-register', onPress: () => navigation.navigate('Caisse'), show: can('sales'), color: colors.primary },
    { label: 'Nouveau produit', icon: 'plus-box-outline', onPress: () => navigation.navigate('ProductCreate'), show: can('products'), color: colors.secondary },
    { label: 'Entrée de stock', icon: 'tray-arrow-down', onPress: () => navigation.navigate('Stock'), show: can('stock'), color: colors.accent },
    { label: 'Scanner', icon: 'barcode-scan', onPress: () => navigation.navigate('Scan'), show: true, color: '#283593' },
  ];

  const restock = data?.alert_lists?.to_restock || data?.low_stock_products || [];
  const firstName = user?.first_name || user?.full_name?.split(' ')[0] || '';

  return (
    <Page
      header={(
        <PageHeader
          back={false}
          title={`${greeting()}${firstName ? `, ${firstName}` : ''}`}
          subtitle={new Date().toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })}
          leading={<View style={styles.logo}><StokeyaGlyph size={32} /></View>}
          trailing={(
            <View style={styles.headerRight}>
              <PressableScale
                scaleTo={0.9}
                onPress={() => { tap(); navigation.navigate('Assistant'); }}
                accessibilityRole="button"
                accessibilityLabel="Assistant Stokeya"
                style={styles.assistantBtn}
              >
                <AssistantGlyph size={24} />
              </PressableScale>
              <PressableScale
                scaleTo={0.9}
                onPress={() => { tap(); navigation.navigate('Profile'); }}
                accessibilityRole="button"
                accessibilityLabel={`Mon profil${user?.company_name ? `, ${user.company_name}` : ''}`}
                hitSlop={4}
              >
                <CompanyAvatar size={40} />
              </PressableScale>
            </View>
          )}
        />
      )}
      refreshing={refreshing}
      onRefresh={() => { setRefreshing(true); void load(true); void refreshOrders(); }}
    >
      <OfflineBanner />
      {/* Commandes en ligne : toujours en premier */}
      <PendingOrdersCard />
      {loading ? (
        <LoadingView label="Chargement du tableau de bord…" />
      ) : (
        <>
          {failed && !data ? (
            <Notice tone="warning" message="Impossible de charger les chiffres. Vérifiez votre connexion puis tirez vers le bas pour réessayer." />
          ) : null}

          {/* Chiffre du jour */}
          <FadeIn>
          <View style={[styles.hero, shadow(3)]}>
            {/* Fond dégradé et formes décoratives (rendu identique Android / iOS / web) */}
            <Svg style={StyleSheet.absoluteFill} preserveAspectRatio="none" viewBox="0 0 400 200">
              <Defs>
                <LinearGradient id="hero-bg" x1="0" y1="0" x2="1" y2="1">
                  <Stop offset="0" stopColor="#0B1F3A" />
                  <Stop offset="0.6" stopColor="#0F3B5F" />
                  <Stop offset="1" stopColor="#0F766E" />
                </LinearGradient>
              </Defs>
              <Rect x="0" y="0" width="400" height="200" fill="url(#hero-bg)" />
              <Circle cx="360" cy="10" r="90" fill="#14B8A6" opacity={0.18} />
              <Circle cx="390" cy="170" r="60" fill="#3B82F6" opacity={0.16} />
              <Circle cx="20" cy="210" r="70" fill="#22C55E" opacity={0.08} />
            </Svg>
            <View style={styles.heroTop}>
              <Text style={styles.heroLabel}>Ventes aujourd’hui</Text>
              <View style={styles.live}>
                <View style={styles.liveDot} />
                <Text style={styles.liveText}>En direct</Text>
              </View>
            </View>
            <CountUp
              value={Number(data?.revenue_today) || 0}
              format={(n) => formatMoney(n)}
              style={styles.heroValue}
              adjustsFontSizeToFit
              numberOfLines={1}
            />
            <View style={styles.heroRow}>
              <View style={styles.heroPill}>
                <MaterialCommunityIcons name="receipt-text-outline" size={14} color="#fff" />
                <Text style={styles.heroPillText}>{formatNumber(data?.sales_count_today || 0)} vente{Number(data?.sales_count_today) > 1 ? 's' : ''}</Text>
              </View>
              <View style={styles.heroPill}>
                <MaterialCommunityIcons name="calendar-month-outline" size={14} color="#fff" />
                <Text style={styles.heroPillText}>Mois : {formatMoneyCompact(data?.revenue_month)}</Text>
              </View>
            </View>
          </View>
          </FadeIn>

          {/* Actions rapides */}
          <FadeIn index={1} style={styles.actions}>
            {quickActions.filter((a) => a.show).map((a) => (
              <PressableScale
                key={a.label}
                scaleTo={0.94}
                wrapperStyle={styles.actionWrap}
                onPress={() => { tap(); a.onPress(); }}
                accessibilityRole="button"
                accessibilityLabel={a.label}
                style={({ pressed }) => [styles.action, shadow(1), pressed && { backgroundColor: colors.surfaceAlt }]}
              >
                <View style={[styles.actionIcon, { backgroundColor: a.color }]}>
                  <MaterialCommunityIcons name={a.icon} size={22} color="#fff" />
                </View>
                <Text style={styles.actionLabel} numberOfLines={2} maxFontSizeMultiplier={1.3}>{a.label}</Text>
              </PressableScale>
            ))}
          </FadeIn>

          {/* Indicateurs */}
          <SectionHeader title="Votre activité" action="Rapports" onAction={() => navigation.navigate('Reports')} />
          <FadeIn index={2} style={styles.grid}>
            <StatTile label="Valeur du stock" value={formatMoneyCompact(overview?.stock_value)} icon="cash-multiple" color={colors.primary} onPress={() => navigation.navigate('Stock')} style={styles.tile} />
            <StatTile label="Produits" value={formatNumber(data?.products_count || 0)} icon="package-variant" color={colors.secondary} onPress={() => navigation.navigate('Produits')} style={styles.tile} />
            <StatTile
              label="Stock bas"
              value={formatNumber(alerts?.low_stock ?? data?.low_stock_count ?? 0)}
              icon="alert-outline"
              color={colors.warning}
              hint={(alerts?.low_stock ?? 0) > 0 ? 'À surveiller' : 'Tout va bien'}
              onPress={() => navigation.navigate('Stock')}
              style={styles.tile}
            />
            <StatTile
              label="Ruptures"
              value={formatNumber(alerts?.out_of_stock ?? overview?.out_of_stock ?? 0)}
              icon="close-octagon-outline"
              color={colors.error}
              hint={(alerts?.out_of_stock ?? 0) > 0 ? 'À réapprovisionner' : undefined}
              onPress={() => navigation.navigate('Stock')}
              style={styles.tile}
            />
          </FadeIn>

          {/* Tendance */}
          {charts ? (
            <>
              <SectionHeader title="Évolution sur 30 jours" />
              <Card>
                <Segmented
                  value={chartTab}
                  onChange={setChartTab}
                  options={[
                    { value: 'sales', label: 'Ventes' },
                    { value: 'margin', label: 'Marge' },
                    { value: 'purchases', label: 'Achats' },
                    { value: 'stock', label: 'Stock' },
                  ]}
                />
                <Text style={styles.chartTotal}>
                  {chartTab === 'stock' ? formatMoney(chartValues[chartValues.length - 1]) : formatMoney(chartTotal)}
                  <Text style={styles.chartTotalHint}>{chartTab === 'stock' ? '  valeur actuelle' : '  sur la période'}</Text>
                </Text>
                <View accessible accessibilityLabel={`Graphique ${chartTab}, total ${formatMoney(chartTotal)}`}>
                  <LineChart
                    data={{ labels: chartLabels, datasets: [{ data: chartValues.map((v) => Number(v) || 0) }] }}
                    width={contentWidth - spacing.md * 4}
                    height={isTablet ? 240 : 190}
                    withInnerLines={false}
                    withOuterLines={false}
                    chartConfig={{
                      backgroundGradientFrom: colors.surface,
                      backgroundGradientTo: colors.surface,
                      decimalPlaces: 0,
                      color: (o = 1) => `rgba(13, 148, 136, ${o})`,
                      labelColor: () => colors.textMuted,
                      propsForDots: { r: '0' },
                      fillShadowGradientFrom: colors.primary,
                      fillShadowGradientFromOpacity: 0.25,
                      fillShadowGradientTo: colors.primary,
                      fillShadowGradientToOpacity: 0,
                      formatYLabel: (y: string) => {
                        const n = Number(y);
                        if (n >= 1_000_000) return `${Math.round(n / 1_000_000)}M`;
                        return n >= 1000 ? `${Math.round(n / 1000)}k` : `${Math.round(n)}`;
                      },
                    }}
                    bezier
                    fromZero
                    style={styles.chart}
                  />
                </View>
              </Card>
            </>
          ) : null}

          {/* À traiter */}
          <SectionHeader title="À traiter" />
          <View style={styles.list}>
            <ListItem
              icon="truck-check-outline"
              iconColor="#6D4C41"
              title="Achats à réceptionner"
              subtitle={`${data?.purchases_summary?.to_receive ?? 0} à réceptionner · ${data?.purchases_summary?.to_validate ?? 0} à valider`}
              onPress={() => navigation.navigate('Purchases')}
            />
            <View style={styles.sep} />
            <ListItem
              icon="account-cash-outline"
              iconColor="#5E35B1"
              title="Ventes non soldées"
              subtitle={`${data?.customer_orders?.awaiting_payment ?? 0} impayées · ${data?.customer_orders?.partial_payment ?? 0} partielles`}
              onPress={() => navigation.navigate('Customers')}
            />
            {shopEnabled && can('sales') ? (
              <>
                <View style={styles.sep} />
                <ListItem
                  icon="cart-check"
                  iconColor="#00838F"
                  title="Commandes en ligne"
                  subtitle={pendingCount ? `${pendingCount} à valider · préparer et livrer` : 'Préparer et livrer vos commandes'}
                  onPress={() => navigation.navigate('ShopOrders')}
                />
              </>
            ) : null}
          </View>

          {restock.length > 0 ? (
            <>
              <SectionHeader title="À réapprovisionner" action="Voir le stock" onAction={() => navigation.navigate('Stock')} />
              <View style={styles.list}>
                {restock.slice(0, 5).map((p, i) => {
                  const qty = Number(p.quantity);
                  return (
                    <View key={`${p.id}-${p.warehouse}-${i}`}>
                      {i > 0 ? <View style={styles.sep} /> : null}
                      <ListItem
                        icon={qty <= 0 ? 'close-octagon-outline' : 'alert-outline'}
                        iconColor={qty <= 0 ? colors.error : colors.warning}
                        title={p.name}
                        subtitle={`${formatNumber(qty)} en stock · minimum ${formatNumber(p.min_stock)}`}
                        meta={p.warehouse || undefined}
                      />
                    </View>
                  );
                })}
              </View>
            </>
          ) : null}
        </>
      )}
    </Page>
  );
}

const styles = StyleSheet.create({
  logo: { marginLeft: spacing.sm },
  headerRight: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginRight: spacing.xs },
  assistantBtn: {
    width: 42, height: 42, borderRadius: 14, alignItems: 'center', justifyContent: 'center',
    backgroundColor: colors.primarySoft,
  },
  hero: {
    backgroundColor: colors.secondary, borderRadius: radius.xl, padding: spacing.lg, marginBottom: spacing.md, overflow: 'hidden',
  },
  heroTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  live: {
    flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 8, paddingVertical: 3,
    borderRadius: radius.pill, backgroundColor: 'rgba(74,222,128,0.16)',
  },
  liveDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: '#4ADE80' },
  liveText: { color: '#BBF7D0', fontSize: 11, fontWeight: '700' },
  heroLabel: { ...type.caption, color: 'rgba(255,255,255,0.75)', textTransform: 'uppercase', letterSpacing: 0.8 },
  heroValue: { fontSize: 34, lineHeight: 42, fontWeight: '800', color: '#fff', letterSpacing: -0.8, marginTop: 4 },
  heroRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginTop: spacing.md },
  heroPill: {
    flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 10, paddingVertical: 6,
    borderRadius: radius.pill, backgroundColor: 'rgba(255,255,255,0.12)',
  },
  heroPillText: { color: '#fff', fontSize: 13, fontWeight: '700' },
  actions: { flexDirection: 'row', gap: spacing.sm },
  actionWrap: { flex: 1 },
  action: {
    flexGrow: 1, alignItems: 'center', gap: 6, paddingVertical: spacing.md - 2, paddingHorizontal: 4,
    borderRadius: radius.lg, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, minHeight: 96,
  },
  actionIcon: { width: 46, height: 46, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  actionLabel: { fontSize: 12, fontWeight: '700', color: colors.text, textAlign: 'center' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm + 2 },
  tile: { flexBasis: '46%', flexGrow: 1 },
  chartTotal: { fontSize: 22, fontWeight: '800', color: colors.text, marginTop: spacing.md },
  chartTotalHint: { fontSize: 13, fontWeight: '500', color: colors.textMuted },
  chart: { marginTop: spacing.sm, marginLeft: -spacing.md, borderRadius: radius.md },
  list: { borderRadius: radius.lg, overflow: 'hidden', borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  sep: { height: StyleSheet.hairlineWidth, backgroundColor: colors.border, marginLeft: 72 },
});
