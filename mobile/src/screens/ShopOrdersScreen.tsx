import { useCallback, useEffect, useMemo, useState } from 'react';
import { Alert, FlatList, RefreshControl, StyleSheet, Text, View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import Page, { PageHeader } from '../components/ui/Page';
import { Badge, Button, Card, Chip, ChipRow, EmptyState, LoadingView, Notice, SearchField, type IconName } from '../components/ui/kit';
import {
  DELIVERY_LABELS,
  PAYMENT_METHOD_LABELS,
  SHOP_ORDER_ACTION,
  SHOP_ORDER_NEXT,
  SHOP_ORDER_STATUS_LABELS,
  SHOP_ORDER_STATUS_OPTIONS,
  SHOP_ORDER_TONE,
  fetchShopOrders,
  isPickup,
  isUntreated,
  updateShopOrderStatus,
  type ShopOrder,
} from '../api/shop';
import { getApiErrorMessage } from '../api/errors';
import { fetchSubscription, hasFeature } from '../api/subscription';
import { useOrders } from '../orders/OrdersProvider';
import { BILLING_TEXT } from '../config/billing';
import { colors, radius, spacing, type } from '../theme/colors';
import { formatMoney, formatRelative } from '../utils/format';
import { success as hapticSuccess } from '../utils/haptics';
import FadeIn from '../components/ui/FadeIn';
import type { AppStackParamList } from '../navigation/types';

/** Ordre d'affichage : d'abord ce qui demande une action. */
const PRIORITY: Record<string, number> = {
  pending: 0, received: 0, validated: 1, accepted: 1, preparing: 2, ready: 3, delivered: 4, completed: 5, cancelled: 6, refused: 6,
};

export default function ShopOrdersScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<AppStackParamList>>();
  const { refresh: refreshPending } = useOrders();
  const [orders, setOrders] = useState<ShopOrder[]>([]);
  const [filter, setFilter] = useState('');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [savingId, setSavingId] = useState<number | null>(null);
  const [accessible, setAccessible] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [flash, setFlash] = useState<string | null>(null);

  const load = useCallback(async (status?: string) => {
    try {
      setOrders(await fetchShopOrders(status ? { status } : undefined));
      setError(null);
    } catch (err) {
      setError(getApiErrorMessage(err));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => { setLoading(true); void load(filter || undefined); }, [filter, load]);
  // Liste à jour au retour du détail d'une commande.
  useFocusEffect(useCallback(() => { void load(filter || undefined); }, [filter, load]));
  useEffect(() => {
    fetchSubscription().then((s) => setAccessible(hasFeature(s, 'online_shop'))).catch(() => setAccessible(false));
  }, []);

  const sorted = useMemo(() => {
    const q = search.trim().toLowerCase();
    return orders
      .filter((o) => !q || `${o.reference} ${o.customer_name} ${o.customer_phone}`.toLowerCase().includes(q))
      .sort((a, b) => (PRIORITY[a.status] ?? 9) - (PRIORITY[b.status] ?? 9) || b.id - a.id);
  }, [orders, search]);

  const pendingCount = orders.filter((o) => isUntreated(o.status)).length;
  const toPrepare = orders.filter((o) => ['validated', 'accepted', 'preparing'].includes(o.status)).length;

  const open = (order: ShopOrder) => {
    if (!accessible) {
      setError('Le détail des commandes est verrouillé tant que la boutique en ligne n’est pas active sur votre pack.');
      return;
    }
    navigation.navigate('ShopOrderDetail', { orderId: order.id });
  };

  /** Seule la validation se fait depuis la liste (rassurer vite le client) ;
   *  la suite (préparation, livraison…) se fait dans le détail de la commande. */
  const validate = async (order: ShopOrder) => {
    setSavingId(order.id);
    setError(null);
    try {
      const updated = await updateShopOrderStatus(order.id, 'validated');
      hapticSuccess();
      setOrders((prev) => prev.map((o) => (o.id === order.id
        ? { ...o, status: updated.status || 'validated', payment_status: updated.payment_status ?? o.payment_status }
        : o)));
      setFlash(`Commande ${order.reference} validée — le client voit qu’elle a bien été reçue.`);
      setTimeout(() => setFlash(null), 4000);
      void refreshPending();
      void load(filter || undefined);
    } catch (err) {
      const msg = getApiErrorMessage(err);
      setError(msg);
      Alert.alert('Validation impossible', msg);
    } finally {
      setSavingId(null);
    }
  };

  return (
    <Page
      scroll={false}
      header={(
        <PageHeader
          title="Commandes en ligne"
          subtitle={pendingCount ? `${pendingCount} nouvelle${pendingCount > 1 ? 's' : ''} à valider${toPrepare ? ` · ${toPrepare} à préparer` : ''}` : `${orders.length} commande(s)`}
        >
          <SearchField value={search} onChangeText={setSearch} placeholder="Référence, client, téléphone…" />
          <ChipRow style={{ marginTop: spacing.sm }}>
            <Chip label="Toutes" selected={!filter} onPress={() => setFilter('')} />
            {SHOP_ORDER_STATUS_OPTIONS.map(([value, label]) => (
              <Chip key={value} label={label} selected={filter === value} onPress={() => setFilter(value)} count={value === 'pending' && pendingCount && !filter ? pendingCount : undefined} />
            ))}
          </ChipRow>
        </PageHeader>
      )}
    >
      {!accessible ? (
        <View style={styles.pad}>
          <Notice
            tone="warning"
            message="Le détail des commandes n’est pas disponible : la boutique en ligne n’est pas incluse dans votre pack actuel."
            action={BILLING_TEXT.plansLink}
            onAction={BILLING_TEXT.plansLink ? () => navigation.navigate('Subscription') : undefined}
          />
        </View>
      ) : null}
      {error ? <View style={styles.pad}><Notice tone="error" message={error} /></View> : null}
      {flash ? <View style={styles.pad}><Notice tone="success" message={flash} /></View> : null}
      {loading && !orders.length ? <LoadingView label="Chargement des commandes…" /> : (
        <FlatList
          data={sorted}
          keyExtractor={(i) => String(i.id)}
          contentContainerStyle={styles.list}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); void load(filter || undefined); }} tintColor={colors.primary} colors={[colors.primary]} />}
          ItemSeparatorComponent={() => <View style={{ height: spacing.sm + 2 }} />}
          ListEmptyComponent={<EmptyState icon="cart-outline" title={search ? 'Aucun résultat' : 'Aucune commande'} message={search ? 'Essayez un autre nom ou numéro.' : 'Partagez le lien de votre boutique pour recevoir vos premières commandes.'} />}
          renderItem={({ item, index }) => {
            const untreated = isUntreated(item.status);
            const canValidate = untreated && (SHOP_ORDER_NEXT[item.status] || []).includes('validated');
            return (
              <FadeIn index={index}>
                <Card
                  onPress={() => open(item)}
                  style={[styles.card, untreated && styles.cardNew]}
                  accessibilityLabel={`${untreated ? 'Nouvelle commande' : 'Commande'} ${item.reference}, ${item.customer_name}, ${formatMoney(item.total)}, ${SHOP_ORDER_STATUS_LABELS[item.status] || item.status}`}
                  accessibilityHint="Ouvre le détail de la commande"
                >
                  {untreated ? <View style={styles.newStripe} /> : null}
                  <View style={styles.head}>
                    <View style={[styles.icon, { backgroundColor: untreated ? '#FFEDD5' : colors.secondarySoft }]}>
                      <MaterialCommunityIcons name={untreated ? 'bell-ring-outline' : 'shopping-outline'} size={22} color={untreated ? colors.coral : colors.secondary} />
                    </View>
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text style={styles.customer} numberOfLines={1}>{item.customer_name}</Text>
                      <Text style={styles.ref} numberOfLines={1}>{item.reference} · {formatRelative(item.created_at)}</Text>
                    </View>
                    <Text style={styles.total}>{formatMoney(item.total)}</Text>
                  </View>
                  <View style={styles.metaRow}>
                    <Badge label={SHOP_ORDER_STATUS_LABELS[item.status] || item.status} tone={SHOP_ORDER_TONE[item.status] || 'neutral'} />
                    <Meta icon={isPickup(item.delivery_method) ? 'storefront-outline' : 'truck-outline'} text={isPickup(item.delivery_method) ? 'Retrait' : (DELIVERY_LABELS[item.delivery_method || ''] ? 'Livraison' : '—')} />
                    <Meta icon="package-variant-closed" text={`${item.items_count} art.`} />
                    {item.payment_method && item.payment_method !== 'cod' ? <Meta icon="cellphone" text={PAYMENT_METHOD_LABELS[item.payment_method] || item.payment_method} /> : null}
                  </View>
                  {accessible ? (
                    <View style={styles.actions}>
                      <Button size="sm" variant={canValidate ? 'ghost' : 'secondary'} label={canValidate ? 'Détail' : 'Ouvrir la commande'} icon="eye-outline" accessibilityHint="Ouvre le détail de la commande" onPress={() => open(item)} style={canValidate ? undefined : { flex: 1 }} />
                      {canValidate ? (
                        <Button
                          size="sm"
                          variant="primary"
                          label={SHOP_ORDER_ACTION.validated.label}
                          icon={SHOP_ORDER_ACTION.validated.icon as IconName}
                          onPress={() => void validate(item)}
                          loading={savingId === item.id}
                          disabled={savingId !== null && savingId !== item.id}
                          style={{ flex: 1 }}
                        />
                      ) : null}
                    </View>
                  ) : null}
                </Card>
              </FadeIn>
            );
          }}
        />
      )}
    </Page>
  );
}

function Meta({ icon, text }: { icon: IconName; text: string }) {
  return (
    <View style={styles.meta}>
      <MaterialCommunityIcons name={icon} size={14} color={colors.textMuted} />
      <Text style={styles.metaText} numberOfLines={1}>{text}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  pad: { padding: spacing.md, paddingBottom: 0 },
  list: { padding: spacing.md, paddingBottom: spacing.xxl, flexGrow: 1 },
  card: { overflow: 'hidden' },
  cardNew: { borderColor: '#FDBA74', borderWidth: 1.5, backgroundColor: '#FFFBF5' },
  newStripe: { position: 'absolute', left: 0, top: 0, bottom: 0, width: 4, backgroundColor: colors.coral },
  head: { flexDirection: 'row', alignItems: 'center', gap: spacing.md - 4 },
  icon: { width: 44, height: 44, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center' },
  customer: { ...type.heading, color: colors.text },
  ref: { ...type.caption, color: colors.textMuted, marginTop: 2 },
  total: { fontSize: 17, fontWeight: '800', color: colors.text },
  metaRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: spacing.sm + 2, marginTop: spacing.md - 4 },
  meta: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  metaText: { ...type.caption, color: colors.textMuted },
  actions: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.md - 4, alignItems: 'center' },
});
