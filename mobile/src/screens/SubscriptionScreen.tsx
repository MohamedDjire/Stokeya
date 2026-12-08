import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, AppState, Linking, Platform, StyleSheet, Text, View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import * as WebBrowser from 'expo-web-browser';
import Page, { PageHeader } from '../components/ui/Page';
import Sheet from '../components/ui/Sheet';
import FadeIn from '../components/ui/FadeIn';
import { Badge, Button, Card, LoadingView, Notice, SectionHeader, Segmented } from '../components/ui/kit';
import OperatorLogo from '../components/brand/OperatorLogo';
import { fetchPlans, fetchSubscription, type Plan, type Subscription, type UsageItem } from '../api/subscription';
import { fetchCompany } from '../api/company';
import {
  createSubscriptionPayment, fetchPaymentMethods, fetchSubscriptionPaymentStatus, isFailed, isPaid,
  type PaymentMethodOption,
} from '../api/payments';
import { getApiErrorMessage } from '../api/errors';
import { api } from '../api/client';
import { refreshSubscriptionLock } from '../subscription/lock';
import { colors, radius, shadow, spacing, type } from '../theme/colors';
import { formatDate, formatNumber } from '../utils/format';
import { success as hapticSuccess, tap } from '../utils/haptics';

type Cycle = 'monthly' | 'annual';

/** Changement vers un pack gratuit (aucun paiement). */
async function changePlan(planCode: string, billingCycle: Cycle) {
  const { data } = await api.post('/company/subscription/change/', { plan_code: planCode, billing_cycle: billingCycle });
  return data as Subscription;
}

const BLURBS: Record<string, string> = {
  starter: 'Pour démarrer un petit commerce',
  business: 'Pour les commerces en croissance',
  enterprise: 'Pour les réseaux et grandes équipes',
  trial: 'Pour découvrir Stokeya',
};

/** Moyens affichés si la liste du pays n'a pas pu être chargée. */
const DEFAULT_METHODS: PaymentMethodOption[] = [
  { code: 'wave', label: 'Wave', kind: 'mobile_money' },
  { code: 'orange_money', label: 'Orange Money', kind: 'mobile_money' },
  { code: 'mtn_money', label: 'MTN MoMo', kind: 'mobile_money' },
  { code: 'moov_money', label: 'Moov Money', kind: 'mobile_money' },
  { code: 'card', label: 'Carte bancaire', kind: 'card' },
];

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

function priceOf(plan: Plan, cycle: Cycle) {
  const monthly = Number(plan.price);
  return cycle === 'annual' ? Number(plan.price_annual || monthly * 12) : monthly;
}

type PayState =
  | { step: 'summary' }
  | { step: 'opening' }
  | { step: 'checking'; checkoutId: number }
  | { step: 'pending'; checkoutId: number }
  | { step: 'paid' }
  | { step: 'failed'; message: string };

/** Abonnement : pack en cours, choix du pack et paiement sécurisé (mobile money ou carte) dans l'app. */
export default function SubscriptionScreen() {
  const [subscription, setSubscription] = useState<Subscription | null>(null);
  const [plans, setPlans] = useState<Plan[]>([]);
  const [methods, setMethods] = useState<PaymentMethodOption[]>(DEFAULT_METHODS);
  const [country, setCountry] = useState('');
  const [cycle, setCycle] = useState<Cycle>('monthly');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [changing, setChanging] = useState<string | null>(null);
  const [message, setMessage] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);
  const [paying, setPaying] = useState<Plan | null>(null);
  const [pay, setPay] = useState<PayState>({ step: 'summary' });
  const pendingCheckout = useRef<number | null>(null);

  const load = useCallback(async () => {
    try {
      const [sub, list] = await Promise.all([fetchSubscription(), fetchPlans()]);
      setSubscription(sub);
      setPlans(list);
    } catch {
      // hors ligne : on garde l'affichage précédent
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void load();
    // Moyens de paiement du pays de l'entreprise (logos affichés avant le paiement).
    fetchCompany()
      .then((c) => {
        setCountry(c.country || '');
        return fetchPaymentMethods(c.country);
      })
      .then((res) => {
        const all = res.groups.flatMap((g) => g.methods).filter((m) => m.code !== 'crypto');
        if (all.length) setMethods(all);
      })
      .catch(() => undefined);
  }, [load]);

  /** Vérifie le paiement plusieurs fois (la confirmation de l'opérateur peut prendre quelques secondes). */
  const verify = useCallback(async (checkoutId: number) => {
    setPay({ step: 'checking', checkoutId });
    for (let attempt = 0; attempt < 6; attempt += 1) {
      try {
        const status = await fetchSubscriptionPaymentStatus(checkoutId);
        if (isPaid(status)) {
          pendingCheckout.current = null;
          hapticSuccess();
          setPay({ step: 'paid' });
          await load();
          void refreshSubscriptionLock();
          return;
        }
        if (isFailed(status)) {
          pendingCheckout.current = null;
          setPay({ step: 'failed', message: status.detail || 'Le paiement n’a pas abouti. Aucun montant n’a été validé.' });
          return;
        }
      } catch {
        // réseau instable : on réessaie
      }
      await new Promise((r) => setTimeout(r, 2500));
    }
    setPay({ step: 'pending', checkoutId });
  }, [load]);

  // Retour dans l'app après un paiement ouvert dans le navigateur : on vérifie automatiquement.
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active' && pendingCheckout.current) void verify(pendingCheckout.current);
    });
    return () => sub.remove();
  }, [verify]);

  const choose = async (plan: Plan) => {
    tap();
    if (priceOf(plan, cycle) > 0) {
      setPay({ step: 'summary' });
      setPaying(plan);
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

  const startPayment = async () => {
    if (!paying) return;
    setPay({ step: 'opening' });
    try {
      const checkout = await createSubscriptionPayment(paying.code, cycle, country);
      const url = checkout.launch_url || checkout.wave_launch_url;
      if (!url) throw new Error('La page de paiement n’a pas pu s’ouvrir.');
      pendingCheckout.current = checkout.id;
      if (Platform.OS === 'web') {
        // Web / Windows : la page de paiement revient ensuite sur le site Stokeya.
        await Linking.openURL(url);
        setPay({ step: 'pending', checkoutId: checkout.id });
        return;
      }
      // Android / iOS : page sécurisée ouverte dans l'app ; à la fermeture on vérifie le paiement.
      await WebBrowser.openBrowserAsync(url, {
        toolbarColor: colors.secondary,
        controlsColor: '#fff',
        showTitle: true,
        enableBarCollapsing: true,
        presentationStyle: WebBrowser.WebBrowserPresentationStyle.PAGE_SHEET,
      });
      await verify(checkout.id);
    } catch (err) {
      setPay({ step: 'failed', message: getApiErrorMessage(err, 'Le paiement n’a pas pu démarrer. Réessayez.') });
    }
  };

  const closePay = () => {
    if (pay.step === 'opening' || pay.step === 'checking') return;
    setPaying(null);
    if (pay.step === 'paid') setMessage({ tone: 'success', text: 'Paiement confirmé : votre abonnement est actif.' });
  };

  if (loading) return <Page header={<PageHeader title="Abonnement" />} scroll={false}><LoadingView /></Page>;

  const current = subscription?.plan_code;
  const visible = plans.filter((p) => p.is_public !== false && Number(p.price) >= 0);
  const status = subscription?.status === 'trial'
    ? { label: 'Essai', tone: 'info' as const }
    : subscription?.is_valid ? { label: 'Actif', tone: 'success' as const } : { label: 'Expiré', tone: 'error' as const };
  const mobileMoney = methods.filter((m) => m.kind === 'mobile_money');
  const others = methods.filter((m) => m.kind !== 'mobile_money');
  const amount = paying ? priceOf(paying, cycle) : 0;

  return (
    <Page
      header={<PageHeader title="Abonnement" subtitle="Votre pack, vos limites et le paiement" />}
      refreshing={refreshing}
      onRefresh={() => { setRefreshing(true); void load(); }}
    >
      {message ? <View style={{ marginBottom: spacing.md }}><Notice tone={message.tone} message={message.text} /></View> : null}

      {subscription ? (
        <FadeIn>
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
                <Notice tone="error" message="Votre abonnement a expiré : vos données sont conservées, mais vous ne pouvez plus vendre ni modifier le stock. Renouvelez ci-dessous pour continuer." />
              </View>
            ) : null}
            <View style={styles.usages}>
              <Usage label="Utilisateurs" icon="account-multiple-outline" item={subscription.usage.users} />
              <Usage label="Boutiques" icon="storefront-outline" item={subscription.usage.branches} />
              <Usage label="Produits" icon="package-variant" item={subscription.usage.products} />
            </View>
          </View>
        </FadeIn>
      ) : (
        <Notice tone="warning" message="Impossible de charger votre pack. Vérifiez votre connexion puis tirez vers le bas." />
      )}

      {/* Moyens acceptés */}
      <FadeIn index={1}>
        <View style={styles.methodsStrip} accessible accessibilityLabel={`Paiement accepté : ${methods.map((m) => m.label).join(', ')}`}>
          <MaterialCommunityIcons name="shield-lock-outline" size={18} color={colors.primaryDark} />
          <Text style={styles.methodsText}>Paiement sécurisé</Text>
          <View style={styles.logoRow}>
            {methods.slice(0, 5).map((m) => <OperatorLogo key={m.code} code={m.code} size={26} />)}
          </View>
        </View>
      </FadeIn>

      <SectionHeader title="Choisir un pack" />
      <Segmented
        value={cycle}
        onChange={setCycle}
        options={[{ value: 'monthly', label: 'Mensuel' }, { value: 'annual', label: 'Annuel · 2 mois offerts' }]}
        style={{ marginBottom: spacing.md }}
      />

      <View style={styles.plans}>
        {visible.map((plan, i) => {
          const isCurrent = plan.code === current;
          const featured = plan.code === 'business';
          const monthly = Number(plan.price);
          const annual = Number(plan.price_annual || monthly * 12);
          const price = priceOf(plan, cycle);
          return (
            <FadeIn key={plan.id} index={i + 2}>
              <Card style={[styles.plan, (featured || isCurrent) && styles.planOn, featured && shadow(2)]}>
                {featured ? <View style={styles.ribbon}><Text style={styles.ribbonText}>LE PLUS CHOISI</Text></View> : null}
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
            </FadeIn>
          );
        })}
      </View>
      <Text style={styles.note}>Sans engagement · un seul abonnement pour le mobile, Windows et le web.</Text>

      {/* Paiement */}
      <Sheet
        visible={Boolean(paying)}
        title={pay.step === 'paid' ? 'Paiement confirmé' : 'Paiement de l’abonnement'}
        subtitle={paying ? `${paying.name} · ${cycle === 'annual' ? '12 mois' : '1 mois'}` : undefined}
        onClose={closePay}
        footer={pay.step === 'paid' ? (
          <Button label="Terminer" icon="check" onPress={closePay} style={{ flex: 1 }} />
        ) : pay.step === 'pending' ? (
          <>
            <Button label="Plus tard" variant="outline" onPress={closePay} style={{ flex: 1 }} />
            <Button label="Vérifier" icon="refresh" onPress={() => void verify(pay.checkoutId)} style={{ flex: 1 }} />
          </>
        ) : (
          <Button
            label={pay.step === 'failed' ? 'Réessayer' : `Payer ${formatNumber(amount)} F`}
            icon="lock"
            size="lg"
            onPress={() => void startPayment()}
            loading={pay.step === 'opening' || pay.step === 'checking'}
            style={{ flex: 1 }}
          />
        )}
      >
        {pay.step === 'paid' ? (
          <FadeIn style={styles.result}>
            <View style={[styles.resultIcon, { backgroundColor: colors.successSoft }]}>
              <MaterialCommunityIcons name="check-decagram" size={44} color={colors.success} />
            </View>
            <Text style={styles.resultTitle}>Merci ! Votre abonnement est actif.</Text>
            <Text style={styles.resultText}>Toutes les fonctionnalités de votre pack sont disponibles sur le mobile, Windows et le web.</Text>
          </FadeIn>
        ) : pay.step === 'checking' ? (
          <View style={styles.result}>
            <ActivityIndicator size="large" color={colors.primary} />
            <Text style={styles.resultTitle}>Vérification du paiement…</Text>
            <Text style={styles.resultText}>Cela prend quelques secondes, ne fermez pas cette fenêtre.</Text>
          </View>
        ) : pay.step === 'pending' ? (
          <View style={styles.result}>
            <View style={[styles.resultIcon, { backgroundColor: colors.warningSoft }]}>
              <MaterialCommunityIcons name="timer-sand" size={40} color={colors.warning} />
            </View>
            <Text style={styles.resultTitle}>Paiement en attente de confirmation</Text>
            <Text style={styles.resultText}>Validez le paiement sur votre téléphone si l’opérateur vous l’a demandé, puis touchez « Vérifier ». Votre pack s’active automatiquement dès la confirmation.</Text>
          </View>
        ) : (
          <>
            {pay.step === 'failed' ? <View style={{ marginBottom: spacing.md }}><Notice tone="error" message={pay.message} /></View> : null}
            <View style={styles.summary}>
              <View style={{ flex: 1 }}>
                <Text style={styles.summaryLabel}>Montant à payer</Text>
                <Text style={styles.summaryValue}>{formatNumber(amount)} F CFA</Text>
              </View>
              <Badge label={cycle === 'annual' ? 'Annuel' : 'Mensuel'} tone="primary" icon="calendar" />
            </View>

            <Text style={styles.groupTitle}>Mobile Money</Text>
            <View style={styles.methodGrid}>
              {mobileMoney.map((m) => (
                <View key={m.code} style={styles.method}>
                  <OperatorLogo code={m.code} size={40} />
                  <Text style={styles.methodLabel} numberOfLines={1}>{m.label}</Text>
                </View>
              ))}
            </View>
            {others.length ? (
              <>
                <Text style={styles.groupTitle}>Autres moyens</Text>
                <View style={styles.methodGrid}>
                  {others.map((m) => (
                    <View key={m.code} style={styles.method}>
                      <OperatorLogo code={m.code} size={40} />
                      <Text style={styles.methodLabel} numberOfLines={1}>{m.label}</Text>
                    </View>
                  ))}
                </View>
              </>
            ) : null}

            <View style={styles.secure}>
              <MaterialCommunityIcons name="shield-check" size={18} color={colors.primaryDark} />
              <Text style={styles.secureText}>
                Vous choisissez votre opérateur sur la page de paiement sécurisée, qui s’ouvre dans l’application. Le pack est activé dès la confirmation.
              </Text>
            </View>
          </>
        )}
      </Sheet>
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
  methodsStrip: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginTop: spacing.md, padding: spacing.sm + 2,
    borderRadius: radius.lg, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border,
  },
  methodsText: { ...type.caption, color: colors.text, flex: 1 },
  logoRow: { flexDirection: 'row', gap: 4 },
  plans: { gap: spacing.md },
  plan: { borderWidth: 1.5, overflow: 'hidden' },
  planOn: { borderColor: colors.primary, borderWidth: 2 },
  ribbon: {
    alignSelf: 'flex-start', backgroundColor: colors.accent, paddingHorizontal: 8, paddingVertical: 3,
    borderRadius: radius.pill, marginBottom: spacing.sm,
  },
  ribbonText: { fontSize: 10, fontWeight: '800', color: colors.secondary, letterSpacing: 0.6 },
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
  summary: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.sm, padding: spacing.md,
    borderRadius: radius.lg, backgroundColor: colors.primarySoft, marginBottom: spacing.md,
  },
  summaryLabel: { ...type.caption, color: colors.primaryDark },
  summaryValue: { fontSize: 26, fontWeight: '800', color: colors.text, letterSpacing: -0.5 },
  groupTitle: { ...type.overline, color: colors.textMuted, textTransform: 'uppercase', marginBottom: spacing.sm, marginTop: spacing.xs },
  methodGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginBottom: spacing.md },
  method: {
    width: 86, alignItems: 'center', gap: 6, paddingVertical: spacing.sm + 2, borderRadius: radius.md,
    borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface,
  },
  methodLabel: { fontSize: 11, fontWeight: '600', color: colors.text, maxWidth: 78 },
  secure: { flexDirection: 'row', gap: spacing.sm, alignItems: 'flex-start', padding: spacing.sm + 2, borderRadius: radius.md, backgroundColor: colors.surfaceAlt },
  secureText: { flex: 1, ...type.small, color: colors.textMuted },
  result: { alignItems: 'center', gap: spacing.sm, paddingVertical: spacing.lg },
  resultIcon: { width: 80, height: 80, borderRadius: 40, alignItems: 'center', justifyContent: 'center', marginBottom: spacing.sm },
  resultTitle: { ...type.heading, color: colors.text, textAlign: 'center' },
  resultText: { ...type.body, color: colors.textMuted, textAlign: 'center' },
});
