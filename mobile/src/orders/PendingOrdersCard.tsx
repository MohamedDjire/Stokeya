import { useEffect, useRef } from 'react';
import { Animated, Pressable, StyleSheet, Text, View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useOrders } from './OrdersProvider';
import { openOrder, navigationRef } from '../navigation/ref';
import { colors, radius, shadow, spacing, type } from '../theme/colors';
import { formatMoney, formatRelative } from '../utils/format';
import { tap } from '../utils/haptics';
import FadeIn from '../components/ui/FadeIn';

/** Carte « Commandes en ligne à valider », affichée en tête de l'accueil. */
export default function PendingOrdersCard() {
  const { pending, pendingCount } = useOrders();
  const pulse = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!pendingCount) return undefined;
    const loop = Animated.loop(Animated.timing(pulse, { toValue: 1, duration: 1400, useNativeDriver: true }));
    loop.start();
    return () => loop.stop();
  }, [pendingCount, pulse]);

  if (!pendingCount) return null;
  const total = pending.reduce((s, o) => s + Number(o.total || 0), 0);

  return (
    <FadeIn>
      <View style={[styles.card, shadow(2)]}>
        <View style={styles.head}>
          <View style={styles.dotWrap}>
            <Animated.View
              style={[styles.halo, {
                opacity: pulse.interpolate({ inputRange: [0, 1], outputRange: [0.6, 0] }),
                transform: [{ scale: pulse.interpolate({ inputRange: [0, 1], outputRange: [1, 2.4] }) }],
              }]}
            />
            <View style={styles.dot} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.title} accessibilityRole="header">
              {pendingCount} commande{pendingCount > 1 ? 's' : ''} en ligne à valider
            </Text>
            <Text style={styles.sub}>{formatMoney(total)} en attente · vos clients attendent</Text>
          </View>
        </View>
        {pending.slice(0, 3).map((o) => (
          <Pressable
            key={o.id}
            onPress={() => { tap(); openOrder(o.id); }}
            accessibilityRole="button"
            accessibilityLabel={`Commande ${o.reference} de ${o.customer_name}, ${formatMoney(o.total)}, ${formatRelative(o.created_at)}. Ouvrir`}
            style={({ pressed }) => [styles.row, pressed && styles.rowPressed]}
          >
            <MaterialCommunityIcons name="shopping-outline" size={20} color="#FDBA74" />
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={styles.rowName} numberOfLines={1}>{o.customer_name}</Text>
              <Text style={styles.rowMeta} numberOfLines={1}>{o.reference} · {formatRelative(o.created_at)} · {o.items_count} art.</Text>
            </View>
            <Text style={styles.rowTotal}>{formatMoney(o.total)}</Text>
            <MaterialCommunityIcons name="chevron-right" size={20} color="rgba(255,255,255,0.6)" />
          </Pressable>
        ))}
        <Pressable
          onPress={() => { tap(); if (navigationRef.isReady()) navigationRef.navigate('ShopOrders'); }}
          accessibilityRole="button"
          style={({ pressed }) => [styles.all, pressed && { opacity: 0.85 }]}
        >
          <Text style={styles.allText}>{pendingCount > 3 ? `Voir les ${pendingCount} commandes` : 'Traiter les commandes'}</Text>
          <MaterialCommunityIcons name="arrow-right" size={18} color={colors.secondary} />
        </Pressable>
      </View>
    </FadeIn>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: '#7C2D12', borderRadius: radius.xl, padding: spacing.md, marginBottom: spacing.md, gap: spacing.xs },
  head: { flexDirection: 'row', alignItems: 'center', gap: spacing.md - 4, marginBottom: spacing.sm },
  dotWrap: { width: 22, height: 22, alignItems: 'center', justifyContent: 'center' },
  halo: { position: 'absolute', width: 14, height: 14, borderRadius: 7, backgroundColor: '#FB923C' },
  dot: { width: 12, height: 12, borderRadius: 6, backgroundColor: '#FB923C', borderWidth: 2, borderColor: '#fff' },
  title: { ...type.heading, color: '#fff' },
  sub: { ...type.small, color: 'rgba(255,255,255,0.78)', marginTop: 1 },
  row: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.md - 4, minHeight: 56,
    paddingHorizontal: spacing.md - 4, borderRadius: radius.md, backgroundColor: 'rgba(255,255,255,0.08)',
  },
  rowPressed: { backgroundColor: 'rgba(255,255,255,0.16)' },
  rowName: { fontSize: 15, fontWeight: '700', color: '#fff' },
  rowMeta: { fontSize: 12, color: 'rgba(255,255,255,0.7)', marginTop: 1 },
  rowTotal: { fontSize: 15, fontWeight: '800', color: '#fff' },
  all: {
    marginTop: spacing.sm, minHeight: 48, borderRadius: radius.md, backgroundColor: '#fff',
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.sm,
  },
  allText: { fontSize: 15, fontWeight: '800', color: colors.secondary },
});
