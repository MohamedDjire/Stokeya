import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, PanResponder, Pressable, StyleSheet, Text, View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { ShopOrder } from '../api/shop';
import { navigationRef, openOrder } from '../navigation/ref';
import { colors, radius, shadow, spacing } from '../theme/colors';
import { formatMoney } from '../utils/format';
import { tap } from '../utils/haptics';

const AUTO_HIDE_MS = 12_000;

/** Bandeau « Nouvelle commande » qui glisse depuis le haut, au-dessus de tous les écrans. */
export default function NewOrderBanner({ orders, onDismiss }: { orders: ShopOrder[]; onDismiss: () => void }) {
  const insets = useSafeAreaInsets();
  const y = useRef(new Animated.Value(-220)).current;
  const pulse = useRef(new Animated.Value(0)).current;
  const [shown, setShown] = useState<ShopOrder[]>([]);
  const visible = orders.length > 0;

  const hide = (after?: () => void) => {
    Animated.timing(y, { toValue: -220, duration: 220, easing: Easing.in(Easing.cubic), useNativeDriver: true })
      .start(() => { setShown([]); onDismiss(); after?.(); });
  };

  useEffect(() => {
    if (!visible) return undefined;
    setShown(orders);
    y.setValue(-220);
    Animated.spring(y, { toValue: 0, useNativeDriver: true, damping: 16, stiffness: 160, mass: 0.9 }).start();
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(pulse, { toValue: 1, duration: 700, useNativeDriver: true }),
      Animated.timing(pulse, { toValue: 0, duration: 700, useNativeDriver: true }),
    ]));
    loop.start();
    const first = orders[0];
    AccessibilityInfo.announceForAccessibility?.(
      orders.length > 1 ? `${orders.length} nouvelles commandes en ligne` : `Nouvelle commande de ${first.customer_name}, ${formatMoney(first.total)}`,
    );
    const t = setTimeout(() => hide(), AUTO_HIDE_MS);
    return () => { clearTimeout(t); loop.stop(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [orders]);

  // Glisser vers le haut pour fermer.
  const pan = useRef(PanResponder.create({
    onMoveShouldSetPanResponder: (_e, g) => Math.abs(g.dy) > 6,
    onPanResponderMove: (_e, g) => { if (g.dy < 0) y.setValue(g.dy); },
    onPanResponderRelease: (_e, g) => {
      if (g.dy < -40) hide();
      else Animated.spring(y, { toValue: 0, useNativeDriver: true }).start();
    },
  })).current;

  if (!shown.length) return null;
  const first = shown[0];
  const many = shown.length > 1;
  const total = shown.reduce((s, o) => s + Number(o.total || 0), 0);

  const open = () => {
    tap();
    hide(() => {
      if (many) { if (navigationRef.isReady()) navigationRef.navigate('ShopOrders'); }
      else openOrder(first.id);
    });
  };

  const scale = pulse.interpolate({ inputRange: [0, 1], outputRange: [1, 1.18] });

  return (
    <Animated.View
      pointerEvents="box-none"
      style={[styles.wrap, { paddingTop: insets.top + spacing.sm, transform: [{ translateY: y }] }]}
      {...pan.panHandlers}
    >
      <Pressable
        onPress={open}
        accessibilityRole="button"
        accessibilityLabel={many ? `${shown.length} nouvelles commandes, ouvrir la liste` : `Nouvelle commande ${first.reference} de ${first.customer_name}, ${formatMoney(first.total)}. Ouvrir`}
        style={({ pressed }) => [styles.card, shadow(3), pressed && { transform: [{ scale: 0.98 }] }]}
      >
        <Animated.View style={[styles.icon, { transform: [{ scale }] }]}>
          <MaterialCommunityIcons name="shopping" size={24} color="#fff" />
        </Animated.View>
        <View style={styles.body}>
          <Text style={styles.kicker} numberOfLines={1}>
            {many ? `${shown.length} NOUVELLES COMMANDES` : 'NOUVELLE COMMANDE'}
          </Text>
          <Text style={styles.title} numberOfLines={1}>
            {many ? `${formatMoney(total)} au total` : `${first.customer_name} · ${formatMoney(first.total)}`}
          </Text>
          <Text style={styles.sub} numberOfLines={1}>
            {many ? 'Touchez pour les traiter' : `${first.reference} · ${first.items_count} article(s) · Touchez pour ouvrir`}
          </Text>
        </View>
        <Pressable onPress={() => hide()} hitSlop={12} accessibilityRole="button" accessibilityLabel="Fermer l’alerte" style={styles.close}>
          <MaterialCommunityIcons name="close" size={20} color="rgba(255,255,255,0.8)" />
        </Pressable>
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', top: 0, left: 0, right: 0, paddingHorizontal: spacing.md, zIndex: 1000, elevation: 1000, alignItems: 'center' },
  card: {
    width: '100%', maxWidth: 560, flexDirection: 'row', alignItems: 'center', gap: spacing.md - 4,
    padding: spacing.md - 2, borderRadius: radius.lg, backgroundColor: colors.secondary,
    borderWidth: 1, borderColor: 'rgba(255,255,255,0.08)',
  },
  icon: { width: 46, height: 46, borderRadius: 23, backgroundColor: colors.coral, alignItems: 'center', justifyContent: 'center' },
  body: { flex: 1, minWidth: 0 },
  kicker: { fontSize: 11, fontWeight: '800', letterSpacing: 0.8, color: '#FDBA74' },
  title: { fontSize: 16, fontWeight: '800', color: '#fff', marginTop: 1 },
  sub: { fontSize: 12.5, color: 'rgba(255,255,255,0.75)', marginTop: 1 },
  close: { padding: 4 },
});
