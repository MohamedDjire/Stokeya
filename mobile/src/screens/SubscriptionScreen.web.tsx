import { useEffect, useState } from 'react';
import { Linking, StyleSheet, Text, View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import Page, { PageHeader } from '../components/ui/Page';
import { Badge, Button, Card, LoadingView, Notice, SectionHeader, Segmented } from '../components/ui/kit';
import { fetchPlans, fetchSubscription, type Plan, type Subscription, type UsageItem } from '../api/subscription';
import { getApiErrorMessage } from '../api/errors';
import { api } from '../api/client';

/** Changement de pack (version web / Windows uniquement). */
async function changePlan(planCode: string, billingCycle: 'monthly' | 'annual') {
  const { data } = await api.post('/company/subscription/change/', { plan_code: planCode, billing_cycle: billingCycle });
  return data as Subscription;
}
import { webPaymentUrl } from '../config/web';
import { colors, radius, shadow, spacing, type } from '../theme/colors';
import { confirmAsync } from '../utils/alert';
import { formatDate, formatNumber } from '../utils/format';
import { success as hapticSuccess } from '../utils/haptics';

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


/** Web / Windows (le site) : choix et paiement du pack. */
export default function SubscriptionScreen() {
  const [subscription, setSubscription] = useState<Subscription | null>(null);
  const [plans, setPlans] = useState<Plan[]>([]);
  const [cycle, setCycle] = useState<'monthly' | 'annual'>('monthly');
  const [loading, setLoading] = useState(true);
  const [changing, setChanging] = useState<string | null>(null);
  const [message, setMessage] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);

  const load = async () => {
    const [sub, list] = await Promise.all([fetchSubscription(), fetchPlans()]);
    setSubscription(sub);
    setPlans(list);
  };

  useEffect(() => { load().finally(() => setLoading(false)); }, []);

  const choose = async (plan: Plan) => {
    const price = Number(cycle === 'annual' ? plan.price_annual || Number(plan.price) * 12 : plan.price);
    if (price > 0) {
      const ok = await confirmAsync(
        `Pack ${plan.name.replace(/^Pack\s+/i, '')}`,
        'Le paiement (Wave, Orange Money, carte) se fait sur la page sécurisée Stokeya. Continuer ?',
        'Payer',
      );
      if (ok) void Linking.openURL(webPaymentUrl(`/payment/subscription?plan=${plan.code}&cycle=${cycle}`));
      return;
    }
    setChanging(plan.code);
    try {
      await changePlan(plan.code, cycle);
      await load();
      hapticSuccess();
      setMessage({ tone: 'success', text: `Vous êtes maintenant sur ${plan.name}.` });
    } catch (err) {
      setMessage({ tone: 'error', text: getApiErrorMessage(err, 'Changement de pack impossible.') });
    } finally {
      setChanging(null);
    }
  };

  if (loading) return <Page header={<PageHeader title="Abonnement" />} scroll={false}><LoadingView /></Page>;

  const current = subscription?.plan_code;
  const visible = plans.filter((p) => p.is_public !== false && Number(p.price) >= 0);
  const status = subscription?.status === 'trial' ? { label: 'Essai', tone: 'info' as const } : subscription?.is_valid ? { label: 'Actif', tone: 'success' as const } : { label: 'Expiré', tone: 'error' as const };

  return (
    <Page header={<PageHeader title="Abonnement" subtitle="Votre pack et vos limites" />}>
      {message ? <View style={{ marginBottom: spacing.md }}><Notice tone={message.tone} message={message.text} /></View> : null}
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
          {!subscription.is_valid ? <View style={{ marginTop: spacing.md }}><Notice tone="error" message="Votre abonnement a expiré : vos données sont conservées, mais vous ne pouvez plus vendre ni modifier le stock. Renouvelez pour continuer." /></View> : null}
          <View style={styles.usages}>
            <Usage label="Utilisateurs" icon="account-multiple-outline" item={subscription.usage.users} />
            <Usage label="Boutiques" icon="storefront-outline" item={subscription.usage.branches} />
            <Usage label="Produits" icon="package-variant" item={subscription.usage.products} />
          </View>
        </View>
      ) : null}

      <SectionHeader title="Choisir un pack" />
      <Segmented
        value={cycle}
        onChange={setCycle}
        options={[{ value: 'monthly', label: 'Mensuel' }, { value: 'annual', label: 'Annuel · économisez' }]}
        style={{ marginBottom: spacing.md }}
      />

      <View style={styles.plans}>
        {visible.map((plan) => {
          const isCurrent = plan.code === current;
          const featured = plan.code === 'business';
          const monthly = Number(plan.price);
          const annual = Number(plan.price_annual || monthly * 12);
          const price = cycle === 'annual' ? annual : monthly;
          return (
            <Card key={plan.id} style={[styles.plan, (featured || isCurrent) && styles.planOn]}>
              <View style={styles.planHead}>
                <Text style={styles.planName}>{plan.name.replace(/^Pack\s+/i, '')}</Text>
                {isCurrent ? <Badge label="Actuel" tone="primary" /> : featured ? <Badge label="Recommandé" tone="dark" icon="star" /> : null}
              </View>
              <Text style={styles.blurb}>{BLURBS[plan.code] || 'Pack Stokeya'}</Text>
              <View style={styles.priceRow}>
                <Text style={styles.price}>{formatNumber(price)}</Text>
                <Text style={styles.priceUnit}> F / {cycle === 'annual' ? 'an' : 'mois'}</Text>
              </View>
              {cycle === 'annual' && monthly > 0 && annual < monthly * 12 ? (
                <Text style={styles.saving}>Soit {formatNumber(Math.round(annual / 12))} F / mois · {formatNumber(monthly * 12 - annual)} F économisés</Text>
              ) : null}
              <View style={styles.features}>
                {features(plan).map((f) => (
                  <View key={f} style={styles.feature}>
                    <MaterialCommunityIcons name="check-circle" size={18} color={colors.primary} />
                    <Text style={styles.featureText}>{f}</Text>
                  </View>
                ))}
              </View>
              <Button
                label={isCurrent ? 'Renouveler' : monthly > 0 ? 'Choisir ce pack' : 'Activer'}
                variant={featured || isCurrent ? 'primary' : 'outline'}
                icon={isCurrent ? 'refresh' : 'arrow-right'}
                onPress={() => void choose(plan)}
                loading={changing === plan.code}
              />
            </Card>
          );
        })}
      </View>
      <Text style={styles.note}>Sans engagement · un seul abonnement pour le mobile, Windows et le web.</Text>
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
