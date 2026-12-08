import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, Text, type StyleProp, type TextStyle } from 'react-native';

/**
 * Nombre qui « défile » jusqu'à sa valeur (chiffres clés du tableau de bord).
 * Le texte final est lu directement par les lecteurs d'écran.
 */
export default function CountUp({
  value, format, style, duration = 900, ...rest
}: {
  value: number;
  format: (n: number) => string;
  style?: StyleProp<TextStyle>;
  duration?: number;
  adjustsFontSizeToFit?: boolean;
  numberOfLines?: number;
}) {
  const anim = useRef(new Animated.Value(0)).current;
  const from = useRef(0);
  const [shown, setShown] = useState(0);

  useEffect(() => {
    let cancelled = false;
    AccessibilityInfo.isReduceMotionEnabled?.().then((reduce) => {
      if (cancelled) return;
      if (reduce) { setShown(value); from.current = value; return; }
      anim.setValue(0);
      const start = from.current;
      const id = anim.addListener(({ value: t }) => setShown(start + (value - start) * t));
      Animated.timing(anim, { toValue: 1, duration, easing: Easing.out(Easing.cubic), useNativeDriver: false }).start(() => {
        anim.removeListener(id);
        setShown(value);
        from.current = value;
      });
    }).catch(() => setShown(value));
    return () => { cancelled = true; anim.stopAnimation(); anim.removeAllListeners(); };
  }, [value, duration, anim]);

  return (
    <Text style={style} accessibilityLabel={format(value)} {...rest}>
      {format(Math.round(shown))}
    </Text>
  );
}
