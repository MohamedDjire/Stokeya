import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Linking, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import * as Print from 'expo-print';
import Page, { PageHeader } from '../components/ui/Page';
import { Avatar, Badge, Button, Card, Divider, KeyValue, LoadingView, Notice, SectionHeader, type IconName } from '../components/ui/kit';
import Sheet from '../components/ui/Sheet';
import {
  DELIVERY_LABELS,
  PAYMENT_METHOD_LABELS,
  PAYMENT_STATUS_LABELS,
  SHOP_ORDER_ACTION,
  SHOP_ORDER_NEXT,
  SHOP_ORDER_STATUS_LABELS,
  SHOP_ORDER_TONE,
  fetchPickingList,
  fetchShopOrder,
  formatItemOptions,
  isPickup,
  markShopOrderPaid,
  optionsForItem,
  orderAddress,
  stripOptionsNote,
  updateShopOrderItems,
  updateShopOrderStatus,
  type PickingList,
  type ShopOrder,
} from '../api/shop';
import { getApiErrorMessage } from '../api/errors';
import { useOrders } from '../orders/OrdersProvider';
import { BILLING_TEXT } from '../config/billing';
import { confirmAsync } from '../utils/alert';
import { formatDate, formatMoney, formatNumber, formatRelative } from '../utils/format';
import { success as hapticSuccess, tap } from '../utils/haptics';
import { useResponsive } from '../hooks/useResponsive';
import { TOUCH, colors, radius, spacing, type } from '../theme/colors';
import type { AppStackParamList } from '../navigation/types';

/** Étapes affichées dans la frise de suivi. */
const STEPS: Array<{ key: string; label: string; icon: IconName }> = [
  { key: 'pending', label: 'Reçue', icon: 'inbox-arrow-down' },
  { key: 'validated', label: 'Validée', icon: 'check-circle-outline' },
  { key: 'preparing', label: 'Préparation', icon: 'package-variant' },
  { key: 'ready', label: 'Prête', icon: 'check-all' },
  { key: 'delivered', label: 'Livrée', icon: 'truck-check-outline' },
];
const STEP_INDEX: Record<string, number> = {
  pending: 0, received: 0, validated: 1, accepted: 1, preparing: 2, ready: 3, shipped: 3, delivering: 3, delivered: 4, completed: 4,
};
const EDITABLE = ['pending', 'validated', 'preparing', 'received', 'accepted'];

const qtyNum = (q: string | number) => Number(q) || 0;

export default function ShopOrderDetailScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<AppStackParamList>>();
  const { params } = useRoute<RouteProp<AppStackParamList, 'ShopOrderDetail'>>();
  const { refresh: refreshPending } = useOrders();
  const { isTablet } = useResponsive();
  const [order, setOrder] = useState<ShopOrder | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [locked, setLocked] = useState(false);
  const [saving, setSaving] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<Record<number, number>>({});
  const [picking, setPicking] = useState<PickingList | null>(null);
  const [printOpen, setPrintOpen] = useState(false);
  const fade = useRef(new Animated.Value(0)).current;

  const load = useCallback(async () => {
    try {
      const o = await fetchShopOrder(params.orderId);
      setOrder(o);
      setError(null);
      setLocked(false);
      Animated.timing(fade, { toValue: 1, duration: 260, useNativeDriver: true }).start();
    } catch (err) {
      const status = (err as { response?: { status?: number } })?.response?.status;
      if (status === 403 || status === 402) setLocked(true);
      setError(getApiErrorMessage(err));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [params.orderId, fade]);

  useEffect(() => { void load(); }, [load]);

  const run = async (key: string, fn: () => Promise<ShopOrder>) => {
    setSaving(key);
    setError(null);
    try {
      await fn();
      hapticSuccess();
      setOrder(await fetchShopOrder(params.orderId));
      void refreshPending();
    } catch (err) {
      setError(getApiErrorMessage(err));
    } finally {
      setSaving(null);
    }
  };

  const changeStatus = async (status: string) => {
    if (!order) return;
    if (status === 'cancelled') {
      const ok = await confirmAsync('Annuler la commande ?', `La commande ${order.reference} sera annulée et le stock réservé libéré.`, 'Annuler la commande', true);
      if (!ok) return;
    }
    await run(status, () => updateShopOrderStatus(order.id, status));
  };

  const confirmPaid = () => order && run('paid', () => markShopOrderPaid(order.id, order.payment_reference));

  const startEdit = () => {
    if (!order?.items) return;
    tap();
    setDraft(Object.fromEntries(order.items.map((i) => [i.id, qtyNum(i.quantity)])));
    setEditing(true);
  };

  const saveEdit = async () => {
    if (!order?.items) return;
    const changed = order.items.some((i) => draft[i.id] !== qtyNum(i.quantity));
    if (!changed) { setEditing(false); return; }
    const items = order.items
      .map((i) => ({
        product_id: i.product,
        quantity: draft[i.id] ?? qtyNum(i.quantity),
        unit_price: Number(i.unit_price),
        discount: Number(i.discount || 0),
        options: i.options,
      }))
      .filter((i) => i.quantity > 0);
    if (!items.length) {
      setError('Une commande doit garder au moins un article. Pour tout retirer, annulez la commande.');
      return;
    }
    const ok = await confirmAsync('Modifier la commande ?', 'Le client sera prévenu du nouveau montant.', 'Enregistrer');
    if (!ok) return;
    await run('items', () => updateShopOrderItems(order.id, items));
    setEditing(false);
  };

  const showPicking = async () => {
    if (!order) return;
    try {
      setPicking(await fetchPickingList(order.id));
    } catch (err) {
      setError(getApiErrorMessage(err));
    }
  };

  const print = async (title: string) => {
    if (!order) return;
    setPrintOpen(false);
    try {
      await Print.printAsync({ html: orderHtml(order, title) });
    } catch {
      // impression annulée
    }
  };

  const note = order ? stripOptionsNote(order.client_note || order.comment) : '';
  const phone = order?.customer_phone || '';
  const wa = (order?.whatsapp || phone).replace(/\D/g, '');
  const address = order ? orderAddress(order) : '';
  const next = order ? (SHOP_ORDER_NEXT[order.status] || []) : [];
  const primary = next.find((s) => s !== 'cancelled');
  const canCancel = next.includes('cancelled');
  const needsPayment = !!order && order.payment_status !== 'paid' && order.payment_method !== 'cod' && order.status !== 'cancelled';
  const canEdit = !!order && EDITABLE.includes(order.status) && !!order.items?.length;
  const cancelled = order?.status === 'cancelled' || order?.status === 'refused';
  const step = order ? (STEP_INDEX[order.status] ?? 0) : 0;

  const draftTotal = useMemo(() => {
    if (!order?.items) return 0;
    return order.items.reduce((s, i) => s + (draft[i.id] ?? qtyNum(i.quantity)) * Number(i.unit_price) - Number(i.discount || 0), 0);
  }, [order, draft]);

  const footer = order && !locked && (primary || canCancel || needsPayment || editing) ? (
    editing ? (
      <>
        <Button label="Annuler" variant="outline" onPress={() => setEditing(false)} style={{ flex: 1 }} />
        <Button label={`Enregistrer · ${formatMoney(draftTotal)}`} icon="content-save-outline" onPress={() => void saveEdit()} loading={saving === 'items'} style={{ flex: 2 }} />
      </>
    ) : (
      <View style={[styles.footer, isTablet && styles.footerWide]}>
        {needsPayment ? (
          <Button
            label="Confirmer le paiement"
            icon="cash-check"
            variant={primary ? 'secondary' : 'primary'}
            onPress={() => void confirmPaid()}
            loading={saving === 'paid'}
            style={isTablet ? { flex: 1 } : undefined}
            fullWidth
          />
        ) : null}
        <View style={styles.footerRow}>
          {canCancel ? (
            <Button label="Annuler" icon="close" variant="danger" onPress={() => void changeStatus('cancelled')} loading={saving === 'cancelled'} disabled={!!saving && saving !== 'cancelled'} style={{ flex: 1 }} />
          ) : null}
          {primary ? (
            <Button
              label={SHOP_ORDER_ACTION[primary]?.label || SHOP_ORDER_STATUS_LABELS[primary]}
              icon={(SHOP_ORDER_ACTION[primary]?.icon || 'arrow-right') as IconName}
              size="lg"
              onPress={() => void changeStatus(primary)}
              loading={saving === primary}
              disabled={!!saving && saving !== primary}
              style={{ flex: 2 }}
            />
          ) : null}
        </View>
      </View>
    )
  ) : undefined;

  return (
    <Page
      header={(
        <PageHeader
          title={order ? order.reference : 'Commande'}
          subtitle={order ? `${formatRelative(order.created_at)} · ${formatDate(order.created_at, true)}` : undefined}
          actions={order && !locked ? [
            { icon: 'printer-outline', label: 'Imprimer un document', onPress: () => setPrintOpen(true) },
          ] : []}
        />
      )}
      refreshing={refreshing}
      onRefresh={() => { setRefreshing(true); void load(); }}
      footer={footer}
    >
      {loading ? <LoadingView label="Ouverture de la commande…" /> : null}

      {locked ? (
        <Notice
          tone="warning"
          title="Détail verrouillé"
          message={BILLING_TEXT.shopLocked}
          action={BILLING_TEXT.plansLink}
          onAction={BILLING_TEXT.plansLink ? () => navigation.navigate('Subscription') : undefined}
        />
      ) : error ? (
        <View style={{ marginBottom: spacing.md }}><Notice tone="error" message={error} /></View>
      ) : null}

      {order && !locked ? (
        <Animated.View style={{ opacity: fade, transform: [{ translateY: fade.interpolate({ inputRange: [0, 1], outputRange: [12, 0] }) }] }}>
          {/* Statut + frise */}
          <Card style={styles.statusCard}>
            <View style={styles.statusHead}>
              <View style={{ flex: 1 }}>
                <Text style={styles.overline}>STATUT</Text>
                <Text style={styles.statusLabel}>{SHOP_ORDER_STATUS_LABELS[order.status] || order.status}</Text>
              </View>
              <View style={{ alignItems: 'flex-end' }}>
                <Text style={styles.overline}>TOTAL</Text>
                <Text style={styles.total} accessibilityLabel={`Total ${formatMoney(order.total)}`}>{formatMoney(order.total)}</Text>
              </View>
            </View>
            {cancelled ? (
              <Notice tone="error" message="Cette commande a été annulée." />
            ) : (
              <View style={styles.steps} accessible accessibilityLabel={`Étape ${step + 1} sur ${STEPS.length} : ${STEPS[step].label}`}>
                {STEPS.map((s, i) => {
                  const done = i < step || order.status === 'completed';
                  const current = i === step && order.status !== 'completed';
                  return (
                    <View key={s.key} style={styles.step}>
                      {i > 0 ? <View style={[styles.stepLine, (done || current) && styles.stepLineOn]} /> : null}
                      <View style={[styles.stepDot, done && styles.stepDotDone, current && styles.stepDotCurrent]}>
                        <MaterialCommunityIcons name={done ? 'check' : s.icon} size={15} color={done || current ? '#fff' : colors.textSubtle} />
                      </View>
                      <Text style={[styles.stepText, (done || current) && styles.stepTextOn]} numberOfLines={1}>{s.label}</Text>
                    </View>
                  );
                })}
              </View>
            )}
          </Card>

          {order.adjustment_note ? <View style={{ marginTop: spacing.md }}><Notice tone="warning" title="Commande ajustée" message={order.adjustment_note} /></View> : null}

          {/* Client */}
          <SectionHeader title="Client" />
          <Card>
            <View style={styles.customer}>
              <Avatar name={order.customer_name} size={52} />
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={styles.customerName} numberOfLines={2}>{order.customer_name}</Text>
                {phone ? <Text style={styles.customerPhone} selectable>{phone}</Text> : null}
                {order.email ? <Text style={styles.muted} numberOfLines={1} selectable>{order.email}</Text> : null}
              </View>
            </View>
            {phone ? (
              <View style={styles.contact}>
                <ContactButton icon="phone" label="Appeler" color={colors.primary} onPress={() => void Linking.openURL(`tel:${phone}`)} />
                <ContactButton icon="whatsapp" label="WhatsApp" color="#16A34A" onPress={() => void Linking.openURL(`https://wa.me/${wa}?text=${encodeURIComponent(`Bonjour ${order.first_name || ''}, au sujet de votre commande ${order.reference}`)}`)} />
                <ContactButton icon="message-text-outline" label="SMS" color={colors.info} onPress={() => void Linking.openURL(`sms:${phone}`)} />
              </View>
            ) : null}
            {address || order.landmark ? (
              <Pressable
                onPress={() => void Linking.openURL(Platform.select({ ios: `maps:0,0?q=${encodeURIComponent(address)}`, default: `https://maps.google.com/?q=${encodeURIComponent(address)}` }))}
                accessibilityRole="link"
                accessibilityLabel={`Adresse : ${address}. Ouvrir dans les cartes`}
                style={({ pressed }) => [styles.address, pressed && { opacity: 0.7 }]}
              >
                <MaterialCommunityIcons name="map-marker-outline" size={20} color={colors.coral} />
                <View style={{ flex: 1 }}>
                  {address ? <Text style={styles.addressText}>{address}</Text> : null}
                  {order.landmark ? <Text style={styles.muted}>Repère : {order.landmark}</Text> : null}
                </View>
                <MaterialCommunityIcons name="open-in-new" size={18} color={colors.textSubtle} />
              </Pressable>
            ) : null}
          </Card>

          {/* Livraison et paiement */}
          <View style={[styles.duo, isTablet && { flexDirection: 'row' }]}>
            <InfoTile
              icon={isPickup(order.delivery_method) ? 'storefront-outline' : 'truck-delivery-outline'}
              label="Livraison"
              value={DELIVERY_LABELS[order.delivery_method || ''] || order.delivery_method || '—'}
            />
            <InfoTile
              icon={order.payment_method === 'cod' ? 'cash' : 'cellphone-nfc'}
              label={PAYMENT_METHOD_LABELS[order.payment_method || ''] || order.payment_method || 'Paiement'}
              value={PAYMENT_STATUS_LABELS[order.payment_status || ''] || order.payment_status || '—'}
              tone={order.payment_status === 'paid' ? 'success' : 'warning'}
              extra={order.payment_reference ? `Réf. ${order.payment_reference}` : undefined}
            />
          </View>

          {note ? (
            <View style={styles.note} accessible accessibilityLabel={`Note du client : ${note}`}>
              <MaterialCommunityIcons name="message-reply-text-outline" size={20} color={colors.warning} />
              <Text style={styles.noteText}>« {note} »</Text>
            </View>
          ) : null}

          {/* Articles */}
          <SectionHeader
            title={`Articles (${order.items?.length ?? order.items_count})`}
            action={canEdit && !editing ? 'Modifier' : undefined}
            onAction={canEdit && !editing ? startEdit : undefined}
          />
          <Card padded={false}>
            {(order.items || []).map((item, idx) => {
              const vars = formatItemOptions(optionsForItem(item, order.client_note || order.comment));
              const q = editing ? (draft[item.id] ?? 0) : qtyNum(item.quantity);
              const lineTotal = editing ? q * Number(item.unit_price) - Number(item.discount || 0) : Number(item.total);
              return (
                <View key={item.id}>
                  {idx > 0 ? <Divider style={{ marginLeft: spacing.md }} /> : null}
                  <View style={[styles.line, editing && q === 0 && { opacity: 0.45 }]}>
                    <View style={styles.qtyBubble}><Text style={styles.qtyBubbleText}>{formatNumber(q)}×</Text></View>
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text style={styles.lineName} numberOfLines={2}>{item.product_name}</Text>
                      {vars ? <Text style={styles.lineVars} numberOfLines={1}>{vars}</Text> : null}
                      <Text style={styles.muted} numberOfLines={1}>
                        {formatMoney(item.unit_price)} / unité{item.location_hint ? ` · ${item.location_hint}` : ''}
                      </Text>
                    </View>
                    {editing ? (
                      <View style={styles.stepper}>
                        <StepBtn icon="minus" label={`Retirer un ${item.product_name}`} onPress={() => setDraft((d) => ({ ...d, [item.id]: Math.max(0, (d[item.id] ?? 0) - 1) }))} />
                        <Text style={styles.stepperVal}>{formatNumber(q)}</Text>
                        <StepBtn icon="plus" label={`Ajouter un ${item.product_name}`} onPress={() => setDraft((d) => ({ ...d, [item.id]: (d[item.id] ?? 0) + 1 }))} />
                      </View>
                    ) : (
                      <Text style={styles.lineTotal}>{formatMoney(lineTotal)}</Text>
                    )}
                  </View>
                </View>
              );
            })}
            <View style={styles.totals}>
              {Number(order.subtotal) && Number(order.subtotal) !== Number(order.total) ? <KeyValue label="Sous-total" value={formatMoney(order.subtotal)} /> : null}
              {Number(order.discount_amount) > 0 ? <KeyValue label="Remise" value={`− ${formatMoney(order.discount_amount)}`} color={colors.success} /> : null}
              {Number(order.tax_amount) > 0 ? <KeyValue label="TVA" value={formatMoney(order.tax_amount)} /> : null}
              {Number(order.delivery_fee) > 0 ? <KeyValue label="Livraison" value={formatMoney(order.delivery_fee)} /> : null}
              <KeyValue label="Total" value={formatMoney(editing ? draftTotal + Number(order.delivery_fee || 0) - Number(order.discount_amount || 0) + Number(order.tax_amount || 0) : order.total)} strong />
            </View>
          </Card>

          {(order.status === 'validated' || order.status === 'preparing' || order.status === 'accepted') && !editing ? (
            <Button label="Liste de préparation" icon="clipboard-list-outline" variant="outline" onPress={() => void showPicking()} style={{ marginTop: spacing.md }} fullWidth />
          ) : null}

          {/* Historique */}
          {(order.status_history || []).length > 0 ? (
            <>
              <SectionHeader title="Historique" />
              <Card>
                {[...(order.status_history || [])].reverse().map((h, i, arr) => (
                  <View key={`${h.at}-${i}`} style={styles.event}>
                    <View style={styles.eventRail}>
                      <View style={[styles.eventDot, i === 0 && { backgroundColor: colors.primary }]} />
                      {i < arr.length - 1 ? <View style={styles.eventLine} /> : null}
                    </View>
                    <View style={{ flex: 1, paddingBottom: i < arr.length - 1 ? spacing.md : 0 }}>
                      <Text style={styles.eventTitle}>{SHOP_ORDER_STATUS_LABELS[h.status] || h.status}</Text>
                      <Text style={styles.muted}>{formatDate(h.at, true)}{h.by ? ` · ${h.by}` : ''}</Text>
                      {h.note ? <Text style={styles.eventNote}>{h.note}</Text> : null}
                    </View>
                  </View>
                ))}
              </Card>
            </>
          ) : null}

          <View style={styles.metaFoot}>
            {order.branch_name ? <Badge label={order.branch_name} icon="store-outline" /> : null}
            {order.stock_reserved ? <Badge label="Stock réservé" tone="info" icon="lock-outline" /> : null}
            {order.stock_deducted ? <Badge label="Stock déduit" tone="success" icon="check" /> : null}
            {order.sale ? <Badge label={`Vente #${order.sale}`} tone="primary" icon="receipt" /> : null}
          </View>
        </Animated.View>
      ) : null}

      <Sheet visible={!!picking} title="Liste de préparation" subtitle={picking ? `${picking.reference} · ${picking.customer}` : undefined} onClose={() => setPicking(null)}>
        {picking?.lines.map((l, i) => (
          <View key={i} style={styles.pick}>
            <View style={styles.qtyBubble}><Text style={styles.qtyBubbleText}>{formatNumber(l.quantity)}</Text></View>
            <View style={{ flex: 1 }}>
              <Text style={styles.lineName}>{l.product_name}{formatItemOptions(l.options) ? ` · ${formatItemOptions(l.options)}` : ''}</Text>
              <Text style={styles.muted}>{[l.packaging, l.location ? `Emplacement ${l.location}` : '', l.sku].filter(Boolean).join(' · ')}</Text>
            </View>
          </View>
        ))}
      </Sheet>

      <Sheet visible={printOpen} title="Imprimer ou partager" subtitle={order?.reference} onClose={() => setPrintOpen(false)}>
        <View style={{ gap: spacing.sm }}>
          <Button label="Bon de commande" icon="file-document-outline" variant="outline" onPress={() => void print('Bon de commande')} fullWidth />
          <Button label="Bon de livraison" icon="truck-outline" variant="outline" onPress={() => void print('Bon de livraison')} fullWidth />
          <Button label="Facture" icon="receipt" variant="outline" onPress={() => void print('Facture')} fullWidth />
        </View>
      </Sheet>
    </Page>
  );
}

function ContactButton({ icon, label, color, onPress }: { icon: IconName; label: string; color: string; onPress: () => void }) {
  return (
    <Pressable
      onPress={() => { tap(); onPress(); }}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => [styles.contactBtn, { backgroundColor: `${color}14` }, pressed && { transform: [{ scale: 0.96 }], opacity: 0.8 }]}
    >
      <MaterialCommunityIcons name={icon} size={22} color={color} />
      <Text style={[styles.contactText, { color }]}>{label}</Text>
    </Pressable>
  );
}

function StepBtn({ icon, label, onPress }: { icon: IconName; label: string; onPress: () => void }) {
  return (
    <Pressable onPress={() => { tap(); onPress(); }} accessibilityRole="button" accessibilityLabel={label} hitSlop={6} style={({ pressed }) => [styles.stepBtn, pressed && { backgroundColor: colors.primarySoft }]}>
      <MaterialCommunityIcons name={icon} size={18} color={colors.primaryDark} />
    </Pressable>
  );
}

function InfoTile({ icon, label, value, tone, extra }: { icon: IconName; label: string; value: string; tone?: 'success' | 'warning'; extra?: string }) {
  return (
    <Card style={{ flex: 1 }}>
      <View style={styles.infoHead}>
        <MaterialCommunityIcons name={icon} size={20} color={colors.secondary} />
        <Text style={styles.infoLabel} numberOfLines={1}>{label}</Text>
      </View>
      {tone ? <Badge label={value} tone={tone} style={{ marginTop: spacing.sm }} /> : <Text style={styles.infoValue}>{value}</Text>}
      {extra ? <Text style={[styles.muted, { marginTop: 4 }]}>{extra}</Text> : null}
    </Card>
  );
}

function esc(s: unknown) {
  return String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c] as string));
}

function orderHtml(o: ShopOrder, title: string) {
  const note = stripOptionsNote(o.client_note || o.comment);
  const rows = (o.items || []).map((i) => {
    const vars = formatItemOptions(optionsForItem(i, o.client_note || o.comment));
    return `<tr><td>${esc(i.product_name)}${vars ? ` <small>${esc(vars)}</small>` : ''}</td><td class="r">${esc(formatNumber(i.quantity))}</td><td class="r">${esc(formatMoney(i.unit_price))}</td><td class="r">${esc(formatMoney(i.total))}</td></tr>`;
  }).join('');
  const line = (label: string, v?: string, neg = false) => (Number(v) > 0 ? `<div>${label} : ${neg ? '− ' : ''}${esc(formatMoney(v))}</div>` : '');
  return `<!doctype html><html><head><meta charset="utf-8"/><title>${esc(title)} ${esc(o.reference)}</title>
<style>body{font-family:-apple-system,Segoe UI,Roboto,Arial,sans-serif;padding:28px;color:#0B1F3A}
h1{font-size:22px;margin:0}.muted{color:#556274;font-size:13px}.grid{display:flex;gap:24px;margin:18px 0}
.grid>div{flex:1;font-size:13px;line-height:1.5}table{width:100%;border-collapse:collapse;margin-top:8px}
th,td{border-bottom:1px solid #E2E8F0;padding:9px 6px;font-size:13px;text-align:left}th{background:#F4F7F8}
.r{text-align:right}.tot{margin-top:14px;text-align:right;font-size:13px;line-height:1.7}.big{font-size:18px;font-weight:800}</style></head><body>
<h1>${esc(title)}</h1><div class="muted">${esc(o.reference)} · ${esc(formatDate(o.created_at, true))}</div>
<div class="grid"><div><strong>Client</strong><br/>${esc(o.customer_name)}<br/>${esc(o.customer_phone)}<br/>${esc(orderAddress(o))}</div>
<div><strong>Commande</strong><br/>Statut : ${esc(SHOP_ORDER_STATUS_LABELS[o.status] || o.status)}<br/>
Paiement : ${esc(PAYMENT_METHOD_LABELS[o.payment_method || ''] || o.payment_method)} (${esc(PAYMENT_STATUS_LABELS[o.payment_status || ''] || o.payment_status || '—')})<br/>
Livraison : ${esc(DELIVERY_LABELS[o.delivery_method || ''] || o.delivery_method)}</div></div>
<table><thead><tr><th>Produit</th><th class="r">Qté</th><th class="r">Prix</th><th class="r">Total</th></tr></thead><tbody>${rows}</tbody></table>
<div class="tot">${line('Sous-total', o.subtotal)}${line('Remise', o.discount_amount, true)}${line('TVA', o.tax_amount)}${line('Livraison', o.delivery_fee)}
<div class="big">TOTAL : ${esc(formatMoney(o.total))}</div></div>
${note ? `<p><strong>Note du client :</strong> ${esc(note)}</p>` : ''}
${title === 'Bon de livraison' ? '<p style="margin-top:48px">Signature du client : ______________________</p>' : ''}
</body></html>`;
}

const styles = StyleSheet.create({
  statusCard: { gap: spacing.md },
  statusHead: { flexDirection: 'row', alignItems: 'flex-end' },
  overline: { ...type.overline, color: colors.textSubtle },
  statusLabel: { ...type.title, color: colors.text, marginTop: 2 },
  total: { fontSize: 24, lineHeight: 30, fontWeight: '800', color: colors.primaryDark, letterSpacing: -0.4 },
  steps: { flexDirection: 'row', alignItems: 'flex-start' },
  step: { flex: 1, alignItems: 'center' },
  stepLine: { position: 'absolute', top: 14, right: '50%', width: '100%', height: 3, backgroundColor: colors.border, borderRadius: 2 },
  stepLineOn: { backgroundColor: colors.primary },
  stepDot: {
    width: 30, height: 30, borderRadius: 15, backgroundColor: colors.surface, borderWidth: 2, borderColor: colors.border,
    alignItems: 'center', justifyContent: 'center',
  },
  stepDotDone: { backgroundColor: colors.primary, borderColor: colors.primary },
  stepDotCurrent: { backgroundColor: colors.coral, borderColor: '#FED7AA', borderWidth: 3 },
  stepText: { fontSize: 11, fontWeight: '600', color: colors.textSubtle, marginTop: 6 },
  stepTextOn: { color: colors.text, fontWeight: '800' },

  customer: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  customerName: { ...type.heading, color: colors.text },
  customerPhone: { ...type.bodyStrong, color: colors.primaryDark, marginTop: 2 },
  muted: { ...type.small, color: colors.textMuted },
  contact: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.md },
  contactBtn: { flex: 1, minHeight: 64, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center', gap: 4 },
  contactText: { fontSize: 12.5, fontWeight: '800' },
  address: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.sm + 2, marginTop: spacing.md, padding: spacing.md - 4,
    borderRadius: radius.md, backgroundColor: colors.surfaceAlt, borderWidth: 1, borderColor: colors.border,
  },
  addressText: { ...type.bodyStrong, color: colors.text },

  duo: { gap: spacing.sm + 2, marginTop: spacing.md },
  infoHead: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  infoLabel: { ...type.caption, color: colors.textMuted, flex: 1 },
  infoValue: { ...type.bodyStrong, color: colors.text, marginTop: spacing.sm },

  note: {
    flexDirection: 'row', gap: spacing.sm + 2, marginTop: spacing.md, padding: spacing.md - 2, borderRadius: radius.md,
    backgroundColor: colors.warningSoft, borderLeftWidth: 4, borderLeftColor: colors.accent,
  },
  noteText: { flex: 1, ...type.body, color: colors.text, fontStyle: 'italic' },

  line: { flexDirection: 'row', alignItems: 'center', gap: spacing.md - 4, padding: spacing.md, minHeight: 72 },
  qtyBubble: { minWidth: 40, height: 40, paddingHorizontal: 6, borderRadius: radius.sm + 2, backgroundColor: colors.secondarySoft, alignItems: 'center', justifyContent: 'center' },
  qtyBubbleText: { fontSize: 14, fontWeight: '800', color: colors.secondary },
  lineName: { ...type.bodyStrong, color: colors.text },
  lineVars: { ...type.caption, color: colors.primaryDark, marginTop: 1 },
  lineTotal: { fontSize: 15, fontWeight: '800', color: colors.text },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: 2, backgroundColor: colors.surfaceAlt, borderRadius: radius.pill, borderWidth: 1, borderColor: colors.border },
  stepBtn: { width: TOUCH - 8, height: TOUCH - 8, borderRadius: (TOUCH - 8) / 2, alignItems: 'center', justifyContent: 'center' },
  stepperVal: { minWidth: 26, textAlign: 'center', fontSize: 15, fontWeight: '800', color: colors.text },
  totals: { paddingHorizontal: spacing.md, paddingVertical: spacing.sm, backgroundColor: colors.surfaceAlt, borderTopWidth: 1, borderTopColor: colors.border, borderBottomLeftRadius: radius.lg, borderBottomRightRadius: radius.lg },

  event: { flexDirection: 'row', gap: spacing.md - 4 },
  eventRail: { alignItems: 'center', width: 14 },
  eventDot: { width: 12, height: 12, borderRadius: 6, backgroundColor: colors.borderStrong, marginTop: 4 },
  eventLine: { flex: 1, width: 2, backgroundColor: colors.border, marginTop: 2 },
  eventTitle: { ...type.bodyStrong, color: colors.text },
  eventNote: { ...type.small, color: colors.textMuted, marginTop: 2, fontStyle: 'italic' },

  metaFoot: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginTop: spacing.lg },
  pick: { flexDirection: 'row', gap: spacing.md - 4, alignItems: 'center', paddingVertical: spacing.sm + 2, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },

  footer: { flex: 1, gap: spacing.sm },
  footerWide: { flexDirection: 'row-reverse' },
  footerRow: { flexDirection: 'row', gap: spacing.sm, flex: 1 },
});
