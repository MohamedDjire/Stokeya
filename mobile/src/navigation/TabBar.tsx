import { useEffect, useRef, useState, type ComponentProps } from 'react';
import { Animated, Easing, Keyboard, Platform, Pressable, StyleSheet, Text, View, type LayoutChangeEvent } from 'react-native';
import type { BottomTabBarProps } from '@react-navigation/bottom-tabs';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { colors, shadow } from '../theme/colors';
import { tap } from '../utils/haptics';

type IconName = ComponentProps<typeof MaterialCommunityIcons>['name'];

export type TabMeta = {
  label: string;
  icon: IconName;
  iconOn: IconName;
  /** Onglet mis en avant au centre (Caisse). */
  primary?: boolean;
  badge?: number;
};

const BAR_HEIGHT = 64;
const CENTER = 58;

/**
 * Barre d'onglets Stokeya : carte flottante arrondie, pastille active qui glisse d'un
 * onglet à l'autre, icônes qui rebondissent, et bouton « Caisse » central en relief.
 */
export default function TabBar({ state, navigation, meta }: BottomTabBarProps & { meta: Record<string, TabMeta> }) {
  const insets = useSafeAreaInsets();
  const [width, setWidth] = useState(0);
  const [hidden, setHidden] = useState(false);
  const count = state.routes.length;
  const slot = width / Math.max(count, 1);
  const pos = useRef(new Animated.Value(state.index)).current;

  useEffect(() => {
    Animated.spring(pos, { toValue: state.index, useNativeDriver: true, speed: 16, bounciness: 7 }).start();
  }, [pos, state.index]);

  // Comme la barre par défaut : on la masque quand le clavier est ouvert (Android).
  useEffect(() => {
    if (Platform.OS !== 'android') return undefined;
    const a = Keyboard.addListener('keyboardDidShow', () => setHidden(true));
    const b = Keyboard.addListener('keyboardDidHide', () => setHidden(false));
    return () => { a.remove(); b.remove(); };
  }, []);

  if (hidden) return null;

  const activeRoute = state.routes[state.index];
  const activeIsPrimary = Boolean(meta[activeRoute.name]?.primary);
  const pillW = Math.min(slot - 12, 76);

  return (
    <View style={[styles.outer, { paddingBottom: Math.max(insets.bottom, 10) }]} pointerEvents="box-none">
      <View
        style={[styles.bar, shadow(3)]}
        onLayout={(e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width)}
        accessibilityRole="tablist"
      >
        {/* Pastille active qui glisse */}
        {width > 0 ? (
          <Animated.View
            pointerEvents="none"
            style={[
              styles.pill,
              {
                width: pillW,
                opacity: activeIsPrimary ? 0 : 1,
                transform: [{
                  translateX: pos.interpolate({
                    inputRange: state.routes.map((_, i) => i),
                    outputRange: state.routes.map((_, i) => i * slot + (slot - pillW) / 2),
                  }),
                }],
              },
            ]}
          />
        ) : null}

        {state.routes.map((route, index) => {
          const m = meta[route.name];
          const focused = state.index === index;
          const onPress = () => {
            const event = navigation.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
            if (!focused && !event.defaultPrevented) {
              tap();
              navigation.navigate(route.name, route.params);
            }
          };
          const onLongPress = () => navigation.emit({ type: 'tabLongPress', target: route.key });
          const a11y = m.badge ? `${m.label}, ${m.badge} à traiter` : m.label;

          if (m.primary) {
            return (
              <Pressable
                key={route.key}
                onPress={onPress}
                onLongPress={onLongPress}
                accessibilityRole="tab"
                accessibilityState={{ selected: focused }}
                accessibilityLabel={a11y}
                style={styles.slot}
              >
                <CenterButton focused={focused} icon={m.iconOn} />
                <Text style={[styles.label, focused && styles.labelOn]} numberOfLines={1} allowFontScaling={false}>
                  {m.label}
                </Text>
              </Pressable>
            );
          }

          return (
            <Pressable
              key={route.key}
              onPress={onPress}
              onLongPress={onLongPress}
              accessibilityRole="tab"
              accessibilityState={{ selected: focused }}
              accessibilityLabel={a11y}
              style={styles.slot}
            >
              <TabIcon focused={focused} icon={focused ? m.iconOn : m.icon} badge={m.badge} />
              <Text style={[styles.label, focused && styles.labelOn]} numberOfLines={1} allowFontScaling={false}>
                {m.label}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

function TabIcon({ focused, icon, badge }: { focused: boolean; icon: IconName; badge?: number }) {
  const v = useRef(new Animated.Value(focused ? 1 : 0)).current;
  useEffect(() => {
    Animated.spring(v, { toValue: focused ? 1 : 0, useNativeDriver: true, speed: 18, bounciness: 12 }).start();
  }, [focused, v]);
  return (
    <Animated.View
      style={{
        transform: [
          { translateY: v.interpolate({ inputRange: [0, 1], outputRange: [0, -2] }) },
          { scale: v.interpolate({ inputRange: [0, 1], outputRange: [1, 1.12] }) },
        ],
      }}
    >
      <MaterialCommunityIcons name={icon} size={24} color={focused ? colors.primaryDark : colors.textMuted} />
      {badge ? <Badge count={badge} /> : null}
    </Animated.View>
  );
}

function Badge({ count }: { count: number }) {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    v.setValue(0);
    Animated.spring(v, { toValue: 1, useNativeDriver: true, speed: 14, bounciness: 14 }).start();
  }, [count, v]);
  return (
    <Animated.View style={[styles.badge, { transform: [{ scale: v }] }]} accessibilityElementsHidden importantForAccessibility="no">
      <Text style={styles.badgeText} allowFontScaling={false}>{count > 9 ? '9+' : count}</Text>
    </Animated.View>
  );
}

/** Bouton central en relief, dégradé Stokeya, léger halo quand l'onglet est actif. */
function CenterButton({ focused, icon }: { focused: boolean; icon: IconName }) {
  const v = useRef(new Animated.Value(focused ? 1 : 0)).current;
  const halo = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.spring(v, { toValue: focused ? 1 : 0, useNativeDriver: true, speed: 16, bounciness: 10 }).start();
    if (!focused) return undefined;
    halo.setValue(0);
    const anim = Animated.timing(halo, { toValue: 1, duration: 700, easing: Easing.out(Easing.quad), useNativeDriver: true });
    anim.start();
    return () => anim.stop();
  }, [focused, v, halo]);

  return (
    <View style={styles.centerWrap}>
      <Animated.View
        pointerEvents="none"
        style={[
          styles.centerHalo,
          {
            opacity: halo.interpolate({ inputRange: [0, 1], outputRange: [0.45, 0] }),
            transform: [{ scale: halo.interpolate({ inputRange: [0, 1], outputRange: [1, 1.5] }) }],
          },
        ]}
      />
      <Animated.View
        style={[
          styles.center,
          shadow(2),
          { transform: [{ scale: v.interpolate({ inputRange: [0, 1], outputRange: [1, 1.06] }) }] },
        ]}
      >
        <Svg width={CENTER} height={CENTER} style={StyleSheet.absoluteFill}>
          <Defs>
            <LinearGradient id="tab-center" x1="0" y1="0" x2="1" y2="1">
              <Stop offset="0" stopColor="#14B8A6" />
              <Stop offset="1" stopColor={focused ? '#1D4ED8' : '#0F766E'} />
            </LinearGradient>
          </Defs>
          <Rect x="0" y="0" width={CENTER} height={CENTER} rx={CENTER / 2} fill="url(#tab-center)" />
        </Svg>
        <MaterialCommunityIcons name={icon} size={27} color="#fff" />
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  outer: { backgroundColor: colors.background, paddingHorizontal: 12, paddingTop: 6 },
  bar: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    height: BAR_HEIGHT,
    width: '100%',
    maxWidth: 640,
    alignSelf: 'center',
    backgroundColor: colors.surface,
    borderRadius: 24,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    paddingBottom: 8,
  },
  pill: {
    position: 'absolute',
    left: 0,
    top: 7,
    height: 34,
    borderRadius: 17,
    backgroundColor: colors.primarySoft,
  },
  slot: { flex: 1, alignItems: 'center', justifyContent: 'flex-end', gap: 3, minHeight: 48 },
  label: { fontSize: 11, fontWeight: '600', color: colors.textMuted, letterSpacing: 0.1 },
  labelOn: { color: colors.primaryDark, fontWeight: '800' },
  badge: {
    position: 'absolute', top: -5, right: -10, minWidth: 18, height: 18, borderRadius: 9, paddingHorizontal: 4,
    backgroundColor: colors.coral, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: '#fff',
  },
  badgeText: { color: '#fff', fontSize: 10, fontWeight: '800' },
  centerWrap: { width: CENTER, height: CENTER, marginTop: -26, marginBottom: -2, alignItems: 'center', justifyContent: 'center' },
  center: {
    width: CENTER, height: CENTER, borderRadius: CENTER / 2, alignItems: 'center', justifyContent: 'center',
    borderWidth: 4, borderColor: colors.surface, overflow: 'hidden', backgroundColor: colors.primary,
  },
  centerHalo: { position: 'absolute', width: CENTER, height: CENTER, borderRadius: CENTER / 2, backgroundColor: colors.primary },
});
