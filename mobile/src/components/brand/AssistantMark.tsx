import { useEffect, useRef } from 'react';
import { Animated, Easing, View, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { Defs, LinearGradient, Path, Rect, Stop } from 'react-native-svg';

/**
 * Emblème de l'assistant Stokeya : une bulle de dialogue contenant le colis Stokeya,
 * avec une étincelle (réponse instantanée). Remplace l'icône « robot » générique.
 */
const BUBBLE = 'M7 4h8a4 4 0 0 1 4 4v4a4 4 0 0 1-4 4h-4.6l-4.1 3.4c-.4.3-.9 0-.9-.4V15.7A4 4 0 0 1 3 12V8a4 4 0 0 1 4-4Z';
const CUBE_TOP = 'M11 6.6 14 8.3 11 10 8 8.3Z';
const CUBE_LEFT = 'M8 8.3 11 10v3.4L8 11.7Z';
const CUBE_RIGHT = 'M11 10 14 8.3v3.4L11 13.4Z';
const SPARK = 'M20 .8c.3 1.7 1.1 2.5 2.8 2.8-1.7.3-2.5 1.1-2.8 2.8-.3-1.7-1.1-2.5-2.8-2.8 1.7-.3 2.5-1.1 2.8-2.8Z';

/** Version trait (en-têtes, listes) : prend la couleur demandée. */
export function AssistantGlyph({ size = 24, color = '#0F766E', spark = '#F59E0B' }: { size?: number; color?: string; spark?: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Path d={BUBBLE} fill="none" stroke={color} strokeWidth={1.8} strokeLinejoin="round" />
      <Path d={CUBE_TOP} fill={color} opacity={0.35} />
      <Path d={CUBE_LEFT} fill={color} opacity={0.75} />
      <Path d={CUBE_RIGHT} fill={color} />
      <Path d={SPARK} fill={spark} />
    </Svg>
  );
}

/** Version pastille (bouton flottant, avatar des messages, en-tête de l'assistant). */
export function AssistantBadge({ size = 40, style, rounded = 'squircle' }: {
  size?: number; style?: StyleProp<ViewStyle>; rounded?: 'squircle' | 'circle';
}) {
  const rx = rounded === 'circle' ? 24 : 14;
  return (
    <View style={style}>
      <Svg width={size} height={size} viewBox="0 0 48 48">
        <Defs>
          <LinearGradient id="asst-bg" x1="0" y1="0" x2="1" y2="1">
            <Stop offset="0" stopColor="#14B8A6" />
            <Stop offset="0.55" stopColor="#0D9488" />
            <Stop offset="1" stopColor="#1D4ED8" />
          </LinearGradient>
        </Defs>
        <Rect x="0" y="0" width="48" height="48" rx={rx} fill="url(#asst-bg)" />
        <Path d="M0 14A14 14 0 0 1 14 0h20a14 14 0 0 1 14 14v6C34 27 14 27 0 20Z" fill="#fff" opacity={0.1} />
        <Path d={BUBBLE} transform="translate(9.5 10) scale(1.2)" fill="#fff" />
        <Path d={CUBE_TOP} transform="translate(9.5 10) scale(1.2)" fill="#99F6E4" />
        <Path d={CUBE_LEFT} transform="translate(9.5 10) scale(1.2)" fill="#0F766E" />
        <Path d={CUBE_RIGHT} transform="translate(9.5 10) scale(1.2)" fill="#1D4ED8" />
        <Path d={SPARK} transform="translate(9.5 10) scale(1.2)" fill="#FBBF24" />
      </Svg>
    </View>
  );
}

/** Pastille avec un halo qui « respire » doucement : signale que l'assistant est disponible. */
export function AssistantBadgeLive({ size = 40 }: { size?: number }) {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(v, { toValue: 1, duration: 1400, easing: Easing.out(Easing.quad), useNativeDriver: true }),
      Animated.delay(1600),
    ]));
    loop.start();
    return () => loop.stop();
  }, [v]);
  return (
    <View style={{ width: size, height: size }}>
      <Animated.View
        pointerEvents="none"
        style={{
          position: 'absolute', top: 0, left: 0, width: size, height: size, borderRadius: size * 0.3,
          backgroundColor: '#14B8A6',
          opacity: v.interpolate({ inputRange: [0, 1], outputRange: [0.35, 0] }),
          transform: [{ scale: v.interpolate({ inputRange: [0, 1], outputRange: [1, 1.45] }) }],
        }}
      />
      <AssistantBadge size={size} />
    </View>
  );
}
