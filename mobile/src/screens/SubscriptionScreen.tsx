import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import Page, { PageHeader } from '../components/ui/Page';
import { Badge, Card, LoadingView, Notice, SectionHeader } from '../components/ui/kit';
import { fetchPlans, fetchSubscription, type Plan, type Subscription, type UsageItem } from '../api/subscription';
import { colors, radius, shadow, spacing, type } from '../theme/colors';
import { formatDate, formatNumber } from '../utils/format';

const BLURBS: Record<string, string> = {
  starter: 'Pour démarrer un petit commerce',
  business: 'Pour les commerces en croissance',
  enterprise: 'Pour les réseaux et grandes équipes',
  trial: 'Pour découvrir Stokeya',
};

function Usage({ label, item, icon }: { label: string; item: UsageItem; icon: keyof typeof MaterialCommunityIcons.glyphMap }) {
  const ratio = item.unlimited || !item.limit ? 0 : Math.min(item.used / item.limit, 1);
  const full = ratio >= 1;
  return (
    <View style={styles.usage} accessible accessibilityLabel={`${label} : ${item.used} sur ${item.unlimited ? 'illimité' : item.limit}`}>
      <MaterialCommunityIcons name={icon} size={20} color={colors.textMuted} />
      <View style={{ flex: 1 }}>
        <View style={styles.usageHead}>
          <Text style={styles.usageLabel}>{label}</Text>
          <Text style={[styles.usageValue, full && { color: colors.error }]}>{formatNumber(item.used)} / {item.unlimited ? '∞' : formatNumber(item.limit)}</Text>
        </View>
        {!item.unlimited ? (
          <View style={styles.track}><View style={[styles.fill, { width: `${ratio * 100}%`, backgroundColor: full ? colors.error : ratio > 0.8 ? colors.warning : colors.primary }]} /></View>
        ) : null}
      </View>
    </View>
  );
}

function features(plan: Plan): string[] {
  const lines = [
    plan.unlimited_users ? 'Utilisateurs illimités' : `${plan.max_users} utilisateur${plan.max_users > 1 ? 's' : ''}`,
    plan.unlimited_branches ? 'Boutiques illimitées' : `${plan.max_branches} boutique${plan.max_branches > 1 ? 's' : ''}`,
    plan.unlimited_products ? 'Produits illimités' : `Jusqu’à ${formatNumber(plan.max_products)} produits`,
  ];
  const shop = (plan.features || []).includes('online_shop') || (plan.features_detail || []).some((f) => f.code === 'online_shop');
  if (shop) lines.push('Boutique en ligne + paiement mobile');
  return [...lines, ...(plan.features_detail || []).filter((f) => f.code !== 'online_shop').slice(0, 4).map((f) => f.label)];
}

/**
 * Apps Android / iOS : uniquement le pack en cours, sa validité et ses limites.
 * Aucun prix, aucun bouton ni lien d'achat (l'abonnement se gère hors de l'application).
 */
export default function SubscriptionScreen() {
  const [subscription, setSubscription] = useState<Subscription | null>(null);
  const [plan, setPlan] = useState<Plan | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const load = async () => {
    try {
      const [sub, list] = await Promise.all([fetchSubscription(), fetchPlans().catch(() => [] as Plan[])]);
      setSubscription(sub);
      setPlan(list.find((p) => p.code === sub.plan_code) || null);
    } catch {
      // hors ligne : on garde l'affichage précédent
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => { void load(); }, []);

  if (loading) return <Page header={<PageHeader title="Mon pack" />} scroll={false}><LoadingView /></Page>;

  const status = subscription?.status === 'trial' ? { label: 'Essai', tone: 'info' as const } : subscription?.is_valid ? { label: 'Actif', tone: 'success' as const } : { label: 'Expiré', tone: 'error' as const };

  return (
    <Page
      header={<PageHeader title="Mon pack" subtitle="Votre pack et vos limites" />}
      refreshing={refreshing}
      onRefresh={() => { setRefreshing(true); void load(); }}
    >
      {subscription ? (
        <View style={[styles.current, shadow(2)]}>
          <View style={styles.currentHead}>
            <View style={{ flex: 1 }}>
              <Text style={styles.currentLabel}>Pack actuel</Text>
              <Text style={styles.currentName}>{subscription.plan_name}</Text>
            </View>
            <Badge label={status.label} tone={status.tone} />
          </View>
          {subscription.end_date ? <Text style={styles.currentEnd}>Valable jusqu’au {formatDate(subscription.end_date)}</Text> : null}
          {!subscription.is_valid ? (
            <View style={{ marginTop: spacing.md }}>
              <Notice tone="error" message="Votre abonnement a expiré. Vos données sont conservées et restent consultables ; la vente et les modifications de stock sont suspendues." />
            </View>
          ) : null}
          <View style={styles.usages}>
            <Usage label="Utilisateurs" icon="account-multiple-outline" item={subscription.usage.users} />
            <Usage label="Boutiques" icon="storefront-outline" item={subscription.usage.branches} />
            <Usage label="Produits" icon="package-variant" item={subscription.usage.products} />
          </View>
        </View>
      ) : (
        <Notice tone="warning" message="Impossible de charger votre pack. Vérifiez votre connexion puis tirez vers le bas." />
      )}

      {plan ? (
        <>
          <SectionHeader title="Inclus dans votre pack" />
          <Card>
            <View style={[styles.features, { marginVertical: 0 }]}>
              {features(plan).map((f) => (
                <View key={f} style={styles.feature}>
                  <MaterialCommunityIcons name="check-circle" size={18} color={colors.primary} />
                  <Text style={styles.featureText}>{f}</Text>
                </View>
              ))}
            </View>
          </Card>
        </>
      ) : null}

      <Text style={styles.note}>
        L’abonnement n’est pas géré dans l’application. Une fois votre compte à jour, tirez vers le bas pour actualiser.
      </Text>
    </Page>
  );
}

const styles = StyleSheet.create({
  current: { backgroundColor: colors.secondary, borderRadius: radius.xl, padding: spacing.lg },
  currentHead: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm },
  currentLabel: { ...type.caption, color: 'rgba(255,255,255,0.7)', textTransform: 'uppercase' },
  currentName: { fontSize: 24, fontWeight: '800', color: '#fff', marginTop: 2 },
  currentEnd: { ...type.small, color: 'rgba(255,255,255,0.8)', marginTop: spacing.xs },
  usages: { marginTop: spacing.md, backgroundColor: colors.surface, borderRadius: radius.lg, padding: spacing.md, gap: spacing.md },
  usage: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm + 2 },
  usageHead: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 6 },
  usageLabel: { ...type.bodyStrong, color: colors.text },
  usageValue: { ...type.small, fontWeight: '700', color: colors.textMuted },
  track: { height: 6, borderRadius: 3, backgroundColor: colors.secondarySoft, overflow: 'hidden' },
  fill: { height: '100%', borderRadius: 3 },
  plans: { gap: spacing.md },
  plan: { borderWidth: 1.5 },
  planOn: { borderColor: colors.primary, borderWidth: 2 },
  planHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
  planName: { ...type.title, color: colors.text },
  blurb: { ...type.small, color: colors.textMuted, marginTop: 2 },
  priceRow: { flexDirection: 'row', alignItems: 'baseline', marginTop: spacing.md },
  price: { fontSize: 34, fontWeight: '800', color: colors.text, letterSpacing: -1 },
  priceUnit: { ...type.body, color: colors.textMuted, fontWeight: '600' },
  saving: { ...type.small, color: colors.success, fontWeight: '700', marginTop: 2 },
  features: { gap: spacing.sm, marginVertical: spacing.md },
  feature: { flexDirection: 'row', gap: spacing.sm, alignItems: 'flex-start' },
  featureText: { flex: 1, ...type.body, color: colors.text },
  note: { ...type.small, color: colors.textMuted, textAlign: 'center', marginTop: spacing.lg },
});
