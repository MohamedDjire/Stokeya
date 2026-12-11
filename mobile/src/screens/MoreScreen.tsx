import { useEffect, useState, type ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Constants from 'expo-constants';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import Page, { PageHeader } from '../components/ui/Page';
import { Badge, Card, ListItem, SectionHeader, type IconName } from '../components/ui/kit';
import { fetchSubscription, hasPlanFeature, type Subscription } from '../api/subscription';
import { useAppDispatch, useAppSelector } from '../store/hooks';
import { logout } from '../store/authSlice';
import { hasModuleAccess } from '../utils/permissions';
import { confirmAsync } from '../utils/alert';
import { useOrders } from '../orders/OrdersProvider';
import CompanyAvatar from '../components/brand/CompanyAvatar';
import { AssistantBadge } from '../components/brand/AssistantMark';
import FadeIn from '../components/ui/FadeIn';
import { colors, radius, spacing, type } from '../theme/colors';
import type { AppStackParamList } from '../navigation/types';

type Route = Exclude<keyof AppStackParamList, 'MainTabs' | 'ProductEdit' | 'ShopOrderDetail'>;
type Entry = { title: string; subtitle: string; icon: IconName; color: string; route: Route; show?: boolean; badge?: string; leading?: ReactNode };

/** Annuaire de tous les modules, regroupés par usage. */
export default function MoreScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<AppStackParamList>>();
  const dispatch = useAppDispatch();
  const { user } = useAppSelector((s) => s.auth);
  const [subscription, setSubscription] = useState<Subscription | null>(null);

  useEffect(() => {
    fetchSubscription().then(setSubscription).catch(() => undefined);
  }, []);

  const { pendingCount } = useOrders();
  const can = (m: string) => hasModuleAccess(user?.permissions, m);
  const shopEnabled = hasPlanFeature(subscription, 'online_shop');
  const admin = Boolean(user?.is_company_admin) || Boolean(user?.permissions?.includes('ALL'));

  const groups: Array<{ title: string; items: Entry[] }> = [
    {
      title: 'Ventes & clients',
      items: [
        { title: 'Commandes en ligne', subtitle: 'Commandes reçues sur votre boutique', icon: 'cart-check', color: '#00838F', route: 'ShopOrders', show: can('sales') && (shopEnabled || pendingCount > 0), badge: pendingCount ? `${pendingCount} nouvelle${pendingCount > 1 ? 's' : ''}` : undefined },
        { title: 'Clients', subtitle: 'Fiches, fidélité et crédits', icon: 'account-group-outline', color: '#5E35B1', route: 'Customers' },
        { title: 'Historique des ventes', subtitle: 'Caisse et boutique en ligne, remises, paiements', icon: 'receipt-text-outline', color: '#EF6C00', route: 'SalesHistory', show: can('sales') },
        { title: 'Rapports', subtitle: 'Ventes, marges et finances', icon: 'chart-box-outline', color: '#0277BD', route: 'Reports' },
      ],
    },
    {
      title: 'Boutique en ligne',
      items: [
        { title: 'Ma boutique', subtitle: 'Logo, couverture, paiements, lien', icon: 'storefront-outline', color: colors.primary, route: 'OnlineShop', show: shopEnabled || admin, badge: shopEnabled ? undefined : 'Pro' },
      ],
    },
    {
      title: 'Catalogue',
      items: [
        { title: 'Catégories & tags', subtitle: 'Organisez vos produits', icon: 'tag-multiple-outline', color: '#5D4037', route: 'Categories', show: can('products') || can('stock') },
        { title: 'Importer des produits', subtitle: 'Depuis un fichier Excel ou CSV', icon: 'file-import-outline', color: '#2E7D32', route: 'ProductImport', show: can('products') },
        { title: 'Étiquettes', subtitle: 'Imprimer prix et codes-barres', icon: 'label-outline', color: '#AD1457', route: 'Labels', show: can('stock') || can('products') },
        { title: 'Scanner', subtitle: 'Retrouver un produit par code-barres', icon: 'barcode-scan', color: '#283593', route: 'Scan' },
      ],
    },
    {
      title: 'Stock & sites',
      items: [
        { title: 'Sites', subtitle: 'Magasins, entrepôts, emplacements', icon: 'store-marker-outline', color: '#00695C', route: 'Sites', show: can('stock') },
        { title: 'Demandes de stock', subtitle: 'Transferts entre entrepôts', icon: 'swap-horizontal', color: colors.primary, route: 'StockRequests', show: can('stock') },
        { title: 'Traçabilité', subtitle: 'Lots et historique des mouvements', icon: 'timeline-text-outline', color: '#4527A0', route: 'Traceability', show: can('stock') },
      ],
    },
    {
      title: 'Achats & dépenses',
      items: [
        { title: 'Fournisseurs', subtitle: 'Contacts et conditions', icon: 'truck-delivery-outline', color: '#455A64', route: 'Suppliers' },
        { title: 'Achats', subtitle: 'Commandes et réceptions', icon: 'cart-arrow-down', color: '#6D4C41', route: 'Purchases' },
        { title: 'Dépenses', subtitle: 'Loyer, transport, salaires…', icon: 'cash-minus', color: colors.error, route: 'Expenses' },
      ],
    },
    {
      title: 'Compte & entreprise',
      items: [
        { title: 'Utilisateurs', subtitle: 'Équipe et droits d’accès', icon: 'account-key-outline', color: '#37474F', route: 'Users', show: can('users') || admin },
        { title: 'Abonnement', subtitle: subscription?.plan?.name ? `${subscription.plan.name} · payer ou renouveler` : 'Packs, paiement Wave, Orange Money, carte…', icon: 'crown-outline', color: '#B7791F', route: 'Subscription' },
        { title: 'Assistant Stokeya', subtitle: 'Aide et réponses à vos questions', icon: 'chat-processing-outline', color: colors.primary, route: 'Assistant', leading: <AssistantBadge size={44} /> },
      ],
    },
  ];

  const signOut = async () => {
    const ok = await confirmAsync('Se déconnecter ?', 'Vos ventes hors ligne en attente restent enregistrées sur cet appareil.', 'Se déconnecter', true);
    if (ok) dispatch(logout());
  };

  const version = Constants.expoConfig?.version || '1.0.0';

  return (
    <Page header={<PageHeader title="Plus" subtitle="Tous vos outils Stokeya" back={false} />}>
      <Card onPress={() => navigation.navigate('Profile')} accessibilityLabel={`Mon profil, ${user?.full_name || user?.email}`} style={styles.profile}>
        <CompanyAvatar size={56} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={styles.name} numberOfLines={1}>{user?.full_name || 'Mon profil'}</Text>
          <Text style={styles.email} numberOfLines={1}>{user?.email}</Text>
          {admin ? <Badge label="Administrateur" tone="primary" icon="shield-check" style={{ marginTop: 6 }} /> : null}
        </View>
        <Text style={styles.edit}>Modifier</Text>
      </Card>

      {groups.map((group, gi) => {
        const items = group.items.filter((i) => i.show !== false);
        if (!items.length) return null;
        return (
          <FadeIn key={group.title} index={gi + 1}>
            <SectionHeader title={group.title} />
            <View style={styles.group}>
              {items.map((item, idx) => (
                <View key={item.route}>
                  {idx > 0 ? <View style={styles.sep} /> : null}
                  <ListItem
                    title={item.title}
                    subtitle={item.subtitle}
                    icon={item.icon}
                    leading={item.leading}
                    iconColor={item.color}
                    onPress={() => navigation.navigate(item.route as never)}
                    right={item.badge ? <Badge label={item.badge} tone="warning" /> : undefined}
                  />
                </View>
              ))}
            </View>
          </FadeIn>
        );
      })}

      <View style={[styles.group, { marginTop: spacing.lg }]}>
        <ListItem title="Se déconnecter" icon="logout" iconColor={colors.error} danger onPress={() => void signOut()} chevron={false} />
      </View>
      <Text style={styles.version}>Stokeya · version {version}</Text>
    </Page>
  );
}

const styles = StyleSheet.create({
  profile: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  name: { ...type.heading, color: colors.text },
  email: { ...type.small, color: colors.textMuted },
  edit: { fontSize: 13, fontWeight: '700', color: colors.primaryDark },
  group: { borderRadius: radius.lg, overflow: 'hidden', borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  sep: { height: StyleSheet.hairlineWidth, backgroundColor: colors.border, marginLeft: 72 },
  version: { ...type.caption, color: colors.textSubtle, textAlign: 'center', marginTop: spacing.lg, fontWeight: '500' },
});
